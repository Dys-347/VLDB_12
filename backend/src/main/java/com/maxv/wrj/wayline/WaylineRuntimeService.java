package com.maxv.wrj.wayline;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class WaylineRuntimeService {
    private final DatabaseService database;
    private final ObjectMapper objectMapper;
    private final WrjProperties properties;
    private final WaylineFileService waylineFiles;

    public WaylineRuntimeService(DatabaseService database,
                                 ObjectMapper objectMapper,
                                 WrjProperties properties,
                                 WaylineFileService waylineFiles) {
        this.database = database;
        this.objectMapper = objectMapper;
        this.properties = properties;
        this.waylineFiles = waylineFiles;
    }

    public Optional<Map<String, Object>> resourceForFlight(String dockSn, Map<String, Object> request) {
        Map<String, Object> data = mapValue(request.get("data"));
        String flightId = firstText(text(data, "flight_id", "flightId"), text(request, "bid"));
        String workspaceId = firstText(text(data, "workspace_id", "workspaceId"), workspaceForDock(dockSn), properties.getDefaultUser().getWorkspaceId());
        String fileId = firstText(text(data, "file_id", "fileId", "wayline_id", "waylineId"));
        Optional<Map<String, Object>> job = hasText(flightId) ? database.firstBy("wayline_job", "job_id", flightId) : Optional.empty();
        if (job.isPresent()) {
            Map<String, Object> row = job.get();
            workspaceId = firstText(database.pickString(row, "workspace_id", "workspaceId"), workspaceId);
            fileId = firstText(fileId, database.pickString(row, "file_id", "fileId"), database.pickString(row, "wayline_id", "waylineId"));
        }
        if (!hasText(fileId)) {
            return Optional.empty();
        }
        String effectiveWorkspaceId = workspaceId;
        String effectiveFlightId = flightId;
        return waylineFiles.findFile(effectiveWorkspaceId, fileId).map(fileRow -> {
            Map<String, Object> output = new LinkedHashMap<>();
            output.put("file", waylineFiles.fileDescriptor(fileRow));
            output.put("flight_id", effectiveFlightId);
            output.put("flightId", effectiveFlightId);
            output.put("workspace_id", effectiveWorkspaceId);
            output.put("workspaceId", effectiveWorkspaceId);
            return output;
        });
    }

    public Map<String, Object> progressForFlight(String dockSn, Map<String, Object> request) {
        Map<String, Object> data = mapValue(request.get("data"));
        String flightId = firstText(text(data, "flight_id", "flightId"), text(request, "bid"));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("flight_id", flightId);
        out.put("flightId", flightId);
        out.put("dock_sn", dockSn);
        out.put("dockSn", dockSn);
        job(flightId).ifPresent(row -> out.put("job", row));
        out.put("logs", hasText(flightId) ? logs(flightId) : List.of());
        return out;
    }

    public void recordInbound(String dockSn, String category, Map<String, Object> payload) {
        if (!"events".equals(category) && !"services_reply".equals(category)) {
            return;
        }
        String method = text(payload, "method");
        if (!hasText(method) || !method.startsWith("flighttask_")) {
            return;
        }
        Map<String, Object> data = mapValue(payload.get("data"));
        Map<String, Object> output = mapValue(firstObject(data, "output"));
        String jobId = firstText(
                text(data, "flight_id", "flightId"),
                text(output, "flight_id", "flightId"),
                text(payload, "bid"));
        if (!hasText(jobId)) {
            return;
        }
        String status = statusFor(category, method, data, output);
        appendLog(jobId, dockSn, method, status, payload);
        if (hasText(status)) {
            updateStatus(jobId, status, payload);
        }
    }

    private Optional<Map<String, Object>> job(String jobId) {
        return hasText(jobId) ? database.firstBy("wayline_job", "job_id", jobId) : Optional.empty();
    }

    private List<Map<String, Object>> logs(String jobId) {
        if (!database.tableExists("wayline_job_log")) {
            return List.of();
        }
        return database.query("""
                select * from wayline_job_log
                where job_id = :jobId
                order by id desc
                limit 50
                """, Map.of("jobId", jobId));
    }

    private void appendLog(String jobId, String dockSn, String method, String status, Map<String, Object> payload) {
        if (!database.tableExists("wayline_job_log")) {
            return;
        }
        Map<String, Object> data = mapValue(payload.get("data"));
        Object result = firstObject(data, "result", "code");
        long now = System.currentTimeMillis();
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("jobId", jobId);
        params.put("dockSn", dockSn);
        params.put("deviceSn", "");
        params.put("method", method);
        params.put("tid", text(payload, "tid"));
        params.put("bid", text(payload, "bid"));
        params.put("result", result instanceof Number number ? number.intValue() : null);
        params.put("status", firstText(status, ""));
        params.put("message", firstText(text(data, "message", "msg"), text(mapValue(result), "message")));
        params.put("payload", toJson(payload));
        params.put("createTime", now);
        params.put("updateTime", now);
        try {
            database.update("""
                    insert into wayline_job_log(job_id, dock_sn, device_sn, method, tid, bid, result, status, message, payload, create_time, update_time)
                    values (:jobId, :dockSn, :deviceSn, :method, :tid, :bid, :result, :status, :message, cast(:payload as json), :createTime, :updateTime)
                    """, params);
        } catch (Exception ignored) {
        }
    }

    private void updateStatus(String jobId, String status, Map<String, Object> payload) {
        long now = System.currentTimeMillis();
        try {
            database.update("update wayline_job set status = :status, update_time = :now where job_id = :jobId",
                    Map.of("status", status, "now", now, "jobId", jobId));
            if (database.tableExists("uav_flight_task")) {
                database.update("update uav_flight_task set status = :status, service_reply = cast(:reply as json) where job_id = :jobId",
                        Map.of("status", status, "reply", toJson(payload), "jobId", jobId));
            }
        } catch (Exception ignored) {
        }
    }

    private String statusFor(String category, String method, Map<String, Object> data, Map<String, Object> output) {
        Object result = firstObject(data, "result", "code");
        if (result instanceof Number number && number.intValue() != 0) {
            return "failed";
        }
        String reported = firstText(text(output, "status", "state"), text(data, "status", "state"));
        if (hasText(reported)) {
            return reported;
        }
        if ("flighttask_prepare".equals(method) || "flighttask_prepare_reply".equals(method)) {
            return "prepared";
        }
        if ("flighttask_execute".equals(method) || "flighttask_execute_reply".equals(method)) {
            return "executing";
        }
        if ("flighttask_progress".equals(method)) {
            return "progress";
        }
        return hasText(category) ? category : "";
    }

    private String workspaceForDock(String dockSn) {
        return database.firstBy("manage_device", "device_sn", dockSn)
                .map(row -> database.pickString(row, "workspace_id", "workspaceId"))
                .orElse("");
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value == null ? Collections.emptyMap() : value);
        } catch (Exception ignored) {
            return "{}";
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> mapValue(Object value) {
        if (value instanceof Map<?, ?> map) {
            Map<String, Object> out = new LinkedHashMap<>();
            map.forEach((key, item) -> out.put(String.valueOf(key), item));
            return out;
        }
        return new LinkedHashMap<>();
    }

    private Object firstObject(Map<String, Object> body, String... keys) {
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
        Object value = firstObject(body, keys);
        return value == null ? "" : String.valueOf(value);
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.trim().isEmpty() && !"null".equalsIgnoreCase(value.trim())) {
                return value.trim();
            }
        }
        return "";
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
