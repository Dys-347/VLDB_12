package com.maxv.wrj.mqtt;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import com.maxv.wrj.db.RedisStateService;
import com.maxv.wrj.wayline.WaylineRuntimeService;
import org.eclipse.paho.client.mqttv3.IMqttDeliveryToken;
import org.eclipse.paho.client.mqttv3.MqttCallbackExtended;
import org.eclipse.paho.client.mqttv3.MqttClient;
import org.eclipse.paho.client.mqttv3.MqttConnectOptions;
import org.eclipse.paho.client.mqttv3.MqttMessage;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class MqttInboundService implements MqttCallbackExtended, DisposableBean {
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {
    };
    private static final Duration DEVICE_RUNTIME_TTL = Duration.ofMinutes(15);
    private static final Duration LIVE_RUNTIME_TTL = Duration.ofHours(6);
    private static final Duration DEVICE_UPSERT_MIN_INTERVAL = Duration.ofSeconds(30);
    private static final int MAX_RECENT_MESSAGES = 50;

    private final WrjProperties properties;
    private final DatabaseService database;
    private final RedisStateService redisState;
    private final ObjectMapper objectMapper;
    private final ObjectProvider<WaylineRuntimeService> waylineRuntimeService;
    private final List<Map<String, Object>> recentMessages = new CopyOnWriteArrayList<>();
    private final Set<String> seenDevices = ConcurrentHashMap.newKeySet();
    private final Map<String, Long> lastDeviceUpsertAt = new ConcurrentHashMap<>();
    private final AtomicLong messageCount = new AtomicLong();
    private final ExecutorService messageExecutor = Executors.newFixedThreadPool(4, new ThreadFactory() {
        private final AtomicLong threadId = new AtomicLong();

        @Override
        public Thread newThread(Runnable task) {
            Thread thread = new Thread(task, "wrj-mqtt-worker-" + threadId.incrementAndGet());
            thread.setDaemon(true);
            return thread;
        }
    });

    private volatile MqttClient client;
    private volatile boolean connected;
    private volatile String lastError;
    private volatile String lastTopic;
    private volatile String lastDeviceSn;
    private volatile Instant lastMessageAt;

    public MqttInboundService(WrjProperties properties,
                              DatabaseService database,
                              RedisStateService redisState,
                              ObjectMapper objectMapper,
                              ObjectProvider<WaylineRuntimeService> waylineRuntimeService) {
        this.properties = properties;
        this.database = database;
        this.redisState = redisState;
        this.objectMapper = objectMapper;
        this.waylineRuntimeService = waylineRuntimeService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public synchronized void start() {
        WrjProperties.MqttInbound config = properties.getMqttInbound();
        if (!config.isEnabled() || !hasText(config.getBrokerUri())) {
            return;
        }
        try {
            if (client != null && client.isConnected()) {
                connected = true;
                return;
            }
            closeQuietly(client);
            String clientId = firstText(config.getClientId(), "wrj-uav-backend") + "-sub-" + UUID.randomUUID();
            client = new MqttClient(config.getBrokerUri(), clientId, new MemoryPersistence());
            client.setCallback(this);
            client.connect(connectOptions(config));
            subscribe();
            connected = true;
            lastError = null;
        } catch (Exception ex) {
            connected = false;
            lastError = ex.getMessage();
        }
    }

    @Scheduled(fixedDelay = 10_000)
    public void ensureConnected() {
        WrjProperties.MqttInbound config = properties.getMqttInbound();
        if (!config.isEnabled() || !hasText(config.getBrokerUri()) || isConnected()) {
            return;
        }
        start();
    }

    public boolean isConnected() {
        return client != null && client.isConnected() && connected;
    }

    public Map<String, Object> status() {
        WrjProperties.MqttInbound config = properties.getMqttInbound();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("enabled", config.isEnabled());
        data.put("configured", hasText(config.getBrokerUri()));
        data.put("connected", isConnected());
        data.put("broker_uri", config.getBrokerUri());
        data.put("brokerUri", config.getBrokerUri());
        data.put("username_configured", hasText(config.getUsername()));
        data.put("usernameConfigured", hasText(config.getUsername()));
        data.put("password_configured", hasText(config.getPassword()));
        data.put("passwordConfigured", hasText(config.getPassword()));
        data.put("subscriptions", topics());
        data.put("message_count", messageCount.get());
        data.put("messageCount", messageCount.get());
        data.put("last_topic", lastTopic);
        data.put("lastTopic", lastTopic);
        data.put("last_device_sn", lastDeviceSn);
        data.put("lastDeviceSn", lastDeviceSn);
        data.put("last_message_at", lastMessageAt == null ? null : lastMessageAt.toString());
        data.put("lastMessageAt", lastMessageAt == null ? null : lastMessageAt.toString());
        data.put("last_error", lastError);
        data.put("lastError", lastError);
        data.put("seen_devices", new ArrayList<>(seenDevices));
        data.put("seenDevices", data.get("seen_devices"));
        data.put("recent", new ArrayList<>(recentMessages));
        return data;
    }

    public synchronized MqttPublishOutcome publish(String topic, Map<String, Object> payload) {
        if (!properties.getLive().isPublishEnabled()) {
            return MqttPublishOutcome.disabled();
        }
        String sn = extractSn(topic);
        if (!isSnAllowed(sn)) {
            return MqttPublishOutcome.failed("SN is not in WRJ_LIVE_ALLOWED_SNS: " + sn);
        }
        return publishRaw(topic, payload);
    }

    public synchronized MqttPublishOutcome publishReply(String topic, Map<String, Object> payload) {
        return publishRaw(topic, payload);
    }

    public synchronized MqttPublishOutcome publishControl(String topic, Map<String, Object> payload) {
        if (!properties.getControl().isPublishEnabled()) {
            return MqttPublishOutcome.disabled();
        }
        String sn = extractSn(topic);
        if (!isControlSnAllowed(sn)) {
            return MqttPublishOutcome.failed("SN is not in WRJ_CONTROL_ALLOWED_SNS: " + sn);
        }
        return publishRaw(topic, payload);
    }

    @Override
    public void connectComplete(boolean reconnect, String serverURI) {
        connected = true;
        lastError = null;
        subscribe();
    }

    @Override
    public void connectionLost(Throwable cause) {
        connected = false;
        lastError = cause == null ? "connection lost" : cause.getMessage();
    }

    @Override
    public void messageArrived(String topic, MqttMessage message) {
        String raw = new String(message.getPayload(), StandardCharsets.UTF_8);
        String sn = extractSn(topic);
        String category = extractCategory(topic);

        messageCount.incrementAndGet();
        lastTopic = topic;
        lastDeviceSn = sn;
        lastMessageAt = Instant.now();
        if (hasText(sn)) {
            seenDevices.add(sn);
        }

        try {
            messageExecutor.submit(() -> handleMessage(topic, sn, category, raw));
        } catch (RuntimeException ex) {
            lastError = ex.getMessage();
        }
    }

    @Override
    public void deliveryComplete(IMqttDeliveryToken token) {
    }

    @Override
    public synchronized void destroy() {
        try {
            if (client != null && client.isConnected()) {
                client.disconnect();
            }
        } catch (Exception ignored) {
        }
        messageExecutor.shutdown();
        try {
            if (!messageExecutor.awaitTermination(5, TimeUnit.SECONDS)) {
                messageExecutor.shutdownNow();
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            messageExecutor.shutdownNow();
        }
    }

    private MqttConnectOptions connectOptions(WrjProperties.MqttInbound config) {
        MqttConnectOptions options = new MqttConnectOptions();
        options.setAutomaticReconnect(true);
        options.setCleanSession(true);
        options.setConnectionTimeout(10);
        options.setKeepAliveInterval(60);
        options.setMaxInflight(100);
        if (hasText(config.getUsername())) {
            options.setUserName(config.getUsername());
        }
        if (hasText(config.getPassword())) {
            options.setPassword(config.getPassword().toCharArray());
        }
        return options;
    }

    private synchronized void subscribe() {
        if (client == null || !client.isConnected()) {
            return;
        }
        int qos = Math.max(0, Math.min(properties.getMqttInbound().getQos(), 2));
        for (String topic : topics()) {
            try {
                client.subscribe(topic, qos);
            } catch (Exception ex) {
                lastError = ex.getMessage();
            }
        }
    }

    private List<String> topics() {
        String topics = properties.getMqttInbound().getTopics();
        if (!hasText(topics)) {
            return Collections.emptyList();
        }
        return Arrays.stream(topics.split(","))
                .map(String::trim)
                .filter(this::hasText)
                .distinct()
                .toList();
    }

    private void handleMessage(String topic, String sn, String category, String raw) {
        try {
            Map<String, Object> payload = parsePayload(raw);
            remember(topic, sn, category, payload);
            cacheRuntime(topic, sn, category, raw, payload);
            upsertRuntimeDevice(sn, payload);
            replyIfRequest(topic, sn, category, payload);
            recordWaylineRuntime(sn, category, payload);
        } catch (Exception ex) {
            lastError = ex.getMessage();
            if (hasText(sn)) {
                redisState.set("mqtt_message_error:" + sn, ex.getMessage(), DEVICE_RUNTIME_TTL);
            }
        }
    }

    private void closeQuietly(MqttClient currentClient) {
        if (currentClient == null) {
            return;
        }
        try {
            if (currentClient.isConnected()) {
                currentClient.disconnect();
            }
        } catch (Exception ignored) {
        }
        try {
            currentClient.close();
        } catch (Exception ignored) {
        }
    }

    private Map<String, Object> parsePayload(String raw) {
        if (!hasText(raw)) {
            return Collections.emptyMap();
        }
        try {
            return objectMapper.readValue(raw, MAP_TYPE);
        } catch (Exception ignored) {
            return Collections.emptyMap();
        }
    }

    private synchronized void remember(String topic, String sn, String category, Map<String, Object> payload) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("topic", topic);
        item.put("device_sn", sn);
        item.put("deviceSn", sn);
        item.put("category", category);
        item.put("method", stringValue(payload.get("method")));
        item.put("received_at", Instant.now().toString());
        item.put("receivedAt", item.get("received_at"));
        recentMessages.add(0, item);
        while (recentMessages.size() > MAX_RECENT_MESSAGES) {
            recentMessages.remove(recentMessages.size() - 1);
        }
    }

    private void cacheRuntime(String topic, String sn, String category, String raw, Map<String, Object> payload) {
        if (!hasText(sn)) {
            return;
        }
        redisState.set("mqtt_last_topic:" + sn, topic, DEVICE_RUNTIME_TTL);
        redisState.set("mqtt_last_payload:" + sn, raw, DEVICE_RUNTIME_TTL);
        redisState.set("device_mqtt:" + sn, raw, DEVICE_RUNTIME_TTL);
        redisState.set("online:" + sn, raw, DEVICE_RUNTIME_TTL);
        redisState.set("device_online:" + sn, raw, DEVICE_RUNTIME_TTL);

        if ("osd".equals(category)) {
            redisState.set("device_osd:" + sn, raw, DEVICE_RUNTIME_TTL);
            redisState.set("osd:" + sn, raw, DEVICE_RUNTIME_TTL);
            cacheSubDeviceFromOsd(sn, payload);
        } else if ("state".equals(category)) {
            redisState.set("device_state:" + sn, raw, DEVICE_RUNTIME_TTL);
            redisState.set("state:" + sn, raw, DEVICE_RUNTIME_TTL);
        } else if ("status".equals(category)) {
            redisState.set("device_status:" + sn, raw, DEVICE_RUNTIME_TTL);
        } else if ("requests".equals(category)) {
            redisState.set("device_request:" + sn, raw, DEVICE_RUNTIME_TTL);
        } else if ("events".equals(category)) {
            redisState.set("device_event:" + sn, raw, DEVICE_RUNTIME_TTL);
        } else if ("services_reply".equals(category)) {
            redisState.set("device_services_reply:" + sn, raw, DEVICE_RUNTIME_TTL);
            String method = stringValue(payload.get("method"));
            if (method != null && method.startsWith("live_")) {
                redisState.set("live_reply:" + sn, raw, DEVICE_RUNTIME_TTL);
                redisState.set("living_reply:" + sn, raw, DEVICE_RUNTIME_TTL);
            }
        }

        Object liveCapacity = findRecursive(payload, Set.of("livecapacity"));
        if (liveCapacity != null) {
            cacheLiveCapacity(sn, liveCapacity);
        }
        Object liveStatus = findRecursive(payload, Set.of("livestatus"));
        if (liveStatus != null) {
            redisState.set("live_status:" + sn, toJson(liveStatus), LIVE_RUNTIME_TTL);
        }
    }

    private void cacheSubDeviceFromOsd(String gatewaySn, Map<String, Object> payload) {
        Map<String, Object> data = mapValue(payload.get("data"));
        Map<String, Object> subDevice = mapValue(firstObject(data, "sub_device", "subDevice"));
        String childSn = firstText(
                stringValue(firstObject(subDevice, "device_sn", "deviceSn", "sn")),
                stringValue(findRecursive(payload, Set.of("childsn", "dronesn"))));
        if (!hasText(childSn) || gatewaySn.equals(childSn)) {
            return;
        }

        Map<String, Object> runtime = new LinkedHashMap<>(subDevice);
        runtime.put("gateway_sn", gatewaySn);
        runtime.put("gatewaySn", gatewaySn);
        runtime.putIfAbsent("latitude", firstObject(data, "latitude", "lat"));
        runtime.putIfAbsent("longitude", firstObject(data, "longitude", "lng", "lon"));
        String runtimeJson = toJson(runtime);
        redisState.set("device_parent:" + childSn, gatewaySn, DEVICE_RUNTIME_TTL);
        redisState.set("online:" + childSn, runtimeJson, DEVICE_RUNTIME_TTL);
        redisState.set("device_online:" + childSn, runtimeJson, DEVICE_RUNTIME_TTL);
        redisState.set("device_osd:" + childSn, runtimeJson, DEVICE_RUNTIME_TTL);
        redisState.set("osd:" + childSn, runtimeJson, DEVICE_RUNTIME_TTL);
        upsertChildDevice(gatewaySn, childSn, subDevice, data);
    }

    private void cacheLiveCapacity(String reportSn, Object liveCapacityValue) {
        if (liveCapacityValue instanceof List<?> list) {
            if (looksLikeDeviceCapacityList(list)) {
                cacheLiveCapacityDeviceList(reportSn, list);
            } else {
                storeLiveCapacity(reportSn, normalizeCameras(reportSn, list));
            }
            return;
        }

        Map<String, Object> liveCapacity = mapValue(liveCapacityValue);
        Object deviceListValue = firstObject(liveCapacity, "device_list", "deviceList", "devices", "list");
        if (deviceListValue instanceof List<?> devices) {
            cacheLiveCapacityDeviceList(reportSn, devices);
            return;
        }

        String deviceSn = firstText(stringValue(firstObject(liveCapacity, "sn", "device_sn", "deviceSn")), reportSn);
        Object camerasValue = firstObject(liveCapacity, "camera_list", "cameraList", "cameras", "payloads");
        if (hasText(deviceSn)) {
            storeLiveCapacity(deviceSn, normalizeCameras(deviceSn, camerasValue));
        }
    }

    private boolean looksLikeDeviceCapacityList(List<?> list) {
        if (list.isEmpty()) {
            return false;
        }
        Map<String, Object> first = mapValue(list.get(0));
        return firstObject(first, "sn", "device_sn", "deviceSn", "camera_list", "cameraList", "cameras", "payloads") != null;
    }

    private void cacheLiveCapacityDeviceList(String reportSn, List<?> devices) {
        for (Object item : devices) {
            Map<String, Object> device = mapValue(item);
            String deviceSn = firstText(
                    stringValue(firstObject(device, "sn", "device_sn", "deviceSn")),
                    reportSn);
            if (!hasText(deviceSn)) {
                continue;
            }
            Object camerasValue = firstObject(device, "camera_list", "cameraList", "cameras", "payloads");
            storeLiveCapacity(deviceSn, normalizeCameras(deviceSn, camerasValue));
        }
    }

    private List<Map<String, Object>> normalizeCameras(String deviceSn, Object camerasValue) {
        if (!(camerasValue instanceof List<?> cameras)) {
            return Collections.emptyList();
        }
        List<Map<String, Object>> out = new ArrayList<>();
        int cameraOrder = 0;
        for (Object cameraValue : cameras) {
            Map<String, Object> rawCamera = mapValue(cameraValue);
            String cameraIndex = payloadIndexText(firstObject(rawCamera, "camera_index", "cameraIndex", "index"));
            if (!hasText(cameraIndex)) {
                cameraIndex = String.valueOf(cameraOrder);
            }
            Map<String, Object> camera = new LinkedHashMap<>();
            camera.put("id", firstText(stringValue(firstObject(rawCamera, "id")), deviceSn + "/" + cameraIndex));
            camera.put("device_sn", deviceSn);
            camera.put("deviceSn", deviceSn);
            camera.put("name", firstText(stringValue(firstObject(rawCamera, "name", "camera_name", "cameraName")), "Camera " + (cameraOrder + 1)));
            camera.put("index", cameraIndex);
            camera.put("camera_index", cameraIndex);
            camera.put("cameraIndex", cameraIndex);
            camera.put("videos_list", normalizeVideos(rawCamera, cameraIndex));
            camera.put("videosList", camera.get("videos_list"));
            out.add(camera);
            cameraOrder++;
        }
        return out;
    }

    private List<Map<String, Object>> normalizeVideos(Map<String, Object> rawCamera, String cameraIndex) {
        Object videosValue = firstObject(rawCamera, "video_list", "videoList", "videos", "streams");
        if (!(videosValue instanceof List<?> videos)) {
            Map<String, Object> fallback = new LinkedHashMap<>();
            fallback.put("id", cameraIndex + "/normal-0");
            fallback.put("index", "normal-0");
            fallback.put("video_index", "normal-0");
            fallback.put("videoIndex", "normal-0");
            fallback.put("type", "normal");
            fallback.put("video_type", "normal");
            fallback.put("videoType", "normal");
            return List.of(fallback);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        int videoOrder = 0;
        for (Object videoValue : videos) {
            Map<String, Object> rawVideo = mapValue(videoValue);
            String videoIndex = payloadIndexText(firstObject(rawVideo, "video_index", "videoIndex", "index"));
            if (!hasText(videoIndex)) {
                videoIndex = "normal-" + videoOrder;
            }
            Map<String, Object> video = new LinkedHashMap<>();
            video.put("id", firstText(stringValue(firstObject(rawVideo, "video_id", "videoId", "id")), cameraIndex + "/" + videoIndex));
            video.put("index", videoIndex);
            video.put("video_index", videoIndex);
            video.put("videoIndex", videoIndex);
            video.put("type", firstText(stringValue(firstObject(rawVideo, "type", "video_type", "videoType")), "normal"));
            video.put("video_type", video.get("type"));
            video.put("videoType", video.get("type"));
            Object switchTypes = firstObject(rawVideo, "switch_video_types", "switchVideoTypes");
            video.put("switch_video_types", switchTypes == null ? Collections.emptyList() : switchTypes);
            video.put("switchVideoTypes", video.get("switch_video_types"));
            out.add(video);
            videoOrder++;
        }
        return out;
    }

    private void storeLiveCapacity(String deviceSn, List<Map<String, Object>> cameras) {
        String capacityJson = toJson(cameras);
        redisState.set("live_capacity:" + deviceSn, capacityJson, LIVE_RUNTIME_TTL);
        redisState.hashSet("live_capacity", deviceSn, capacityJson);
        String videoId = firstVideoId(deviceSn, cameras);
        if (hasText(videoId)) {
            redisState.set("live_video_id:" + deviceSn, videoId, LIVE_RUNTIME_TTL);
        }
    }

    @SuppressWarnings("unchecked")
    private String firstVideoId(String deviceSn, List<Map<String, Object>> cameras) {
        for (Map<String, Object> camera : cameras) {
            String cameraIndex = firstText(
                    stringValue(firstObject(camera, "camera_index", "cameraIndex", "index")),
                    "0");
            Object videosValue = firstObject(camera, "videos_list", "videosList");
            if (!(videosValue instanceof List<?> videos)) {
                continue;
            }
            for (Object videoValue : videos) {
                Map<String, Object> video = mapValue(videoValue);
                String videoIndex = firstText(
                        stringValue(firstObject(video, "video_index", "videoIndex", "index")),
                        "normal-0");
                String id = firstText(stringValue(firstObject(video, "video_id", "videoId", "id")), "");
                if (hasText(id) && id.startsWith(deviceSn + "/")) {
                    return id;
                }
                if (hasText(id) && id.contains("/")) {
                    return deviceSn + "/" + id;
                }
                return deviceSn + "/" + cameraIndex + "/" + videoIndex;
            }
        }
        return "";
    }

    private void upsertRuntimeDevice(String sn, Map<String, Object> payload) {
        if (!hasText(sn)) {
            return;
        }
        Map<String, Object> data = mapValue(payload.get("data"));
        Map<String, Object> model = mapValue(firstObject(data, "device_model", "deviceModel"));
        String childSn = firstText(
                stringValue(findRecursive(data, Set.of("childsn", "dronesn"))),
                stringValue(firstObject(mapValue(firstObject(data, "sub_device", "subDevice")), "device_sn", "deviceSn", "sn")));
        Object latitude = firstNumber(data, "latitude", "lat");
        Object longitude = firstNumber(data, "longitude", "lng", "lon");
        Object altitude = firstNumber(data, "altitude", "height");
        int domain = intValue(firstObject(model, "domain"), 3);
        String type = firstText(
                stringValue(firstObject(model, "type", "device_type", "deviceType")),
                stringValue(findRecursive(data, Set.of("devicetype"))));
        String subType = stringValue(firstObject(model, "sub_type", "subType"));
        String firmware = firstText(
                stringValue(findRecursive(data, Set.of("firmwareversion"))),
                stringValue(firstObject(data, "firmware", "version")));
        String name = firstText(
                stringValue(firstObject(data, "device_name", "deviceName", "nickname", "name", "device_callsign", "deviceCallsign")),
                sn);
        writeDevice(sn, properties.getDefaultUser().getWorkspaceId(), name, domain, type, subType, firmware,
                childSn, null, sn, properties.getDefaultUser().getOrgId(), latitude, longitude, altitude,
                model.isEmpty() ? null : model);
    }

    private void upsertChildDevice(String gatewaySn,
                                   String childSn,
                                   Map<String, Object> subDevice,
                                   Map<String, Object> gatewayData) {
        Map<String, Object> model = mapValue(firstObject(subDevice, "device_model", "deviceModel"));
        int domain = intValue(firstObject(model, "domain"), 0);
        String type = firstText(
                stringValue(firstObject(model, "type", "device_type", "deviceType")),
                stringValue(firstObject(subDevice, "device_type", "deviceType")));
        String subType = stringValue(firstObject(model, "sub_type", "subType"));
        String name = firstText(
                stringValue(firstObject(subDevice, "device_name", "deviceName", "nickname", "name", "device_callsign", "deviceCallsign")),
                childSn);
        writeDevice(childSn, properties.getDefaultUser().getWorkspaceId(), name, domain, type, subType,
                null, null, gatewaySn, gatewaySn, properties.getDefaultUser().getOrgId(),
                firstNumber(gatewayData, "latitude", "lat"),
                firstNumber(gatewayData, "longitude", "lng", "lon"),
                firstNumber(gatewayData, "altitude", "height"),
                model.isEmpty() ? null : model);
        writeDevice(gatewaySn, properties.getDefaultUser().getWorkspaceId(), gatewaySn, 3, null, null,
                null, childSn, null, gatewaySn, properties.getDefaultUser().getOrgId(),
                firstNumber(gatewayData, "latitude", "lat"),
                firstNumber(gatewayData, "longitude", "lng", "lon"),
                firstNumber(gatewayData, "altitude", "height"),
                null);
    }

    private void writeDevice(String sn,
                             String workspaceId,
                             String name,
                             int domain,
                             String type,
                             String subType,
                             String firmware,
                             String childSn,
                             String parentSn,
                             String gatewaySn,
                             String orgId,
                             Object latitude,
                             Object longitude,
                             Object altitude,
                             Map<String, Object> model) {
        if (!hasText(sn)) {
            return;
        }
        long now = System.currentTimeMillis();
        Long previousUpsertAt = lastDeviceUpsertAt.get(sn);
        if (previousUpsertAt != null && now - previousUpsertAt < DEVICE_UPSERT_MIN_INTERVAL.toMillis()) {
            return;
        }
        lastDeviceUpsertAt.put(sn, now);
        if (!database.tableExists("manage_device")) {
            return;
        }
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("sn", sn);
        params.put("workspaceId", firstText(workspaceId, properties.getDefaultUser().getWorkspaceId()));
        params.put("name", firstText(name, sn));
        params.put("now", now);
        params.put("domain", domain);
        params.put("type", emptyToNull(type));
        params.put("subType", emptyToNull(subType));
        params.put("firmware", emptyToNull(firmware));
        params.put("childSn", emptyToNull(childSn));
        params.put("parentSn", emptyToNull(parentSn));
        params.put("gatewaySn", emptyToNull(gatewaySn));
        params.put("orgId", emptyToNull(orgId));
        params.put("latitude", decimalOrNull(latitude));
        params.put("longitude", decimalOrNull(longitude));
        params.put("altitude", decimalOrNull(altitude));
        params.put("deviceModel", model == null ? null : toJson(model));
        try {
            database.update("""
                    insert into manage_device (
                      device_sn, workspace_id, device_name, nickname, bound_status, bound_time, login_time,
                      domain, device_type, type, sub_type, firmware_version, child_sn, parent_sn, gateway_sn,
                      org_id, latitude, longitude, altitude, manager, status, device_model, create_time, update_time
                    ) values (
                      :sn, :workspaceId, :name, :name, 1, :now, :now,
                      :domain, :type, :type, :subType, :firmware, :childSn, :parentSn, :gatewaySn,
                      :orgId, :latitude, :longitude, :altitude, 'system', 1, :deviceModel, :now, :now
                    )
                    on duplicate key update
                      login_time = values(login_time),
                      update_time = values(update_time),
                      bound_status = 1,
                      workspace_id = if(workspace_id = '', values(workspace_id), workspace_id),
                      device_name = if(device_name = '', values(device_name), device_name),
                      nickname = if(nickname = '', values(nickname), nickname),
                      domain = if(domain = -1, values(domain), domain),
                      device_type = coalesce(values(device_type), device_type),
                      type = coalesce(values(type), type),
                      sub_type = coalesce(values(sub_type), sub_type),
                      firmware_version = coalesce(values(firmware_version), firmware_version),
                      child_sn = coalesce(values(child_sn), child_sn),
                      parent_sn = coalesce(values(parent_sn), parent_sn),
                      gateway_sn = coalesce(values(gateway_sn), gateway_sn),
                      org_id = coalesce(values(org_id), org_id),
                      latitude = coalesce(values(latitude), latitude),
                      longitude = coalesce(values(longitude), longitude),
                      altitude = coalesce(values(altitude), altitude),
                      device_model = coalesce(values(device_model), device_model)
                    """, params);
        } catch (Exception ex) {
            redisState.set("mqtt_device_upsert_error:" + sn, ex.getMessage(), DEVICE_RUNTIME_TTL);
        }
    }

    private void replyIfRequest(String topic, String sn, String category, Map<String, Object> request) {
        if (!"requests".equals(category)) {
            return;
        }
        String method = stringValue(request.get("method"));
        if (!hasText(method)) {
            return;
        }
        Map<String, Object> reply = null;
        if ("airport_bind_status".equals(method)) {
            reply = airportBindStatusReply(request);
        } else if ("airport_organization_get".equals(method)) {
            reply = airportOrganizationGetReply(request);
        } else if ("airport_organization_bind".equals(method)) {
            reply = airportOrganizationBindReply(request);
        } else if ("flighttask_resource_get".equals(method)) {
            reply = flighttaskResourceGetReply(sn, request);
        } else if ("flighttask_progress_get".equals(method)) {
            reply = flighttaskProgressGetReply(sn, request);
        }
        if (reply == null) {
            return;
        }
        String replyTopic = topic + "_reply";
        publishReply(replyTopic, reply);
        redisState.set("mqtt_last_reply:" + sn, toJson(reply), DEVICE_RUNTIME_TTL);
        redisState.set("mqtt:last_reply:" + topic, toJson(reply), DEVICE_RUNTIME_TTL);
    }

    private Map<String, Object> airportBindStatusReply(Map<String, Object> request) {
        Map<String, Object> data = mapValue(request.get("data"));
        Object devicesValue = firstObject(data, "devices", "device_list", "deviceList");
        List<Map<String, Object>> statuses = new ArrayList<>();
        if (devicesValue instanceof List<?> devices) {
            for (Object deviceValue : devices) {
                String sn = firstText(
                        stringValue(firstObject(mapValue(deviceValue), "sn", "device_sn", "deviceSn")),
                        "");
                if (hasText(sn)) {
                    statuses.add(bindStatus(sn));
                }
            }
        }
        Map<String, Object> output = new LinkedHashMap<>();
        output.put("bind_status", statuses);
        output.put("bindStatus", statuses);
        return replyEnvelope(request, 0, output);
    }

    private Map<String, Object> airportOrganizationGetReply(Map<String, Object> request) {
        Map<String, Object> data = mapValue(request.get("data"));
        String bindCode = firstText(
                stringValue(firstObject(data, "device_binding_code", "deviceBindingCode", "bind_code", "bindCode", "binding_code", "bindingCode")),
                "");
        Optional<Map<String, Object>> workspace = workspaceForBindCode(bindCode);
        if (workspace.isEmpty()) {
            return replyEnvelope(request, -1, "invalid device binding code");
        }
        Map<String, Object> row = workspace.get();
        String organizationName = firstText(database.pickString(row, "workspace_name", "workspaceName"), "无人机数智巡检平台");
        String orgId = firstText(database.pickString(row, "org_id", "orgId"), properties.getDefaultUser().getOrgId());
        Map<String, Object> output = new LinkedHashMap<>();
        output.put("organization_id", orgId);
        output.put("organizationId", orgId);
        output.put("organization_name", organizationName);
        output.put("organizationName", organizationName);
        return replyEnvelope(request, 0, output);
    }

    private Map<String, Object> airportOrganizationBindReply(Map<String, Object> request) {
        Map<String, Object> data = mapValue(request.get("data"));
        Object devicesValue = firstObject(data, "bind_devices", "bindDevices", "devices");
        List<Map<String, Object>> errInfos = new ArrayList<>();
        if (devicesValue instanceof List<?> devices) {
            for (Object deviceValue : devices) {
                Map<String, Object> device = mapValue(deviceValue);
                String deviceSn = firstText(stringValue(firstObject(device, "sn", "device_sn", "deviceSn")), "");
                String bindCode = firstText(
                        stringValue(firstObject(device, "device_binding_code", "deviceBindingCode", "bind_code", "bindCode", "binding_code", "bindingCode")),
                        stringValue(firstObject(data, "device_binding_code", "deviceBindingCode", "bind_code", "bindCode", "binding_code", "bindingCode")));
                Map<String, Object> info = new LinkedHashMap<>();
                info.put("sn", deviceSn);
                Optional<Map<String, Object>> workspace = workspaceForBindCode(bindCode);
                if (!hasText(deviceSn)) {
                    info.put("err_code", -1);
                    info.put("errCode", -1);
                    info.put("err_msg", "device sn is empty");
                    info.put("errMsg", info.get("err_msg"));
                } else if (workspace.isEmpty()) {
                    info.put("err_code", -1);
                    info.put("errCode", -1);
                    info.put("err_msg", "invalid device binding code");
                    info.put("errMsg", info.get("err_msg"));
                } else {
                    String workspaceId = database.pickString(workspace.get(), "workspace_id", "workspaceId");
                    String orgId = firstText(database.pickString(workspace.get(), "org_id", "orgId"), properties.getDefaultUser().getOrgId());
                    String name = firstText(
                            stringValue(firstObject(device, "device_callsign", "deviceCallsign", "device_name", "deviceName", "nickname", "name")),
                            deviceSn);
                    Map<String, Object> model = mapValue(firstObject(device, "device_model", "deviceModel", "device_model_key", "deviceModelKey"));
                    writeDevice(deviceSn, workspaceId, name, intValue(firstObject(model, "domain"), 3),
                            stringValue(firstObject(model, "type", "device_type", "deviceType")),
                            stringValue(firstObject(model, "sub_type", "subType")),
                            null, null, null, deviceSn, orgId, null, null, null, model.isEmpty() ? null : model);
                    info.put("err_code", 0);
                    info.put("errCode", 0);
                }
                errInfos.add(info);
            }
        }
        Map<String, Object> output = new LinkedHashMap<>();
        output.put("err_infos", errInfos);
        output.put("errInfos", errInfos);
        return replyEnvelope(request, 0, output);
    }

    private Map<String, Object> flighttaskResourceGetReply(String sn, Map<String, Object> request) {
        WaylineRuntimeService service = waylineRuntimeService.getIfAvailable();
        if (service == null) {
            return replyEnvelope(request, -1, "wayline runtime service is unavailable");
        }
        return service.resourceForFlight(sn, request)
                .map(output -> replyEnvelope(request, 0, output))
                .orElseGet(() -> replyEnvelope(request, -1, "wayline resource is not ready"));
    }

    private Map<String, Object> flighttaskProgressGetReply(String sn, Map<String, Object> request) {
        WaylineRuntimeService service = waylineRuntimeService.getIfAvailable();
        if (service == null) {
            return replyEnvelope(request, -1, "wayline runtime service is unavailable");
        }
        return replyEnvelope(request, 0, service.progressForFlight(sn, request));
    }

    private void recordWaylineRuntime(String sn, String category, Map<String, Object> payload) {
        WaylineRuntimeService service = waylineRuntimeService.getIfAvailable();
        if (service != null) {
            service.recordInbound(sn, category, payload);
        }
    }

    private Map<String, Object> bindStatus(String sn) {
        Optional<Map<String, Object>> device = database.firstBy("manage_device", "device_sn", sn);
        Map<String, Object> workspace = device
                .map(row -> database.pickString(row, "workspace_id", "workspaceId"))
                .filter(this::hasText)
                .flatMap(id -> database.firstBy("manage_workspace", "workspace_id", id))
                .orElseGet(() -> database.firstBy("manage_workspace", "workspace_id", properties.getDefaultUser().getWorkspaceId())
                        .orElse(Collections.emptyMap()));
        String orgId = firstText(database.pickString(workspace, "org_id", "orgId"), properties.getDefaultUser().getOrgId());
        String workspaceName = firstText(database.pickString(workspace, "workspace_name", "workspaceName"), "无人机数智巡检平台");
        String name = device
                .map(row -> firstText(database.pickString(row, "nickname", "device_name", "deviceName"), sn))
                .orElse(sn);

        Map<String, Object> status = new LinkedHashMap<>();
        status.put("sn", sn);
        status.put("is_device_bind_organization", device.isPresent());
        status.put("isDeviceBindOrganization", device.isPresent());
        status.put("organization_id", orgId);
        status.put("organizationId", orgId);
        status.put("organization_name", workspaceName);
        status.put("organizationName", workspaceName);
        status.put("device_callsign", name);
        status.put("deviceCallsign", name);
        return status;
    }

    private Optional<Map<String, Object>> workspaceForBindCode(String bindCode) {
        if (!hasText(bindCode)) {
            return Optional.empty();
        }
        return database.queryOne("""
                select * from manage_workspace
                where bind_code = :bindCode
                   or device_binding_code = :bindCode
                   or binding_code = :bindCode
                limit 1
                """, Map.of("bindCode", bindCode));
    }

    private MqttPublishOutcome publishRaw(String topic, Map<String, Object> payload) {
        try {
            if (client == null || !client.isConnected()) {
                start();
            }
            if (client == null || !client.isConnected()) {
                lastError = "mqtt client is not connected";
                return MqttPublishOutcome.failed(lastError);
            }
            MqttMessage message = new MqttMessage(toJson(payload).getBytes(StandardCharsets.UTF_8));
            message.setQos(Math.max(0, Math.min(properties.getMqttInbound().getQos(), 2)));
            message.setRetained(false);
            client.publish(topic, message);
            return MqttPublishOutcome.success();
        } catch (Exception ex) {
            lastError = ex.getMessage();
            return MqttPublishOutcome.failed(lastError);
        }
    }

    private Map<String, Object> replyEnvelope(Map<String, Object> request, int result, Object output) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("result", result);
        data.put("output", output);

        Map<String, Object> reply = new LinkedHashMap<>();
        reply.put("tid", firstText(stringValue(request.get("tid")), UUID.randomUUID().toString()));
        reply.put("bid", firstText(stringValue(request.get("bid")), UUID.randomUUID().toString()));
        reply.put("method", request.get("method"));
        reply.put("timestamp", System.currentTimeMillis());
        reply.put("data", data);
        return reply;
    }

    private Map<String, Object> mapValue(Object value) {
        if (value instanceof Map<?, ?> map) {
            Map<String, Object> out = new LinkedHashMap<>();
            map.forEach((key, item) -> out.put(String.valueOf(key), item));
            return out;
        }
        return Collections.emptyMap();
    }

    private Object firstObject(Map<String, Object> row, String... keys) {
        if (row == null || row.isEmpty()) {
            return null;
        }
        for (String key : keys) {
            if (row.containsKey(key) && row.get(key) != null) {
                return row.get(key);
            }
        }
        return null;
    }

    private Object findRecursive(Object value, Set<String> normalizedKeys) {
        if (value instanceof Map<?, ?> map) {
            for (Map.Entry<?, ?> entry : map.entrySet()) {
                String key = normalizeKey(String.valueOf(entry.getKey()));
                if (normalizedKeys.contains(key) && entry.getValue() != null) {
                    return entry.getValue();
                }
            }
            for (Object item : map.values()) {
                Object found = findRecursive(item, normalizedKeys);
                if (found != null) {
                    return found;
                }
            }
        } else if (value instanceof List<?> list) {
            for (Object item : list) {
                Object found = findRecursive(item, normalizedKeys);
                if (found != null) {
                    return found;
                }
            }
        }
        return null;
    }

    private Object firstNumber(Map<String, Object> row, String... keys) {
        for (String key : keys) {
            Object value = firstObject(row, key);
            Object decimal = decimalOrNull(value);
            if (decimal != null) {
                return decimal;
            }
        }
        for (String key : keys) {
            Object found = findRecursive(row, Set.of(normalizeKey(key)));
            Object decimal = decimalOrNull(found);
            if (decimal != null) {
                return decimal;
            }
        }
        return null;
    }

    private BigDecimal decimalOrNull(Object value) {
        if (value instanceof BigDecimal decimal) {
            return decimal;
        }
        if (value instanceof Number number) {
            return BigDecimal.valueOf(number.doubleValue());
        }
        if (value != null && hasText(String.valueOf(value))) {
            try {
                return new BigDecimal(String.valueOf(value));
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private String payloadIndexText(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Map<?, ?> map) {
            Map<String, Object> item = mapValue(map);
            String type = stringValue(firstObject(item, "type", "device_type", "deviceType"));
            String subType = stringValue(firstObject(item, "sub_type", "subType"));
            String position = stringValue(firstObject(item, "position", "lens"));
            if (hasText(type) && hasText(subType) && hasText(position)) {
                return type + "-" + subType + "-" + position;
            }
            return toJson(item);
        }
        return String.valueOf(value);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ignored) {
            return "{}";
        }
    }

    private String extractSn(String topic) {
        if (!hasText(topic)) {
            return null;
        }
        String[] parts = topic.split("/");
        for (int i = 0; i < parts.length - 1; i++) {
            if ("product".equals(parts[i]) && hasText(parts[i + 1])) {
                return parts[i + 1];
            }
        }
        return null;
    }

    private String extractCategory(String topic) {
        if (!hasText(topic)) {
            return "";
        }
        String[] parts = topic.split("/");
        return parts.length == 0 ? "" : parts[parts.length - 1];
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (hasText(value)) {
                return value;
            }
        }
        return "";
    }

    private String stringValue(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    private String emptyToNull(String value) {
        return hasText(value) ? value : null;
    }

    private int intValue(Object value, int fallback) {
        if (value instanceof Number number) {
            return number.intValue();
        }
        if (value != null) {
            try {
                return Integer.parseInt(String.valueOf(value));
            } catch (NumberFormatException ignored) {
                return fallback;
            }
        }
        return fallback;
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private boolean isSnAllowed(String sn) {
        if (!hasText(sn)) {
            return false;
        }
        Set<String> allowed = Arrays.stream(firstText(properties.getLive().getAllowedSns(), "").split(","))
                .map(String::trim)
                .filter(this::hasText)
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
        if (allowed.isEmpty()) {
            return properties.getLive().isPublishWithoutWhitelist();
        }
        return allowed.contains(sn);
    }

    private boolean isControlSnAllowed(String sn) {
        if (!hasText(sn)) {
            return false;
        }
        if (properties.getControl().isPublishWithoutWhitelist()) {
            return true;
        }
        Set<String> allowed = Arrays.stream(firstText(properties.getControl().getAllowedSns(), "").split(","))
                .map(String::trim)
                .filter(this::hasText)
                .collect(java.util.stream.Collectors.toSet());
        if (allowed.isEmpty()) {
            return false;
        }
        return allowed.contains(sn);
    }

    private String normalizeKey(String value) {
        return value == null ? "" : value.replace("_", "").replace("-", "").toLowerCase(Locale.ROOT);
    }
}
