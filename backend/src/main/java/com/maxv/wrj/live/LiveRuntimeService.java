package com.maxv.wrj.live;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import com.maxv.wrj.db.RedisStateService;
import com.maxv.wrj.mqtt.MqttInboundService;
import com.maxv.wrj.mqtt.MqttPublishOutcome;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class LiveRuntimeService {
    private static final TypeReference<Object> OBJECT_TYPE = new TypeReference<>() {
    };
    private static final Duration LIVE_CACHE_TTL = Duration.ofHours(6);

    private final WrjProperties properties;
    private final DatabaseService database;
    private final RedisStateService redisState;
    private final MqttInboundService mqtt;
    private final AgoraTokenService agoraTokenService;
    private final ObjectMapper objectMapper;

    public LiveRuntimeService(WrjProperties properties,
                              DatabaseService database,
                              RedisStateService redisState,
                              MqttInboundService mqtt,
                              AgoraTokenService agoraTokenService,
                              ObjectMapper objectMapper) {
        this.properties = properties;
        this.database = database;
        this.redisState = redisState;
        this.mqtt = mqtt;
        this.agoraTokenService = agoraTokenService;
        this.objectMapper = objectMapper;
    }

    public Map<String, Object> start(Map<String, Object> body) {
        return publish(body, "live_start_push", "start", true);
    }

    public Map<String, Object> stop(Map<String, Object> body) {
        return publish(body, "live_stop_push", "stop", false);
    }

    public Map<String, Object> update(Map<String, Object> body) {
        return publish(body, "live_set_quality", "update", false);
    }

    public Map<String, Object> switchLens(Map<String, Object> body) {
        return publish(body, "live_lens_change", "switch", false);
    }

    public Map<String, Object> startByDevice(String workspaceId,
                                             String deviceSn,
                                             Integer urlType,
                                             Integer quality,
                                             String action) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("workspace_id", workspaceId);
        body.put("device_sn", deviceSn);
        body.put("url_type", urlType);
        body.put("quality", quality);
        return publish(body, "live_start_push", action, true);
    }

    public Map<String, Object> clean(String deviceSn) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("device_sn", deviceSn);
        return publish(body, "live_stop_push", "clean", false);
    }

    private Map<String, Object> publish(Map<String, Object> body, String method, String action, boolean startCommand) {
        Map<String, Object> request = new LinkedHashMap<>(body == null ? Collections.emptyMap() : body);
        LiveSelection selection = resolveSelection(request);
        Map<String, Object> commandPayload = commandPayload(method, selection, request);
        MqttPublishOutcome outcome = maybePublish(selection, commandPayload, startCommand);
        Map<String, Object> reply = waitForReply(selection.gatewaySn(), stringValue(commandPayload.get("tid")), outcome);
        Map<String, Object> result = liveResponse(action, method, selection, outcome, reply);

        if ("live_stop_push".equals(method)) {
            redisState.delete("living_publisher:" + selection.sourceSn());
            redisState.delete("live_status:" + selection.sourceSn());
        } else if (startCommand) {
            redisState.set("living_publisher:" + selection.sourceSn(), toJson(result), LIVE_CACHE_TTL);
            redisState.set("live_status:" + selection.sourceSn(), toJson(Map.of(
                    "playing", outcome.isPublished() && replyResult(reply) == 0,
                    "published", outcome.isPublished(),
                    "dry_run", !properties.getLive().isPublishEnabled(),
                    "reply_result", replyResult(reply),
                    "video_id", selection.videoId(),
                    "channel", selection.channel()
            )), LIVE_CACHE_TTL);
        }
        redisState.set("live_command:" + selection.gatewaySn(), toJson(safeCommand(method, selection.topic(), outcome, commandPayload)), LIVE_CACHE_TTL);
        return result;
    }

    private MqttPublishOutcome maybePublish(LiveSelection selection, Map<String, Object> commandPayload, boolean startCommand) {
        if (startCommand && selection.urlType() == 0 && selection.agoraTokens() == null) {
            return MqttPublishOutcome.failed("Agora App ID/App Certificate is not configured");
        }
        return mqtt.publish(selection.topic(), commandPayload);
    }

    private Map<String, Object> commandPayload(String method, LiveSelection selection, Map<String, Object> request) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("video_id", selection.videoId());
        if ("live_start_push".equals(method)) {
            data.put("url_type", selection.urlType());
            if (selection.urlType() == 0 && selection.agoraTokens() != null) {
                data.put("url", agoraTokenService.pushUrl(selection.agoraTokens()));
            } else {
                data.put("url", firstText(stringValue(firstObject(request, "url", "push_url", "pushUrl")), ""));
            }
            data.put("video_quality", selection.videoQuality());
        } else if ("live_set_quality".equals(method)) {
            data.put("video_quality", selection.videoQuality());
        } else if ("live_lens_change".equals(method)) {
            putIfText(data, "video_type", stringValue(firstObject(request, "video_type", "videoType", "lens", "lensType")));
            putIfText(data, "payload_index", selection.payloadIndex());
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("bid", UUID.randomUUID().toString());
        payload.put("tid", UUID.randomUUID().toString());
        payload.put("timestamp", System.currentTimeMillis());
        payload.put("method", method);
        payload.put("data", data);
        return payload;
    }

    private Map<String, Object> liveResponse(String action,
                                             String method,
                                             LiveSelection selection,
                                             MqttPublishOutcome outcome,
                                             Map<String, Object> reply) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("action", action);
        data.put("method", method);
        data.put("workspace_id", selection.workspaceId());
        data.put("workspaceId", selection.workspaceId());
        data.put("gateway_sn", selection.gatewaySn());
        data.put("gatewaySn", selection.gatewaySn());
        data.put("device_sn", selection.sourceSn());
        data.put("deviceSn", selection.sourceSn());
        data.put("drone_sn", selection.sourceSn());
        data.put("droneSn", selection.sourceSn());
        data.put("video_id", selection.videoId());
        data.put("videoId", selection.videoId());
        data.put("payload_index", selection.payloadIndex());
        data.put("payloadIndex", selection.payloadIndex());
        data.put("url_type", selection.urlType());
        data.put("urlType", selection.urlType());
        data.put("video_quality", selection.videoQuality());
        data.put("videoQuality", selection.videoQuality());
        data.put("quality", selection.videoQuality());
        data.put("stream_name", selection.channel());
        data.put("streamName", selection.channel());
        data.put("play_url", "");
        data.put("playUrl", "");
        data.put("url", "");
        if (selection.agoraTokens() != null) {
            data.put("agora_app_id", selection.agoraTokens().appId());
            data.put("agoraAppId", selection.agoraTokens().appId());
            data.put("agora_channel", selection.agoraTokens().channel());
            data.put("agoraChannel", selection.agoraTokens().channel());
            data.put("agora_uid", selection.agoraTokens().subscriberUid());
            data.put("agoraUid", selection.agoraTokens().subscriberUid());
            data.put("agora_token", selection.agoraTokens().subscriberToken());
            data.put("agoraToken", selection.agoraTokens().subscriberToken());
        }
        data.put("dry_run", !properties.getLive().isPublishEnabled());
        data.put("dryRun", data.get("dry_run"));
        data.put("publish_enabled", outcome.isEnabled());
        data.put("publishEnabled", outcome.isEnabled());
        data.put("published", outcome.isPublished());
        data.put("command", safeCommand(method, selection.topic(), outcome, null));
        int replyResult = replyResult(reply);
        data.put("reply_result", replyResult);
        data.put("replyResult", replyResult);
        data.put("accepted", outcome.isPublished() && replyResult == 0);
        data.put("live_reply", reply.isEmpty() ? redisState.get("live_reply:" + selection.gatewaySn()) : toJson(reply));
        data.put("liveReply", data.get("live_reply"));
        return data;
    }

    private Map<String, Object> waitForReply(String gatewaySn, String tid, MqttPublishOutcome outcome) {
        if (!outcome.isPublished() || !hasText(gatewaySn) || !hasText(tid)) {
            return Collections.emptyMap();
        }
        long deadline = System.currentTimeMillis() + 5_000L;
        while (System.currentTimeMillis() < deadline) {
            Map<String, Object> reply = mapFromJson(redisState.get("live_reply:" + gatewaySn));
            if (tid.equals(stringValue(firstObject(reply, "tid")))) {
                return reply;
            }
            try {
                Thread.sleep(200L);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return Collections.emptyMap();
            }
        }
        return Collections.emptyMap();
    }

    private int replyResult(Map<String, Object> reply) {
        if (reply == null || reply.isEmpty()) {
            return -1;
        }
        Map<String, Object> data = mapValue(reply.get("data"));
        return intValue(firstObject(data, "result"), -1);
    }

    private Map<String, Object> safeCommand(String method,
                                            String topic,
                                            MqttPublishOutcome outcome,
                                            Map<String, Object> payload) {
        Map<String, Object> command = new LinkedHashMap<>();
        command.put("method", method);
        command.put("topic", topic);
        command.put("publish_enabled", outcome.isEnabled());
        command.put("publishEnabled", outcome.isEnabled());
        command.put("published", outcome.isPublished());
        command.put("dry_run", !properties.getLive().isPublishEnabled());
        command.put("dryRun", command.get("dry_run"));
        command.put("error", outcome.getError());
        if (payload != null) {
            command.put("bid", payload.get("bid"));
            command.put("tid", payload.get("tid"));
        }
        return command;
    }

    private LiveSelection resolveSelection(Map<String, Object> data) {
        String workspaceId = firstText(stringValue(firstObject(data, "workspace_id", "workspaceId")), properties.getDefaultUser().getWorkspaceId());
        int urlType = intValue(firstObject(data, "url_type", "urlType"), 0);
        int quality = intValue(firstObject(data, "video_quality", "videoQuality", "quality"), 2);
        String requestedSn = firstText(
                stringValue(firstObject(data, "drone_sn", "droneSn", "device_sn", "deviceSn", "dock_sn", "dockSn", "gateway_sn", "gatewaySn", "sn")),
                "unknown");
        String videoId = stringValue(firstObject(data, "video_id", "videoId"));
        String sourceSn = hasText(videoId) ? snFromVideoId(videoId, requestedSn) : videoSourceSn(requestedSn, data);
        if (!hasText(videoId)) {
            videoId = chooseVideoId(sourceSn);
        }
        sourceSn = snFromVideoId(videoId, sourceSn);
        String payloadIndex = payloadIndex(videoId);
        String channel = sanitizeChannel(sourceSn + "-" + payloadIndex);
        String gatewaySn = gatewaySn(data, requestedSn, sourceSn);
        AgoraTokenService.AgoraLiveTokens tokens = urlType == 0 && agoraTokenService.configured()
                ? agoraTokenService.create(channel, sourceSn)
                : null;
        return new LiveSelection(
                workspaceId,
                gatewaySn,
                sourceSn,
                videoId,
                payloadIndex,
                urlType,
                quality,
                channel,
                "thing/product/" + gatewaySn + "/services",
                tokens);
    }

    private String videoSourceSn(String requestedSn, Map<String, Object> data) {
        String explicitSource = stringValue(firstObject(data, "source_sn", "sourceSn", "video_source_sn", "videoSourceSn", "camera_sn", "cameraSn"));
        if (hasText(explicitSource)) {
            return explicitSource;
        }
        if (hasLiveCapacity(requestedSn)) {
            return requestedSn;
        }
        return database.firstBy("manage_device", "device_sn", requestedSn)
                .map(row -> firstText(
                        database.pickString(row, "child_sn", "childSn"),
                        database.pickString(row, "gateway_sn", "gatewaySn"),
                        requestedSn))
                .orElse(requestedSn);
    }

    private String gatewaySn(Map<String, Object> data, String requestedSn, String sourceSn) {
        String explicit = stringValue(firstObject(data, "gateway_sn", "gatewaySn", "dock_sn", "dockSn"));
        if (hasText(explicit)) {
            return explicit;
        }
        Optional<Map<String, Object>> requested = database.firstBy("manage_device", "device_sn", requestedSn);
        String requestedGateway = requested
                .map(row -> firstText(
                        database.pickString(row, "gateway_sn", "gatewaySn"),
                        hasText(database.pickString(row, "child_sn", "childSn")) ? requestedSn : null))
                .orElse("");
        if (hasText(requestedGateway)) {
            return requestedGateway;
        }
        Optional<Map<String, Object>> source = database.firstBy("manage_device", "device_sn", sourceSn);
        return source.map(row -> firstText(
                        database.pickString(row, "gateway_sn", "gatewaySn"),
                        database.pickString(row, "parent_sn", "parentSn"),
                        hasText(database.pickString(row, "child_sn", "childSn")) ? sourceSn : null,
                        requestedSn,
                        sourceSn))
                .orElse(firstText(requestedSn, sourceSn));
    }

    private boolean hasLiveCapacity(String sn) {
        return hasText(redisState.get("live_capacity:" + sn)) || hasText(redisState.hashGet("live_capacity", sn));
    }

    private String chooseVideoId(String sn) {
        String cached = redisState.get("live_video_id:" + sn);
        if (hasText(cached)) {
            return cached;
        }
        List<Map<String, Object>> cameras = camerasFromJson(firstText(redisState.get("live_capacity:" + sn), redisState.hashGet("live_capacity", sn)));
        if (!cameras.isEmpty()) {
            Map<String, Object> camera = cameras.get(0);
            String cameraIndex = firstText(stringValue(firstObject(camera, "camera_index", "cameraIndex", "index")), "0-0-0");
            Object videosValue = firstObject(camera, "videos_list", "videosList", "videos");
            if (videosValue instanceof List<?> videos && !videos.isEmpty()) {
                Map<String, Object> video = mapValue(videos.get(0));
                String videoIndex = firstText(stringValue(firstObject(video, "video_index", "videoIndex", "index")), "normal-0");
                return sn + "/" + cameraIndex + "/" + videoIndex;
            }
            return sn + "/" + cameraIndex + "/normal-0";
        }
        return sn + "/0-0-0/normal-0";
    }

    private List<Map<String, Object>> camerasFromJson(String raw) {
        if (!hasText(raw)) {
            return Collections.emptyList();
        }
        try {
            Object value = objectMapper.readValue(raw, OBJECT_TYPE);
            if (value instanceof List<?> list) {
                List<Map<String, Object>> out = new ArrayList<>();
                for (Object item : list) {
                    Map<String, Object> row = mapValue(item);
                    if (!row.isEmpty()) {
                        out.add(row);
                    }
                }
                return out;
            }
            Map<String, Object> map = mapValue(value);
            Object camerasValue = firstObject(map, "camera_list", "cameraList", "cameras", "payloads");
            if (camerasValue instanceof List<?> list) {
                List<Map<String, Object>> out = new ArrayList<>();
                for (Object item : list) {
                    Map<String, Object> row = mapValue(item);
                    if (!row.isEmpty()) {
                        out.add(row);
                    }
                }
                return out;
            }
            return map.isEmpty() ? Collections.emptyList() : List.of(map);
        } catch (Exception ignored) {
            return Collections.emptyList();
        }
    }

    private Map<String, Object> mapFromJson(String raw) {
        if (!hasText(raw)) {
            return Collections.emptyMap();
        }
        try {
            return mapValue(objectMapper.readValue(raw, OBJECT_TYPE));
        } catch (Exception ignored) {
            return Collections.emptyMap();
        }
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
        if (row == null) {
            return null;
        }
        for (String key : keys) {
            if (row.containsKey(key) && row.get(key) != null) {
                return row.get(key);
            }
        }
        return null;
    }

    private void putIfText(Map<String, Object> data, String key, String value) {
        if (hasText(value)) {
            data.put(key, value);
        }
    }

    private String snFromVideoId(String videoId, String fallback) {
        if (hasText(videoId)) {
            int slash = videoId.indexOf('/');
            if (slash > 0) {
                return videoId.substring(0, slash);
            }
        }
        return fallback;
    }

    private String payloadIndex(String videoId) {
        if (!hasText(videoId)) {
            return "0-0-0";
        }
        String[] parts = videoId.split("/");
        if (parts.length >= 2 && hasText(parts[1])) {
            return parts[1];
        }
        return "0-0-0";
    }

    private String sanitizeChannel(String value) {
        String out = firstText(value, "wrj-live")
                .replaceAll("[^A-Za-z0-9_-]", "-")
                .replaceAll("-+", "-");
        return out.length() > 64 ? out.substring(0, 64) : out;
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

    private String stringValue(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (hasText(value)) {
                return value;
            }
        }
        return "";
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ignored) {
            return "{}";
        }
    }

    private record LiveSelection(String workspaceId,
                                 String gatewaySn,
                                 String sourceSn,
                                 String videoId,
                                 String payloadIndex,
                                 int urlType,
                                 int videoQuality,
                                 String channel,
                                 String topic,
                                 AgoraTokenService.AgoraLiveTokens agoraTokens) {
    }
}
