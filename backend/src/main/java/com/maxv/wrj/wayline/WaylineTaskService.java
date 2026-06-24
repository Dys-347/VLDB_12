package com.maxv.wrj.wayline;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.control.ControlCommandService;
import com.maxv.wrj.db.DatabaseService;
import com.maxv.wrj.db.RedisStateService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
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

@Service
public class WaylineTaskService {
    private final DatabaseService database;
    private final ObjectMapper objectMapper;
    private final WrjProperties properties;
    private final ControlCommandService control;
    private final WaylineFileService waylineFiles;
    private final RedisStateService redisState;

    public WaylineTaskService(DatabaseService database,
                              ObjectMapper objectMapper,
                              WrjProperties properties,
                              ControlCommandService control,
                              WaylineFileService waylineFiles,
                              RedisStateService redisState) {
        this.database = database;
        this.objectMapper = objectMapper;
        this.properties = properties;
        this.control = control;
        this.waylineFiles = waylineFiles;
        this.redisState = redisState;
    }

    public Map<String, Object> missionContext(String workspaceId, UserScope scope) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("workspace_id", workspaceId);
        data.put("workspaceId", workspaceId);
        data.put("docks", dockList(workspaceId, scope));
        data.put("waylines", waylineFiles.waylines(workspaceId, scope, 100));
        data.put("jobs", jobs(workspaceId, scope, 1, 20).get("list"));
        data.put("default_dock_sn", firstDockSn(workspaceId));
        data.put("defaultDockSn", data.get("default_dock_sn"));
        data.put("publish_enabled", properties.getControl().isPublishEnabled());
        data.put("publishEnabled", data.get("publish_enabled"));
        data.put("dry_run", !properties.getControl().isPublishEnabled());
        data.put("dryRun", data.get("dry_run"));
        data.put("allowed_sns", allowedControlSns());
        data.put("allowedSns", data.get("allowed_sns"));
        return data;
    }

    public Map<String, Object> preview(String workspaceId, Map<String, Object> body, UserScope scope) {
        return issue(workspaceId, body, scope, true);
    }

    public Map<String, Object> issue(String workspaceId, Map<String, Object> body, UserScope scope, boolean preview) {
        Map<String, Object> request = new LinkedHashMap<>(body == null ? Collections.emptyMap() : body);
        String waylineId = firstText(text(request, "wayline_id", "waylineId", "file_id", "fileId"));
        if (!hasText(waylineId)) {
            throw new IllegalArgumentException("wayline_id is required");
        }
        Map<String, Object> wayline = waylineFiles.findFile(workspaceId, waylineId)
                .orElseThrow(() -> new IllegalArgumentException("wayline file is not ready: " + waylineId));
        Map<String, Object> file = waylineFiles.fileDescriptor(wayline);
        if (!hasText(String.valueOf(file.get("url"))) || !hasText(String.valueOf(file.get("fingerprint")))) {
            throw new IllegalArgumentException("wayline KMZ must be built before task issue");
        }

        String dockSn = firstText(text(request, "dock_sn", "dockSn", "device_sn", "deviceSn", "sn"), firstDockSn(workspaceId));
        if (!hasText(dockSn)) {
            throw new IllegalArgumentException("dock_sn is required");
        }
        Map<String, Object> dock = deviceRow(dockSn).orElse(Collections.emptyMap());
        String jobId = firstText(text(request, "job_id", "jobId", "flight_id", "flightId"), "job-" + UUID.randomUUID());
        String taskName = firstText(text(request, "name", "task_name", "taskName"), "航线任务-" + jobId);
        long executeTime = longValue(firstObject(request, "execute_time", "executeTime"), System.currentTimeMillis() + 60_000L);
        int taskType = intValue(firstObject(request, "task_type", "taskType"), 0);
        int waylineType = intValue(database.pick(wayline, "wayline_type", "waylineType"), 0);
        int rthAltitude = intValue(firstObject(request, "rth_altitude", "rthAltitude"), 120);
        int outOfControlAction = intValue(firstObject(request, "out_of_control_action", "outOfControlAction"), 0);
        int exitWhenRcLost = intValue(firstObject(request, "exit_wayline_when_rc_lost", "exitWaylineWhenRcLost"), 1);

        Map<String, Object> preparePayload = new LinkedHashMap<>();
        preparePayload.put("flight_id", jobId);
        preparePayload.put("execute_time", executeTime);
        preparePayload.put("task_type", taskType);
        preparePayload.put("wayline_type", waylineType);
        preparePayload.put("rth_altitude", rthAltitude);
        preparePayload.put("out_of_control_action", outOfControlAction);
        preparePayload.put("exit_wayline_when_rc_lost", exitWhenRcLost);
        preparePayload.put("file", file);
        preparePayload.put("wayline_id", database.pickString(wayline, "wayline_id", "waylineId"));
        preparePayload.put("workspace_id", workspaceId);
        preparePayload.put("dock_sn", dockSn);

        Map<String, Object> executePayload = new LinkedHashMap<>();
        executePayload.put("flight_id", jobId);
        executePayload.put("workspace_id", workspaceId);
        executePayload.put("dock_sn", dockSn);

        Map<String, Object> job = jobRecord(workspaceId, request, wayline, dock, jobId, taskName, dockSn,
                taskType, waylineType, executeTime, rthAltitude, outOfControlAction, exitWhenRcLost,
                preparePayload, executePayload, preview);
        saveJob(job);

        boolean commandPreview = preview || !properties.getControl().isPublishEnabled();
        Map<String, Object> prepareRecord = control.command(dockSn, "flighttask_prepare", preparePayload, scope, commandPreview);
        appendLog(jobId, dockSn, "flighttask_prepare", prepareRecord);

        List<Map<String, Object>> records = new ArrayList<>();
        records.add(prepareRecord);
        Object executeFlag = firstObject(request, "execute", "auto_execute", "autoExecute", "start_now", "startNow");
        if (Boolean.TRUE.equals(executeFlag) || "true".equalsIgnoreCase(String.valueOf(executeFlag))) {
            Map<String, Object> executeRecord = control.command(dockSn, "flighttask_execute", executePayload, scope, commandPreview);
            appendLog(jobId, dockSn, "flighttask_execute", executeRecord);
            records.add(executeRecord);
        }

        Map<String, Object> preflight = preflightSummary(workspaceId, wayline, file, dock, dockSn, records, preview);
        boolean preflightOk = Boolean.TRUE.equals(preflight.get("ok"));
        String finalStatus = preview
                ? "preview"
                : !preflightOk
                ? "preflight-blocked"
                : properties.getControl().isPublishEnabled() ? "prepared" : "dry-run";
        updateJobStatus(jobId, finalStatus);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("job", job(jobId).orElse(job));
        out.put("prepare_payload", preparePayload);
        out.put("preparePayload", preparePayload);
        out.put("execute_payload", executePayload);
        out.put("executePayload", executePayload);
        out.put("prepare", prepareRecord);
        out.put("records", records);
        out.put("dry_run", commandPreview);
        out.put("dryRun", commandPreview);
        out.put("publish_enabled", properties.getControl().isPublishEnabled());
        out.put("publishEnabled", properties.getControl().isPublishEnabled());
        out.put("resource", Map.of("file", file));
        out.put("preflight", preflight);
        out.put("preflight_items", preflight.get("items"));
        out.put("preflightItems", preflight.get("items"));
        return out;
    }

    public Map<String, Object> execute(String workspaceId, String jobId, Map<String, Object> body, UserScope scope) {
        Map<String, Object> job = job(jobId)
                .filter(row -> workspaceId.equals(database.pickString(row, "workspace_id", "workspaceId")))
                .orElseThrow(() -> new IllegalArgumentException("flight task not found: " + jobId));
        String dockSn = firstText(database.pickString(job, "dock_sn", "dockSn"), text(body, "dock_sn", "dockSn"));
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("flight_id", jobId);
        payload.put("workspace_id", workspaceId);
        payload.put("dock_sn", dockSn);
        boolean commandPreview = !properties.getControl().isPublishEnabled();
        Map<String, Object> record = control.command(dockSn, "flighttask_execute", payload, scope, commandPreview);
        appendLog(jobId, dockSn, "flighttask_execute", record);
        updateJobStatus(jobId, properties.getControl().isPublishEnabled() ? "executing" : "dry-run");
        return Map.of(
                "job", job(jobId).orElse(job),
                "execute", record,
                "dry_run", commandPreview,
                "publish_enabled", properties.getControl().isPublishEnabled()
        );
    }

    public Map<String, Object> jobs(String workspaceId, UserScope scope, long page, long pageSize) {
        if (!database.tableExists("wayline_job")) {
            return Map.of("list", List.of(), "page", page, "pageSize", pageSize, "total", 0);
        }
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("workspaceId", workspaceId);
        params.put("limit", Math.max(1, Math.min(pageSize, 200)));
        params.put("offset", (Math.max(1, page) - 1) * Math.max(1, Math.min(pageSize, 200)));
        StringBuilder where = new StringBuilder(" where workspace_id = :workspaceId ");
        appendScopeFilter(where, params, scope);
        long total = database.queryOne("select count(*) as total from wayline_job " + where, params)
                .map(row -> longValue(database.pick(row, "total"), 0L))
                .orElse(0L);
        List<Map<String, Object>> rows = database.query("select * from wayline_job " + where + " order by update_time desc limit :limit offset :offset", params);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("list", rows);
        out.put("page", Math.max(1, page));
        out.put("pageSize", Math.max(1, Math.min(pageSize, 200)));
        out.put("total", total);
        return out;
    }

    public Optional<Map<String, Object>> job(String jobId) {
        return database.firstBy("wayline_job", "job_id", jobId);
    }

    public List<Map<String, Object>> logs(String jobId) {
        if (!database.tableExists("wayline_job_log")) {
            return List.of();
        }
        return database.query("""
                select * from wayline_job_log
                where job_id = :jobId
                order by id desc
                limit 200
                """, Map.of("jobId", jobId));
    }

    private Map<String, Object> jobRecord(String workspaceId,
                                          Map<String, Object> request,
                                          Map<String, Object> wayline,
                                          Map<String, Object> dock,
                                          String jobId,
                                          String taskName,
                                          String dockSn,
                                          int taskType,
                                          int waylineType,
                                          long executeTime,
                                          int rthAltitude,
                                          int outOfControlAction,
                                          int exitWhenRcLost,
                                          Map<String, Object> preparePayload,
                                          Map<String, Object> executePayload,
                                          boolean preview) {
        Map<String, Object> job = new LinkedHashMap<>();
        job.put("job_id", jobId);
        job.put("jobId", jobId);
        job.put("name", taskName);
        job.put("workspace_id", workspaceId);
        job.put("workspaceId", workspaceId);
        job.put("file_id", firstText(database.pickString(wayline, "file_id", "fileId"), database.pickString(wayline, "wayline_id", "waylineId")));
        job.put("fileId", job.get("file_id"));
        job.put("wayline_id", database.pickString(wayline, "wayline_id", "waylineId"));
        job.put("waylineId", job.get("wayline_id"));
        job.put("project_id", firstText(text(request, "project_id", "projectId"), database.pickString(wayline, "project_id", "projectId")));
        job.put("projectId", job.get("project_id"));
        job.put("section_id", firstText(text(request, "section_id", "sectionId"), database.pickString(wayline, "section_id", "sectionId")));
        job.put("sectionId", job.get("section_id"));
        job.put("dock_sn", dockSn);
        job.put("dockSn", dockSn);
        job.put("device_sn", firstText(database.pickString(dock, "child_sn", "childSn"), dockSn));
        job.put("deviceSn", job.get("device_sn"));
        job.put("gateway_sn", firstText(database.pickString(dock, "gateway_sn", "gatewaySn"), dockSn));
        job.put("gatewaySn", job.get("gateway_sn"));
        job.put("username", text(request, "username"));
        job.put("task_type", taskType);
        job.put("taskType", taskType);
        job.put("wayline_type", waylineType);
        job.put("waylineType", waylineType);
        job.put("status", preview ? "preview" : properties.getControl().isPublishEnabled() ? "created" : "dry-run");
        job.put("execute_time", executeTime);
        job.put("executeTime", executeTime);
        job.put("rth_altitude", rthAltitude);
        job.put("rthAltitude", rthAltitude);
        job.put("out_of_control_action", outOfControlAction);
        job.put("outOfControlAction", outOfControlAction);
        job.put("exit_wayline_when_rc_lost", exitWhenRcLost);
        job.put("exitWaylineWhenRcLost", exitWhenRcLost);
        job.put("conditions", request.getOrDefault("conditions", Collections.emptyMap()));
        job.put("break_point", request.getOrDefault("break_point", Collections.emptyMap()));
        job.put("object_key", database.pickString(wayline, "object_key", "objectKey"));
        job.put("objectKey", job.get("object_key"));
        job.put("file_url", database.pickString(wayline, "url", "file_url", "fileUrl"));
        job.put("fileUrl", job.get("file_url"));
        job.put("prepare_payload", preparePayload);
        job.put("execute_payload", executePayload);
        job.put("created_by", text(request, "created_by", "createdBy"));
        return job;
    }

    private void saveJob(Map<String, Object> job) {
        if (!database.tableExists("wayline_job")) {
            return;
        }
        long now = System.currentTimeMillis();
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("jobId", string(job, "job_id"));
        params.put("name", string(job, "name"));
        params.put("workspaceId", string(job, "workspace_id"));
        params.put("fileId", string(job, "file_id"));
        params.put("waylineId", string(job, "wayline_id"));
        params.put("dockSn", string(job, "dock_sn"));
        params.put("deviceSn", string(job, "device_sn"));
        params.put("gatewaySn", string(job, "gateway_sn"));
        params.put("username", string(job, "username"));
        params.put("taskType", intValue(job.get("task_type"), 0));
        params.put("waylineType", intValue(job.get("wayline_type"), 0));
        params.put("status", string(job, "status"));
        params.put("executeTime", longValue(job.get("execute_time"), now));
        params.put("rthAltitude", intValue(job.get("rth_altitude"), 120));
        params.put("outOfControlAction", intValue(job.get("out_of_control_action"), 0));
        params.put("exitWaylineWhenRcLost", intValue(job.get("exit_wayline_when_rc_lost"), 1));
        params.put("conditions", toJson(job.get("conditions")));
        params.put("breakPoint", toJson(job.get("break_point")));
        params.put("objectKey", string(job, "object_key"));
        params.put("fileUrl", string(job, "file_url"));
        params.put("createTime", now);
        params.put("updateTime", now);
        database.update("""
                insert into wayline_job(
                    job_id, name, workspace_id, file_id, wayline_id, dock_sn, device_sn, gateway_sn,
                    username, task_type, wayline_type, status, execute_time, rth_altitude,
                    out_of_control_action, exit_wayline_when_rc_lost, conditions, break_point,
                    object_key, file_url, create_time, update_time
                ) values (
                    :jobId, :name, :workspaceId, :fileId, :waylineId, :dockSn, :deviceSn, :gatewaySn,
                    :username, :taskType, :waylineType, :status, :executeTime, :rthAltitude,
                    :outOfControlAction, :exitWaylineWhenRcLost, cast(:conditions as json), cast(:breakPoint as json),
                    :objectKey, :fileUrl, :createTime, :updateTime
                )
                on duplicate key update
                    name = values(name),
                    file_id = values(file_id),
                    wayline_id = values(wayline_id),
                    dock_sn = values(dock_sn),
                    device_sn = values(device_sn),
                    gateway_sn = values(gateway_sn),
                    task_type = values(task_type),
                    wayline_type = values(wayline_type),
                    status = values(status),
                    execute_time = values(execute_time),
                    rth_altitude = values(rth_altitude),
                    out_of_control_action = values(out_of_control_action),
                    exit_wayline_when_rc_lost = values(exit_wayline_when_rc_lost),
                    conditions = values(conditions),
                    break_point = values(break_point),
                    object_key = values(object_key),
                    file_url = values(file_url),
                    update_time = values(update_time)
                """, params);
        saveBusinessTask(job);
    }

    private void saveBusinessTask(Map<String, Object> job) {
        if (!database.tableExists("uav_flight_task")) {
            return;
        }
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("jobId", string(job, "job_id"));
        params.put("workspaceId", string(job, "workspace_id"));
        params.put("projectId", emptyToNull(string(job, "project_id")));
        params.put("sectionId", emptyToNull(string(job, "section_id")));
        params.put("waylineId", emptyToNull(string(job, "wayline_id")));
        params.put("dockSn", string(job, "dock_sn"));
        params.put("taskName", string(job, "name"));
        params.put("taskType", intValue(job.get("task_type"), 0));
        params.put("waylineType", intValue(job.get("wayline_type"), 0));
        params.put("status", string(job, "status"));
        params.put("executeTime", Instant.ofEpochMilli(longValue(job.get("execute_time"), System.currentTimeMillis())));
        params.put("rthAltitude", BigDecimal.valueOf(intValue(job.get("rth_altitude"), 120)));
        params.put("outOfControlAction", intValue(job.get("out_of_control_action"), 0));
        params.put("exitWaylineWhenRcLost", intValue(job.get("exit_wayline_when_rc_lost"), 1));
        params.put("readyConditions", toJson(job.get("conditions")));
        params.put("breakPoint", toJson(job.get("break_point")));
        params.put("preparePayload", toJson(job.get("prepare_payload")));
        params.put("executePayload", toJson(job.get("execute_payload")));
        params.put("createdBy", numericOrNull(string(job, "created_by")));
        try {
            database.update("""
                    insert into uav_flight_task(
                        job_id, workspace_id, project_id, section_id, wayline_id, dock_sn, task_name,
                        task_type, wayline_type, status, execute_time, rth_altitude, out_of_control_action,
                        exit_wayline_when_rc_lost, ready_conditions, break_point, prepare_payload,
                        execute_payload, created_by
                    ) values (
                        :jobId, :workspaceId, :projectId, :sectionId, :waylineId, :dockSn, :taskName,
                        :taskType, :waylineType, :status, :executeTime, :rthAltitude, :outOfControlAction,
                        :exitWaylineWhenRcLost, cast(:readyConditions as json), cast(:breakPoint as json),
                        cast(:preparePayload as json), cast(:executePayload as json), :createdBy
                    )
                    on duplicate key update
                        project_id = values(project_id),
                        section_id = values(section_id),
                        wayline_id = values(wayline_id),
                        dock_sn = values(dock_sn),
                        task_name = values(task_name),
                        task_type = values(task_type),
                        wayline_type = values(wayline_type),
                        status = values(status),
                        execute_time = values(execute_time),
                        rth_altitude = values(rth_altitude),
                        out_of_control_action = values(out_of_control_action),
                        exit_wayline_when_rc_lost = values(exit_wayline_when_rc_lost),
                        ready_conditions = values(ready_conditions),
                        break_point = values(break_point),
                        prepare_payload = values(prepare_payload),
                        execute_payload = values(execute_payload)
                    """, params);
        } catch (Exception ignored) {
            // The compatibility table has FKs to local business entities; keep wayline_job as the resilient task source.
        }
    }

    private void appendLog(String jobId, String dockSn, String method, Map<String, Object> payload) {
        if (!database.tableExists("wayline_job_log")) {
            return;
        }
        long now = System.currentTimeMillis();
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("jobId", jobId);
        params.put("dockSn", dockSn);
        params.put("deviceSn", firstText(String.valueOf(payload.get("device_sn")), String.valueOf(payload.get("deviceSn"))));
        params.put("method", method);
        params.put("tid", String.valueOf(payload.getOrDefault("tid", "")));
        params.put("bid", String.valueOf(payload.getOrDefault("bid", "")));
        params.put("result", Boolean.TRUE.equals(payload.get("published")) ? 0 : null);
        params.put("status", String.valueOf(payload.getOrDefault("status", "")));
        params.put("message", firstText(String.valueOf(payload.get("error")), ""));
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

    private void updateJobStatus(String jobId, String status) {
        long now = System.currentTimeMillis();
        database.update("update wayline_job set status = :status, update_time = :now where job_id = :jobId",
                Map.of("status", status, "now", now, "jobId", jobId));
        if (database.tableExists("uav_flight_task")) {
            try {
                database.update("update uav_flight_task set status = :status where job_id = :jobId",
                        Map.of("status", status, "jobId", jobId));
            } catch (Exception ignored) {
            }
        }
    }

    private Map<String, Object> preflightSummary(String workspaceId,
                                                 Map<String, Object> wayline,
                                                 Map<String, Object> file,
                                                 Map<String, Object> dock,
                                                 String dockSn,
                                                 List<Map<String, Object>> commandRecords,
                                                 boolean preview) {
        boolean publishEnabled = properties.getControl().isPublishEnabled();
        List<Map<String, Object>> items = new ArrayList<>();
        Map<String, Object> controlPreflight = firstControlPreflight(commandRecords);

        boolean kmzReady = hasText(String.valueOf(file.get("url"))) && hasText(String.valueOf(file.get("fingerprint")));
        items.add(checkItem("wayline-kmz", "航线KMZ资源", kmzReady ? "passed" : "blocked",
                kmzReady ? "KMZ下载地址和指纹已生成" : "KMZ未生成或缺少文件指纹",
                file.get("url"), "url + fingerprint"));

        String droneSn = firstText(
                database.pickString(dock, "child_sn", "childSn", "aircraft_sn", "aircraftSn", "drone_sn", "droneSn"),
                database.pickString(dock, "device_sn", "deviceSn", "sn"));
        Map<String, Object> dockOsd = firstRuntimeMap(dockSn, "device_osd", "osd", "online");
        Map<String, Object> droneOsd = firstRuntimeMap(droneSn, "device_osd", "osd", "online");

        boolean online = Boolean.TRUE.equals(controlPreflight.get("online"))
                || !dockOsd.isEmpty()
                || !droneOsd.isEmpty();
        items.add(checkItem("dock-online", "机场MQTT在线", online ? "passed" : "blocked",
                online ? "已收到机场或飞行器最近上报" : "未收到机场最近MQTT/Redis状态",
                dockSn, "recent MQTT state"));

        long lastTimestamp = Math.max(timestampOf(dockOsd), timestampOf(droneOsd));
        long ageMs = lastTimestamp > 0 ? Math.max(0, System.currentTimeMillis() - lastTimestamp) : -1;
        boolean fresh = lastTimestamp > 0 && ageMs <= 120_000L;
        items.add(checkItem("runtime-freshness", "状态上报新鲜度", fresh ? "passed" : "blocked",
                fresh ? "最近状态上报在2分钟内" : "未收到2分钟内的状态上报",
                ageMs >= 0 ? ageMs + " ms" : "unknown", "<= 120000 ms"));

        double longitude = firstDouble(droneOsd, Double.NaN, "longitude", "lng", "lon");
        double latitude = firstDouble(droneOsd, Double.NaN, "latitude", "lat");
        boolean positionValid = isValidCoordinate(longitude, latitude);
        items.add(checkItem("drone-position", "飞行器定位", positionValid ? "passed" : "blocked",
                positionValid ? "飞行器已上报有效经纬度" : "飞行器经纬度无效或为0,0",
                positionValid ? longitude + "," + latitude : "invalid", "valid WGS84 coordinate"));

        Double battery = firstDoubleObject(dockOsd, "capacity_percent", "capacityPercent", "battery_capacity_percent", "batteryCapacityPercent");
        String batteryStatus = battery == null ? "blocked" : battery >= 30.0 ? "passed" : battery >= 15.0 ? "warning" : "blocked";
        String batteryMessage = battery == null
                ? "未收到飞行器电量"
                : battery >= 30.0 ? "飞行器电量满足起飞前检查" : "飞行器电量低于建议阈值";
        items.add(checkItem("drone-battery", "飞行器电量", batteryStatus, batteryMessage,
                battery == null ? "unknown" : battery + "%", ">= 30%"));

        String dockFirmware = firstText(database.pickString(dock, "firmware_version", "firmwareVersion"), "");
        String droneFirmware = hasText(droneSn)
                ? database.firstBy("manage_device", "device_sn", droneSn)
                .map(row -> database.pickString(row, "firmware_version", "firmwareVersion"))
                .orElse("")
                : "";
        String firmwareStatus;
        String firmwareMessage;
        if (hasText(dockFirmware) && hasText(droneFirmware)) {
            firmwareStatus = dockFirmware.equals(droneFirmware) ? "passed" : "blocked";
            firmwareMessage = dockFirmware.equals(droneFirmware) ? "机场与飞行器固件版本一致" : "机场与飞行器固件版本不一致";
        } else {
            firmwareStatus = publishEnabled ? "blocked" : "warning";
            firmwareMessage = "未收到完整固件版本，无法确认一致性";
        }
        items.add(checkItem("firmware-consistency", "固件一致性", firmwareStatus, firmwareMessage,
                "dock=" + firstText(dockFirmware, "unknown") + ", drone=" + firstText(droneFirmware, "unknown"), "same version"));

        addWeatherItem(items, dockOsd, "wind-speed", "风速计", publishEnabled, 8.0,
                "wind_speed", "windSpeed", "windspeed");
        addWeatherItem(items, dockOsd, "rainfall", "雨雪气象", publishEnabled, 1.0,
                "rainfall", "rain", "precipitation", "snowfall", "snow");

        List<String> controlBlockers = stringList(controlPreflight.get("blockers"));
        List<String> controlWarnings = stringList(controlPreflight.get("warnings"));
        String controlStatus = controlBlockers.isEmpty() ? (controlWarnings.isEmpty() ? "passed" : "warning") : "blocked";
        String controlMessage = !controlBlockers.isEmpty()
                ? String.join("；", controlBlockers)
                : !controlWarnings.isEmpty() ? String.join("；", controlWarnings) : "飞控权限、项目权限和白名单检查通过";
        items.add(checkItem("control-permission", "飞控权限与白名单", controlStatus, controlMessage,
                publishEnabled ? "real publish" : "dry-run", "authorized"));

        List<String> blockers = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        for (Map<String, Object> item : items) {
            String status = String.valueOf(item.get("status"));
            String message = String.valueOf(item.get("message"));
            if ("blocked".equals(status)) {
                blockers.add(String.valueOf(item.get("name")) + "：" + message);
            } else if ("warning".equals(status)) {
                warnings.add(String.valueOf(item.get("name")) + "：" + message);
            }
        }
        boolean ok = blockers.isEmpty();
        String status = ok ? warnings.isEmpty() ? "passed" : "warning" : "blocked";
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("workspace_id", workspaceId);
        out.put("workspaceId", workspaceId);
        out.put("dock_sn", dockSn);
        out.put("dockSn", dockSn);
        out.put("drone_sn", droneSn);
        out.put("droneSn", droneSn);
        out.put("wayline_id", database.pickString(wayline, "wayline_id", "waylineId"));
        out.put("waylineId", out.get("wayline_id"));
        out.put("status", status);
        out.put("ok", ok);
        out.put("passed", ok);
        out.put("ready", ok);
        out.put("preview", preview);
        out.put("dry_run", !publishEnabled || preview);
        out.put("dryRun", out.get("dry_run"));
        out.put("publish_enabled", publishEnabled);
        out.put("publishEnabled", publishEnabled);
        out.put("items", items);
        out.put("checks", items);
        out.put("blockers", blockers);
        out.put("warnings", warnings);
        out.put("message", ok
                ? warnings.isEmpty() ? "起飞前检查通过" : "起飞前检查通过，但存在需要人工确认的告警"
                : "起飞前检查未通过，已阻断飞行任务");
        return out;
    }

    private void addWeatherItem(List<Map<String, Object>> items,
                                Map<String, Object> source,
                                String id,
                                String name,
                                boolean publishEnabled,
                                double max,
                                String... keys) {
        Double value = firstDoubleObject(source, keys);
        if (value == null) {
            items.add(checkItem(id, name, publishEnabled ? "blocked" : "warning",
                    "未收到" + name + "数据，无法确认现场气象",
                    "unknown", "<= " + max));
            return;
        }
        boolean pass = value <= max;
        items.add(checkItem(id, name, pass ? "passed" : "blocked",
                pass ? name + "在安全阈值内" : name + "超过安全阈值",
                value, "<= " + max));
    }

    private Map<String, Object> checkItem(String id, String name, String status, String message, Object value, Object threshold) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", id);
        item.put("name", name);
        item.put("label", name);
        item.put("status", status);
        item.put("passed", "passed".equals(status) || "warning".equals(status));
        item.put("blocking", "blocked".equals(status));
        item.put("message", message);
        item.put("value", value);
        item.put("threshold", threshold);
        return item;
    }

    private Map<String, Object> firstControlPreflight(List<Map<String, Object>> commandRecords) {
        for (Map<String, Object> record : commandRecords) {
            Map<String, Object> preflight = mapValue(record.get("preflight"));
            if (!preflight.isEmpty()) {
                return preflight;
            }
        }
        return Collections.emptyMap();
    }

    private Map<String, Object> firstRuntimeMap(String sn, String... prefixes) {
        if (!hasText(sn)) {
            return Collections.emptyMap();
        }
        for (String prefix : prefixes) {
            Map<String, Object> value = mapFromJson(redisState.get(prefix + ":" + sn));
            if (!value.isEmpty()) {
                return value;
            }
        }
        return Collections.emptyMap();
    }

    private long timestampOf(Map<String, Object> payload) {
        Object raw = firstRecursive(payload, "timestamp", "time", "ts");
        long value = longValue(raw, -1L);
        if (value > 0 && value < 10_000_000_000L) {
            value *= 1000L;
        }
        return value;
    }

    private boolean isValidCoordinate(double longitude, double latitude) {
        return Double.isFinite(longitude)
                && Double.isFinite(latitude)
                && Math.abs(longitude) <= 180.0
                && Math.abs(latitude) <= 90.0
                && !(Math.abs(longitude) < 0.000001 && Math.abs(latitude) < 0.000001);
    }

    private Double firstDoubleObject(Map<String, Object> payload, String... keys) {
        Object raw = firstRecursive(payload, keys);
        if (raw == null) {
            return null;
        }
        if (raw instanceof Number number) {
            return number.doubleValue();
        }
        try {
            return Double.parseDouble(String.valueOf(raw));
        } catch (Exception ignored) {
            return null;
        }
    }

    private double firstDouble(Map<String, Object> payload, double fallback, String... keys) {
        Double value = firstDoubleObject(payload, keys);
        return value == null ? fallback : value;
    }

    private Object firstRecursive(Object value, String... keys) {
        Set<String> normalized = Arrays.stream(keys)
                .map(this::normalizeKey)
                .collect(java.util.stream.Collectors.toSet());
        return findRecursive(value, normalized);
    }

    private Object findRecursive(Object value, Set<String> normalizedKeys) {
        if (value instanceof Map<?, ?> map) {
            for (Map.Entry<?, ?> entry : map.entrySet()) {
                if (normalizedKeys.contains(normalizeKey(String.valueOf(entry.getKey()))) && entry.getValue() != null) {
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

    private String normalizeKey(String value) {
        return value == null ? "" : value.replace("_", "").replace("-", "").toLowerCase(Locale.ROOT);
    }

    private Map<String, Object> mapFromJson(String raw) {
        if (!hasText(raw)) {
            return Collections.emptyMap();
        }
        try {
            return mapValue(objectMapper.readValue(raw, Object.class));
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

    private List<String> stringList(Object value) {
        if (value instanceof List<?> list) {
            return list.stream().map(String::valueOf).filter(this::hasText).toList();
        }
        return List.of();
    }

    private List<Map<String, Object>> dockList(String workspaceId, UserScope scope) {
        if (!database.tableExists("manage_device")) {
            return List.of();
        }
        List<Map<String, Object>> rows = database.list("manage_device", Map.of("workspace_id", workspaceId), 200);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String sn = database.pickString(row, "device_sn", "deviceSn");
            if (scope != null && scope.level() > 1 && !workspaceId.equals(database.pickString(row, "workspace_id", "workspaceId"))) {
                continue;
            }
            boolean dockLike = hasText(database.pickString(row, "child_sn", "childSn")) || !hasText(database.pickString(row, "parent_sn", "parentSn"));
            if (!dockLike) {
                continue;
            }
            Map<String, Object> item = new LinkedHashMap<>(row);
            item.put("dock_sn", sn);
            item.put("dockSn", sn);
            out.add(item);
        }
        return out;
    }

    private void appendScopeFilter(StringBuilder where, Map<String, Object> params, UserScope scope) {
        if (scope == null || scope.level() <= 1) {
            return;
        }
        if (scope.projectIds() == null || scope.projectIds().isEmpty()) {
            where.append(" and 1 = 0 ");
            return;
        }
        where.append(" and (wayline_id in (select wayline_id from uav_wayline where project_id in (:projectIds)) or workspace_id = :workspaceId) ");
        params.put("projectIds", scope.projectIds());
    }

    private Optional<Map<String, Object>> deviceRow(String sn) {
        return hasText(sn) ? database.firstBy("manage_device", "device_sn", sn) : Optional.empty();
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

    private List<String> allowedControlSns() {
        return Arrays.stream(firstText(properties.getControl().getAllowedSns(), "").split(","))
                .map(String::trim)
                .filter(this::hasText)
                .distinct()
                .toList();
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value == null ? Collections.emptyMap() : value);
        } catch (Exception ignored) {
            return "{}";
        }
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

    private String string(Map<String, Object> body, String key) {
        Object value = body.get(key);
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

    private String emptyToNull(String value) {
        return hasText(value) ? value : null;
    }

    private Long numericOrNull(String value) {
        try {
            return hasText(value) ? Long.parseLong(value) : null;
        } catch (NumberFormatException ignored) {
            return null;
        }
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
}
