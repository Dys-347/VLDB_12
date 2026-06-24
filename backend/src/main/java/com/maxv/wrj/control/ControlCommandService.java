package com.maxv.wrj.control;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.maxv.wrj.auth.ScopeService;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import com.maxv.wrj.db.RedisStateService;
import com.maxv.wrj.mqtt.MqttInboundService;
import com.maxv.wrj.mqtt.MqttPublishOutcome;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class ControlCommandService {
    private static final Duration CONTROL_CACHE_TTL = Duration.ofHours(3);
    private static final int MAX_RECENT_RECORDS = 100;

    private final WrjProperties properties;
    private final ScopeService scopeService;
    private final DatabaseService database;
    private final RedisStateService redisState;
    private final MqttInboundService mqtt;
    private final ObjectMapper objectMapper;
    private final List<Map<String, Object>> recentRecords = new CopyOnWriteArrayList<>();

    public ControlCommandService(WrjProperties properties,
                                 ScopeService scopeService,
                                 DatabaseService database,
                                 RedisStateService redisState,
                                 MqttInboundService mqtt,
                                 ObjectMapper objectMapper) {
        this.properties = properties;
        this.scopeService = scopeService;
        this.database = database;
        this.redisState = redisState;
        this.mqtt = mqtt;
        this.objectMapper = objectMapper;
    }

    public Map<String, Object> status(String sn, UserScope scope) {
        DeviceSelection selection = resolveDevice(sn);
        Map<String, Object> preflight = preflight(sn, "status", Collections.emptyMap(), scope);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("device_sn", selection.requestedSn());
        data.put("deviceSn", selection.requestedSn());
        data.put("dock_sn", selection.gatewaySn());
        data.put("dockSn", selection.gatewaySn());
        data.put("drone_sn", selection.droneSn());
        data.put("droneSn", selection.droneSn());
        data.put("workspace_id", selection.workspaceId());
        data.put("workspaceId", selection.workspaceId());
        data.put("known_device", selection.known());
        data.put("knownDevice", selection.known());
        data.put("online", Boolean.TRUE.equals(preflight.get("online")));
        data.put("control_mode", firstText(redisState.get("control_mode:" + selection.gatewaySn()), "idle"));
        data.put("controlMode", data.get("control_mode"));
        data.put("drc_status", mapFromJson(redisState.get("drc_status:" + selection.gatewaySn())));
        data.put("drcStatus", data.get("drc_status"));
        data.put("cloud_control", mapFromJson(redisState.get("cloud_control:" + selection.gatewaySn())));
        data.put("cloudControl", data.get("cloud_control"));
        data.put("last_command", mapFromJson(redisState.get("control_command:" + selection.gatewaySn())));
        data.put("lastCommand", data.get("last_command"));
        data.put("preflight", preflight);
        return data;
    }

    public Map<String, Object> drcConnect(String workspaceId, Map<String, Object> body, UserScope scope) {
        String dockSn = firstText(text(body, "dock_sn", "dockSn", "device_sn", "deviceSn", "sn"), firstDockSn(workspaceId));
        Map<String, Object> preflight = preflight(dockSn, "drc_connect", body, scope);
        String clientId = firstText(text(body, "client_id", "clientId"), "web-drc-" + UUID.randomUUID());
        long expireSec = longValue(value(body, "expire_sec", "expireSec"), 1800L);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("workspace_id", workspaceId);
        data.put("workspaceId", workspaceId);
        data.put("dock_sn", dockSn);
        data.put("dockSn", dockSn);
        data.put("client_id", clientId);
        data.put("clientId", clientId);
        data.put("mqtt_broker", drcBrokerUrl());
        data.put("mqttBroker", data.get("mqtt_broker"));
        data.put("drc_down_topic", "thing/product/" + dockSn + "/drc/down");
        data.put("drcDownTopic", data.get("drc_down_topic"));
        data.put("drc_up_topic", "thing/product/" + dockSn + "/drc/up");
        data.put("drcUpTopic", data.get("drc_up_topic"));
        data.put("username", properties.getMqttInbound().getUsername());
        data.put("password", properties.getMqttInbound().getPassword());
        data.put("expire_sec", expireSec);
        data.put("expireSec", expireSec);
        data.put("dry_run", !properties.getControl().isPublishEnabled());
        data.put("dryRun", data.get("dry_run"));
        data.put("publish_enabled", properties.getControl().isPublishEnabled());
        data.put("publishEnabled", data.get("publish_enabled"));
        data.put("preflight", preflight);
        redisState.set("drc_connect:" + workspaceId + ":" + clientId, toJson(data), CONTROL_CACHE_TTL);
        redisState.set("drc_session:" + clientId, toJson(data), CONTROL_CACHE_TTL);
        return data;
    }

    public Map<String, Object> command(String sn,
                                       String requestedMethod,
                                       Map<String, Object> body,
                                       UserScope scope,
                                       boolean preview) {
        String method = normalizeMethod(requestedMethod, body);
        Map<String, Object> safeBody = body == null ? Collections.emptyMap() : new LinkedHashMap<>(body);
        Map<String, Object> preflight = preflight(sn, method, safeBody, scope);
        if (!preview && !Boolean.TRUE.equals(preflight.get("ok"))) {
            return rejected(sn, method, preflight, safeBody);
        }
        DeviceSelection selection = resolveDevice(sn);
        Map<String, Object> data = commandData(method, safeBody, selection);
        Map<String, Object> payload = servicePayload(method, data);
        String topic = servicesTopic(selection.gatewaySn());
        MqttPublishOutcome outcome = preview ? MqttPublishOutcome.disabled() : mqtt.publishControl(topic, payload);
        Map<String, Object> record = commandRecord(selection, method, topic, payload, data, preflight, outcome, preview);
        remember(selection, method, record);
        if (!preview) {
            updateState(selection, method, record, safeBody);
        }
        return record;
    }

    public List<Map<String, Object>> recent() {
        return new ArrayList<>(recentRecords);
    }

    private Map<String, Object> preflight(String sn, String method, Map<String, Object> body, UserScope scope) {
        DeviceSelection selection = resolveDevice(sn);
        List<String> blockers = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        if (!hasText(selection.requestedSn()) || "unknown".equalsIgnoreCase(selection.requestedSn())) {
            blockers.add("missing device sn");
        }
        if (!selection.known()) {
            blockers.add("device sn not found in manage_device");
        }
        if (scope == null) {
            blockers.add("unauthorized");
        } else if (!scopeService.canAccessDevice(scope, selection.requestedSn())
                && !scopeService.canAccessDevice(scope, selection.gatewaySn())
                && !scopeService.canAccessDevice(scope, selection.droneSn())) {
            blockers.add("device is outside current project scope");
        }
        boolean online = isOnline(selection.gatewaySn()) || isOnline(selection.requestedSn()) || isOnline(selection.droneSn());
        if (!online) {
            blockers.add("device has no recent MQTT/Redis online state");
        }
        if (properties.getControl().isPublishEnabled() && !isControlSnAllowed(selection.gatewaySn())) {
            blockers.add("control publish is enabled, but dock sn is not in WRJ_CONTROL_ALLOWED_SNS");
        }
        if (!properties.getControl().isPublishEnabled()) {
            warnings.add("control publish is disabled; command will be dry-run");
        }
        validateMethod(method, body == null ? Collections.emptyMap() : body, blockers, warnings);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("sn", selection.requestedSn());
        data.put("device_sn", selection.requestedSn());
        data.put("deviceSn", selection.requestedSn());
        data.put("dock_sn", selection.gatewaySn());
        data.put("dockSn", selection.gatewaySn());
        data.put("drone_sn", selection.droneSn());
        data.put("droneSn", selection.droneSn());
        data.put("workspace_id", selection.workspaceId());
        data.put("workspaceId", selection.workspaceId());
        data.put("method", method);
        data.put("ok", blockers.isEmpty());
        data.put("blockers", blockers);
        data.put("warnings", warnings);
        data.put("knownDevice", selection.known());
        data.put("online", online);
        data.put("redisOsdAvailable", hasRuntime(selection.gatewaySn(), "device_osd", "osd") || hasRuntime(selection.droneSn(), "device_osd", "osd"));
        data.put("redisStateAvailable", hasRuntime(selection.gatewaySn(), "device_state", "state"));
        data.put("redisStatusAvailable", hasRuntime(selection.gatewaySn(), "device_status"));
        data.put("redisRequestAvailable", hasRuntime(selection.gatewaySn(), "device_request"));
        data.put("publish_enabled", properties.getControl().isPublishEnabled());
        data.put("publishEnabled", data.get("publish_enabled"));
        data.put("allowed_sns", allowedControlSns());
        data.put("allowedSns", data.get("allowed_sns"));
        data.put("publishWithoutWhitelist", properties.getControl().isPublishWithoutWhitelist());
        return data;
    }

    private void validateMethod(String method, Map<String, Object> body, List<String> blockers, List<String> warnings) {
        if (!hasText(method)) {
            blockers.add("missing control method");
            return;
        }
        if ("takeoff_to_point".equals(method)) {
            requireText(body, blockers, "flight_id", "flightId");
            requireNumber(body, blockers, "target_longitude", "targetLongitude", "longitude", "lng");
            requireNumber(body, blockers, "target_latitude", "targetLatitude", "latitude", "lat");
            requireNumber(body, blockers, "target_height", "targetHeight", "height");
            requireNumber(body, blockers, "security_takeoff_height", "securityTakeoffHeight");
            requireNumber(body, blockers, "rth_altitude", "rthAltitude");
            requireNumber(body, blockers, "max_speed", "maxSpeed");
        } else if ("fly_to_point".equals(method) || "fly_to_point_update".equals(method)) {
            Object points = value(body, "points");
            if (!(points instanceof List<?> list) || list.isEmpty()) {
                blockers.add("points must contain at least one target point");
            }
            requireNumber(body, blockers, "max_speed", "maxSpeed");
            if ("fly_to_point".equals(method) && !hasText(text(body, "fly_to_id", "flyToId"))) {
                warnings.add("fly_to_id is empty; airport may reject it");
            }
        } else if ("payload_authority_grab".equals(method)) {
            requireText(body, blockers, "payload_index", "payloadIndex");
        }
    }

    private Map<String, Object> rejected(String sn, String method, Map<String, Object> preflight, Map<String, Object> request) {
        DeviceSelection selection = resolveDevice(sn);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("commandId", UUID.randomUUID().toString());
        data.put("deviceId", selection.requestedSn());
        data.put("device_sn", selection.requestedSn());
        data.put("deviceSn", selection.requestedSn());
        data.put("dock_sn", selection.gatewaySn());
        data.put("dockSn", selection.gatewaySn());
        data.put("method", method);
        data.put("commandType", method);
        data.put("status", "rejected");
        data.put("accepted", false);
        data.put("dry_run", !properties.getControl().isPublishEnabled());
        data.put("dryRun", data.get("dry_run"));
        data.put("publish_enabled", properties.getControl().isPublishEnabled());
        data.put("publishEnabled", data.get("publish_enabled"));
        data.put("published", false);
        data.put("acceptedAt", System.currentTimeMillis());
        data.put("preflight", preflight);
        data.put("request", request);
        remember(selection, method, data);
        return data;
    }

    private Map<String, Object> commandRecord(DeviceSelection selection,
                                              String method,
                                              String topic,
                                              Map<String, Object> payload,
                                              Map<String, Object> data,
                                              Map<String, Object> preflight,
                                              MqttPublishOutcome outcome,
                                              boolean preview) {
        String commandId = stringValue(payload.get("tid"));
        Map<String, Object> record = new LinkedHashMap<>();
        record.put("commandId", commandId);
        record.put("command_id", commandId);
        record.put("deviceId", selection.requestedSn());
        record.put("device_sn", selection.requestedSn());
        record.put("deviceSn", selection.requestedSn());
        record.put("dock_sn", selection.gatewaySn());
        record.put("dockSn", selection.gatewaySn());
        record.put("drone_sn", selection.droneSn());
        record.put("droneSn", selection.droneSn());
        record.put("workspace_id", selection.workspaceId());
        record.put("workspaceId", selection.workspaceId());
        record.put("method", method);
        record.put("commandType", method);
        record.put("acceptedBy", "");
        record.put("status", preview ? "preview" : outcome.isPublished() ? "published" : "dry-run");
        record.put("accepted", Boolean.TRUE.equals(preflight.get("ok")));
        record.put("acceptedAt", System.currentTimeMillis());
        record.put("topic", topic);
        record.put("tid", payload.get("tid"));
        record.put("bid", payload.get("bid"));
        record.put("data", data);
        record.put("command", Map.of(
                "method", method,
                "topic", topic,
                "tid", payload.get("tid"),
                "bid", payload.get("bid"),
                "payload", payload
        ));
        record.put("dry_run", !properties.getControl().isPublishEnabled() || preview);
        record.put("dryRun", record.get("dry_run"));
        record.put("publish_enabled", outcome.isEnabled());
        record.put("publishEnabled", outcome.isEnabled());
        record.put("published", outcome.isPublished());
        record.put("error", outcome.getError());
        record.put("preflight", preflight);
        return record;
    }

    private void remember(DeviceSelection selection, String method, Map<String, Object> record) {
        recentRecords.add(0, record);
        while (recentRecords.size() > MAX_RECENT_RECORDS) {
            recentRecords.remove(recentRecords.size() - 1);
        }
        redisState.set("control_command:" + selection.gatewaySn(), toJson(record), CONTROL_CACHE_TTL);
        redisState.set("control_command:" + selection.requestedSn(), toJson(record), CONTROL_CACHE_TTL);
        redisState.set("control_last_method:" + selection.gatewaySn(), method, CONTROL_CACHE_TTL);
    }

    private void updateState(DeviceSelection selection, String method, Map<String, Object> record, Map<String, Object> request) {
        if ("drc_mode_enter".equals(method)) {
            redisState.set("control_mode:" + selection.gatewaySn(), "drc", CONTROL_CACHE_TTL);
            redisState.set("drc_status:" + selection.gatewaySn(), toJson(Map.of(
                    "status", "entered",
                    "client_id", firstText(text(request, "client_id", "clientId"), ""),
                    "updated_at", System.currentTimeMillis(),
                    "record", record
            )), CONTROL_CACHE_TTL);
        } else if ("drc_mode_exit".equals(method)) {
            redisState.set("control_mode:" + selection.gatewaySn(), "idle", CONTROL_CACHE_TTL);
            redisState.set("drc_status:" + selection.gatewaySn(), toJson(Map.of(
                    "status", "exited",
                    "updated_at", System.currentTimeMillis(),
                    "record", record
            )), CONTROL_CACHE_TTL);
        } else if ("cloud_control_auth".equals(method)) {
            redisState.set("cloud_control:" + selection.gatewaySn(), toJson(Map.of(
                    "authorized", true,
                    "updated_at", System.currentTimeMillis(),
                    "record", record
            )), CONTROL_CACHE_TTL);
        } else if ("cloud_control_release".equals(method)) {
            redisState.set("cloud_control:" + selection.gatewaySn(), toJson(Map.of(
                    "authorized", false,
                    "updated_at", System.currentTimeMillis(),
                    "record", record
            )), CONTROL_CACHE_TTL);
        } else if ("return_home".equals(method)) {
            redisState.set("control_mode:" + selection.gatewaySn(), "returning", CONTROL_CACHE_TTL);
        } else if ("return_home_cancel".equals(method)) {
            redisState.set("control_mode:" + selection.gatewaySn(), "drc", CONTROL_CACHE_TTL);
        }
    }

    private Map<String, Object> commandData(String method, Map<String, Object> body, DeviceSelection selection) {
        Map<String, Object> data = new LinkedHashMap<>(body);
        data.putIfAbsent("device_sn", selection.requestedSn());
        data.putIfAbsent("dock_sn", selection.gatewaySn());
        if ("drc_mode_enter".equals(method)) {
            data.putIfAbsent("mqtt_broker", drcBroker(selection.gatewaySn(), body));
            data.putIfAbsent("osd_frequency", intValue(value(body, "osd_frequency", "osdFrequency"), 10));
            data.putIfAbsent("hsi_frequency", intValue(value(body, "hsi_frequency", "hsiFrequency"), 1));
        } else if ("payload_authority_grab".equals(method)) {
            data.putIfAbsent("payload_index", firstText(text(body, "payload_index", "payloadIndex"), "0"));
        } else if ("camera_photo_take".equals(method)
                || "camera_recording_start".equals(method)
                || "camera_recording_stop".equals(method)
                || "gimbal_reset".equals(method)) {
            data.putIfAbsent("payload_index", firstPayloadIndex(selection));
        } else if ("flight_authority_grab".equals(method)) {
            data.putIfAbsent("authority", "flight");
        }
        return data;
    }

    private Map<String, Object> servicePayload(String method, Map<String, Object> data) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("bid", UUID.randomUUID().toString());
        payload.put("tid", UUID.randomUUID().toString());
        payload.put("timestamp", System.currentTimeMillis());
        payload.put("method", method);
        payload.put("data", data == null ? Collections.emptyMap() : data);
        return payload;
    }

    private String normalizeMethod(String requestedMethod, Map<String, Object> body) {
        String raw = firstText(requestedMethod, text(body, "method", "command", "commandType", "service_identifier", "serviceIdentifier"));
        String lower = raw.trim().toLowerCase(Locale.ROOT).replace('-', '_');
        return switch (lower) {
            case "takeoff", "takeoff_to_point", "take_off_to_point" -> "takeoff_to_point";
            case "land", "emergency_land", "pause_mission", "fly_to_point_stop" -> "fly_to_point_stop";
            case "return_home", "rth" -> "return_home";
            case "return_home_cancel", "cancel_return_home", "cancel_mission" -> "return_home_cancel";
            case "resume_mission", "fly_to_point_update" -> "fly_to_point_update";
            case "flight_authority", "authority_flight", "flight_authority_grab" -> "flight_authority_grab";
            case "payload_authority", "authority_payload", "payload_authority_grab" -> "payload_authority_grab";
            case "payload_control" -> normalizePayloadCommand(body);
            case "photo", "camera_photo_take" -> "camera_photo_take";
            case "record_start", "camera_recording_start" -> "camera_recording_start";
            case "record_stop", "camera_recording_stop" -> "camera_recording_stop";
            case "gimbal_center", "gimbal_reset" -> "gimbal_reset";
            case "drc_connect" -> "drc_connect";
            case "drc_enter", "drc_mode_enter" -> "drc_mode_enter";
            case "drc_exit", "drc_mode_exit" -> "drc_mode_exit";
            case "cloud_auth", "cloud_control_auth" -> "cloud_control_auth";
            case "cloud_release", "cloud_control_release" -> "cloud_control_release";
            case "move_forward", "move_backward", "move_left", "move_right", "move_up", "move_down", "rotate_cw", "rotate_ccw" -> "drone_control";
            default -> lower;
        };
    }

    private String normalizePayloadCommand(Map<String, Object> body) {
        String command = text(body, "command", "method");
        if (!hasText(command) || "payload_control".equals(command)) {
            return "payload_control";
        }
        return normalizeMethod(command, Collections.emptyMap());
    }

    private DeviceSelection resolveDevice(String sn) {
        String requestedSn = firstText(sn, "");
        Optional<Map<String, Object>> row = hasText(requestedSn) ? database.firstBy("manage_device", "device_sn", requestedSn) : Optional.empty();
        if (row.isEmpty()) {
            return new DeviceSelection(requestedSn, requestedSn, requestedSn, properties.getDefaultUser().getWorkspaceId(), false);
        }
        Map<String, Object> device = row.get();
        String childSn = database.pickString(device, "child_sn", "childSn", "aircraft_sn", "aircraftSn", "drone_sn", "droneSn");
        String parentSn = database.pickString(device, "parent_sn", "parentSn");
        String gatewaySn = firstText(
                database.pickString(device, "gateway_sn", "gatewaySn"),
                hasText(childSn) ? requestedSn : "",
                parentSn,
                requestedSn);
        String droneSn = firstText(childSn, hasText(parentSn) ? requestedSn : "", requestedSn);
        String workspaceId = firstText(database.pickString(device, "workspace_id", "workspaceId"), properties.getDefaultUser().getWorkspaceId());
        return new DeviceSelection(requestedSn, gatewaySn, droneSn, workspaceId, true);
    }

    private boolean isOnline(String sn) {
        return hasText(sn) && (redisState.get("device_osd:" + sn) != null
                || redisState.get("osd:" + sn) != null
                || redisState.get("device_state:" + sn) != null
                || redisState.get("state:" + sn) != null
                || redisState.get("device_status:" + sn) != null
                || redisState.get("device_request:" + sn) != null
                || redisState.get("online:" + sn) != null
                || redisState.get("device_online:" + sn) != null);
    }

    private boolean hasRuntime(String sn, String... prefixes) {
        if (!hasText(sn)) {
            return false;
        }
        for (String prefix : prefixes) {
            if (redisState.get(prefix + ":" + sn) != null) {
                return true;
            }
        }
        return false;
    }

    private String firstDockSn(String workspaceId) {
        return database.list("manage_device", Map.of("workspace_id", workspaceId), 100).stream()
                .filter(row -> hasText(database.pickString(row, "child_sn", "childSn")))
                .findFirst()
                .map(row -> database.pickString(row, "device_sn", "deviceSn", "sn"))
                .orElseGet(() -> database.list("manage_device", Map.of("workspace_id", workspaceId), 1).stream()
                        .findFirst()
                        .map(row -> database.pickString(row, "device_sn", "deviceSn", "sn"))
                        .orElse(""));
    }

    private String firstPayloadIndex(DeviceSelection selection) {
        String videoId = firstText(redisState.get("live_video_id:" + selection.droneSn()), redisState.get("live_video_id:" + selection.gatewaySn()), "");
        if (videoId.contains("/")) {
            String[] parts = videoId.split("/");
            if (parts.length >= 2 && hasText(parts[1])) {
                return parts[1];
            }
        }
        return "165-0-7";
    }

    private Map<String, Object> drcBroker(String dockSn, Map<String, Object> body) {
        long expireSec = longValue(value(body, "expire_sec", "expireSec"), 1800L);
        String clientId = firstText(text(body, "client_id", "clientId"), dockSn + "-" + System.currentTimeMillis());
        Map<String, Object> broker = new LinkedHashMap<>();
        broker.put("address", drcBrokerUrl());
        broker.put("username", properties.getMqttInbound().getUsername());
        broker.put("password", properties.getMqttInbound().getPassword());
        broker.put("client_id", clientId);
        broker.put("expire_time", System.currentTimeMillis() / 1000L + expireSec);
        broker.put("enable_tls", properties.getControl().isDrcWsTls());
        return broker;
    }

    private String drcBrokerUrl() {
        String scheme = properties.getControl().isDrcWsTls() ? "wss" : "ws";
        String host = firstText(properties.getControl().getDrcWsHost(), properties.getOnboarding().getHost());
        String path = firstText(properties.getControl().getDrcWsPath(), "/mqtt");
        if (!path.startsWith("/")) {
            path = "/" + path;
        }
        return scheme + "://" + host + ":" + properties.getControl().getDrcWsPort() + path;
    }

    private String servicesTopic(String dockSn) {
        return "thing/product/" + dockSn + "/services";
    }

    private boolean isControlSnAllowed(String sn) {
        if (!hasText(sn)) {
            return false;
        }
        if (properties.getControl().isPublishWithoutWhitelist()) {
            return true;
        }
        return allowedControlSns().contains(sn);
    }

    private List<String> allowedControlSns() {
        return Arrays.stream(firstText(properties.getControl().getAllowedSns(), "").split(","))
                .map(String::trim)
                .filter(this::hasText)
                .distinct()
                .toList();
    }

    private void requireText(Map<String, Object> body, List<String> blockers, String... keys) {
        if (!hasText(text(body, keys))) {
            blockers.add(keys[0] + " is required");
        }
    }

    private void requireNumber(Map<String, Object> body, List<String> blockers, String... keys) {
        Object raw = value(body, keys);
        if (raw instanceof Number) {
            return;
        }
        try {
            if (raw != null && hasText(String.valueOf(raw))) {
                Double.parseDouble(String.valueOf(raw));
                return;
            }
        } catch (NumberFormatException ignored) {
        }
        blockers.add(keys[0] + " is required");
    }

    private Object value(Map<String, Object> body, String... keys) {
        if (body == null) {
            return null;
        }
        for (String key : keys) {
            if (body.containsKey(key) && body.get(key) != null) {
                return body.get(key);
            }
        }
        return null;
    }

    private String text(Map<String, Object> body, String... keys) {
        Object raw = value(body, keys);
        return raw == null ? "" : String.valueOf(raw);
    }

    private int intValue(Object value, int fallback) {
        if (value instanceof Number number) {
            return number.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private long longValue(Object value, long fallback) {
        if (value instanceof Number number) {
            return number.longValue();
        }
        try {
            return Long.parseLong(String.valueOf(value));
        } catch (Exception ignored) {
            return fallback;
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> mapFromJson(String raw) {
        if (!hasText(raw)) {
            return Collections.emptyMap();
        }
        try {
            Object value = objectMapper.readValue(raw, Object.class);
            if (value instanceof Map<?, ?> map) {
                Map<String, Object> out = new LinkedHashMap<>();
                map.forEach((key, item) -> out.put(String.valueOf(key), item));
                return out;
            }
        } catch (Exception ignored) {
        }
        return Collections.emptyMap();
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ignored) {
            return "{}";
        }
    }

    private String stringValue(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (hasText(value)) {
                return value.trim();
            }
        }
        return "";
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }

    private record DeviceSelection(String requestedSn, String gatewaySn, String droneSn, String workspaceId, boolean known) {
    }
}
