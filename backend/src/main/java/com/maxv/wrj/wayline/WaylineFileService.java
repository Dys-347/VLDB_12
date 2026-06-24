package com.maxv.wrj.wayline;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Service
public class WaylineFileService {
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {
    };

    private final DatabaseService database;
    private final ObjectMapper objectMapper;
    private final WrjProperties properties;
    private final WaylineCoordinateService coordinates;

    public WaylineFileService(DatabaseService database,
                              ObjectMapper objectMapper,
                              WrjProperties properties,
                              WaylineCoordinateService coordinates) {
        this.database = database;
        this.objectMapper = objectMapper;
        this.properties = properties;
        this.coordinates = coordinates;
    }

    public Map<String, Object> createDraft(String workspaceId, Map<String, Object> body, UserScope scope) {
        Map<String, Object> payload = normalizedPayload(workspaceId, body, scope, null);
        upsertWaylineFile(payload, false);
        upsertBusinessWayline(payload, "draft");
        return response(payload, "draft");
    }

    public Map<String, Object> updateDraft(String workspaceId, String waylineId, Map<String, Object> body, UserScope scope) {
        Map<String, Object> payload = normalizedPayload(workspaceId, body, scope, waylineId);
        upsertWaylineFile(payload, false);
        upsertBusinessWayline(payload, "draft");
        return response(payload, "draft");
    }

    public Map<String, Object> buildKmz(String workspaceId, String waylineId, Map<String, Object> body, UserScope scope) {
        Map<String, Object> base = loadPayload(workspaceId, waylineId)
                .orElseGet(() -> new LinkedHashMap<>(body == null ? Collections.emptyMap() : body));
        if (body != null) {
            base.putAll(body);
        }
        Map<String, Object> payload = normalizedPayload(workspaceId, base, scope, waylineId);
        List<Map<String, Object>> points = pointList(payload.get("points"));
        if (points.size() < 2) {
            throw new IllegalArgumentException("wayline must contain at least two points before KMZ build");
        }
        GeneratedKmz kmz = generateKmz(payload, points);
        writeKmz(kmz.objectKey(), kmz.bytes());

        payload.put("object_key", kmz.objectKey());
        payload.put("objectKey", kmz.objectKey());
        payload.put("url", publicUrl(workspaceId, string(payload, "wayline_id")));
        payload.put("file_url", payload.get("url"));
        payload.put("fileUrl", payload.get("url"));
        payload.put("fingerprint", kmz.fingerprint());
        payload.put("sign", kmz.fingerprint());
        payload.put("size", kmz.bytes().length);
        payload.put("size_bytes", kmz.bytes().length);
        payload.put("mileage", BigDecimal.valueOf(mileage(points)).setScale(2, java.math.RoundingMode.HALF_UP));
        payload.put("point_count", points.size());
        payload.put("wpml_summary", Map.of(
                "coordinate_system", "WGS84",
                "point_count", points.size(),
                "template_entry", "wpmz/template.kml",
                "wayline_entry", "wpmz/waylines.wpml"
        ));

        upsertWaylineFile(payload, true);
        upsertBusinessWayline(payload, "ready");
        return response(payload, "ready");
    }

    public List<Map<String, Object>> drafts(String workspaceId, UserScope scope, int limit) {
        return listWaylines(workspaceId, scope, true, limit);
    }

    public List<Map<String, Object>> waylines(String workspaceId, UserScope scope, int limit) {
        return listWaylines(workspaceId, scope, false, limit);
    }

    public Optional<Map<String, Object>> detail(String workspaceId, String waylineId, UserScope scope) {
        return findFile(workspaceId, waylineId)
                .filter(row -> canSee(scope, row))
                .map(this::decorateRow);
    }

    public void deleteDraft(String workspaceId, String waylineId, UserScope scope) {
        Map<String, Object> params = Map.of("workspaceId", workspaceId, "waylineId", waylineId);
        database.update("delete from wayline_file where workspace_id = :workspaceId and wayline_id = :waylineId", params);
        database.update("update uav_wayline set deleted_at = now(3), status = 'deleted' where workspace_id = :workspaceId and wayline_id = :waylineId", params);
    }

    public Optional<Path> downloadPath(String workspaceId, String waylineId) {
        return findFile(workspaceId, waylineId)
                .map(row -> database.pickString(row, "object_key", "objectKey"))
                .filter(this::hasText)
                .map(this::storagePath)
                .filter(Files::exists);
    }

    public Optional<Map<String, Object>> findFile(String workspaceId, String waylineOrFileId) {
        if (!hasText(waylineOrFileId) || !database.tableExists("wayline_file")) {
            return Optional.empty();
        }
        Optional<Map<String, Object>> byWayline = database.queryOne("""
                select wf.*, uw.project_id, uw.section_id, uw.status
                from wayline_file wf
                left join uav_wayline uw on uw.wayline_id = wf.wayline_id
                where wf.workspace_id = :workspaceId
                  and wf.wayline_id = :id
                limit 1
                """, Map.of("workspaceId", workspaceId, "id", waylineOrFileId));
        if (byWayline.isPresent()) {
            return byWayline;
        }
        return database.queryOne("""
                select wf.*, uw.project_id, uw.section_id, uw.status
                from wayline_file wf
                left join uav_wayline uw on uw.wayline_id = wf.wayline_id
                where wf.workspace_id = :workspaceId
                  and wf.file_id = :id
                limit 1
                """, Map.of("workspaceId", workspaceId, "id", waylineOrFileId));
    }

    public Map<String, Object> fileDescriptor(Map<String, Object> row) {
        Map<String, Object> file = new LinkedHashMap<>();
        file.put("url", database.pickString(row, "url", "file_url", "fileUrl"));
        file.put("fingerprint", firstText(database.pickString(row, "fingerprint"), database.pickString(row, "sign")));
        file.put("object_key", database.pickString(row, "object_key", "objectKey"));
        file.put("objectKey", file.get("object_key"));
        file.put("wayline_id", database.pickString(row, "wayline_id", "waylineId"));
        file.put("waylineId", file.get("wayline_id"));
        file.put("file_id", firstText(database.pickString(row, "file_id", "fileId"), String.valueOf(file.get("wayline_id"))));
        file.put("fileId", file.get("file_id"));
        file.put("name", database.pickString(row, "name", "wayline_name", "waylineName"));
        file.put("size", database.pick(row, "size", "size_bytes", "sizeBytes"));
        return file;
    }

    private Map<String, Object> normalizedPayload(String workspaceId,
                                                  Map<String, Object> body,
                                                  UserScope scope,
                                                  String forcedWaylineId) {
        Map<String, Object> safeBody = new LinkedHashMap<>(body == null ? Collections.emptyMap() : body);
        String waylineId = firstText(forcedWaylineId, text(safeBody, "wayline_id", "waylineId", "id"), "wl-" + UUID.randomUUID());
        String name = firstText(text(safeBody, "name", "wayline_name", "waylineName"), "未命名航线");
        String projectId = firstText(text(safeBody, "project_id", "projectId"), firstProjectId(scope));
        String sectionId = firstText(text(safeBody, "section_id", "sectionId"), firstSectionId(scope));
        String groupId = firstText(text(safeBody, "group_id", "groupId"), scope == null ? properties.getDefaultUser().getOrgId() : scope.orgId());
        List<Map<String, Object>> points = coordinates.normalizePoints(safeBody);
        int waylineType = waylineType(safeBody);
        int templateType = templateType(safeBody, waylineType);

        Map<String, Object> payload = new LinkedHashMap<>(safeBody);
        payload.put("schema_version", firstText(text(safeBody, "schema_version", "schemaVersion"), "maxv-wayline-v1"));
        payload.put("schemaVersion", payload.get("schema_version"));
        payload.put("wayline_id", waylineId);
        payload.put("waylineId", waylineId);
        payload.put("file_id", firstText(text(safeBody, "file_id", "fileId"), waylineId));
        payload.put("fileId", payload.get("file_id"));
        payload.put("name", name);
        payload.put("wayline_name", name);
        payload.put("waylineName", name);
        payload.put("workspace_id", workspaceId);
        payload.put("workspaceId", workspaceId);
        payload.put("project_id", projectId);
        payload.put("projectId", projectId);
        payload.put("section_id", sectionId);
        payload.put("sectionId", sectionId);
        payload.put("group_id", groupId);
        payload.put("groupId", groupId);
        payload.put("coordinate_system", "WGS84");
        payload.put("coordinateSystem", "WGS84");
        payload.put("source_coordinate_system", firstSourceCoordinateSystem(points, safeBody));
        payload.put("sourceCoordinateSystem", payload.get("source_coordinate_system"));
        payload.put("points", points);
        payload.put("point_count", points.size());
        payload.put("pointCount", points.size());
        payload.put("wayline_type", waylineType);
        payload.put("waylineType", waylineType);
        payload.put("template_type", templateType);
        payload.put("templateType", templateType);
        payload.put("device_model_key", firstText(text(safeBody, "device_model_key", "deviceModelKey", "drone_model", "droneModel"), "M3D_DOCK"));
        payload.put("deviceModelKey", payload.get("device_model_key"));
        payload.put("payload_model_key", firstText(text(safeBody, "payload_model_key", "payloadModelKey", "payload_model", "payloadModel"), "M3TD_CAMERA"));
        payload.put("payloadModelKey", payload.get("payload_model_key"));
        payload.put("global", normalizedGlobal(safeBody, points));
        return payload;
    }

    private Map<String, Object> normalizedGlobal(Map<String, Object> body, List<Map<String, Object>> points) {
        Map<String, Object> current = mapValue(firstObject(body, "global", "settings", "mission"));
        double height = points.isEmpty() ? doubleValue(firstObject(body, "height", "altitude", "alt"), 120.0) : doubleValue(points.get(0).get("height"), 120.0);
        double speed = points.isEmpty() ? doubleValue(firstObject(body, "speed"), 8.0) : doubleValue(points.get(0).get("speed"), 8.0);
        current.putIfAbsent("altitude", height);
        current.putIfAbsent("height", height);
        current.putIfAbsent("speed", speed);
        current.putIfAbsent("rth_altitude", intValue(firstObject(body, "rth_altitude", "rthAltitude"), 120));
        current.putIfAbsent("finish_action", firstText(text(body, "finish_action", "finishAction"), "goHome"));
        current.putIfAbsent("lost_action", firstText(text(body, "lost_action", "lostAction"), "goBack"));
        return current;
    }

    private void upsertWaylineFile(Map<String, Object> payload, boolean built) {
        if (!database.tableExists("wayline_file")) {
            return;
        }
        long now = Instant.now().toEpochMilli();
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("waylineId", string(payload, "wayline_id"));
        params.put("fileId", string(payload, "file_id"));
        params.put("name", string(payload, "name"));
        params.put("workspaceId", string(payload, "workspace_id"));
        params.put("groupId", string(payload, "group_id"));
        params.put("objectKey", string(payload, "object_key"));
        params.put("url", string(payload, "url"));
        params.put("fileUrl", firstText(string(payload, "file_url"), string(payload, "url")));
        params.put("sign", string(payload, "sign"));
        params.put("fingerprint", string(payload, "fingerprint"));
        params.put("size", longValue(payload.get("size"), 0L));
        params.put("deviceModelKey", string(payload, "device_model_key"));
        params.put("payloadModelKey", string(payload, "payload_model_key"));
        params.put("waylineType", intValue(payload.get("wayline_type"), 0));
        params.put("templateType", intValue(payload.get("template_type"), 0));
        params.put("templateTypes", String.valueOf(params.get("templateType")));
        params.put("userName", string(payload, "username"));
        params.put("payload", toJson(payload));
        params.put("mileage", payload.getOrDefault("mileage", BigDecimal.ZERO));
        params.put("createTime", now);
        params.put("updateTime", now);
        database.update("""
                insert into wayline_file(
                    wayline_id, file_id, name, workspace_id, group_id,
                    object_key, url, file_url, sign, fingerprint, size,
                    device_model_key, payload_model_key, payload_model_keys,
                    template_types, template_type, wayline_type, user_name,
                    payload, mileage, create_time, update_time
                ) values (
                    :waylineId, :fileId, :name, :workspaceId, :groupId,
                    :objectKey, :url, :fileUrl, :sign, :fingerprint, :size,
                    :deviceModelKey, :payloadModelKey, :payloadModelKey,
                    :templateTypes, :templateType, :waylineType, :userName,
                    cast(:payload as json), :mileage, :createTime, :updateTime
                )
                on duplicate key update
                    file_id = values(file_id),
                    name = values(name),
                    group_id = values(group_id),
                    object_key = if(:objectKey = '', object_key, values(object_key)),
                    url = if(:url = '', url, values(url)),
                    file_url = if(:fileUrl = '', file_url, values(file_url)),
                    sign = if(:sign = '', sign, values(sign)),
                    fingerprint = if(:fingerprint = '', fingerprint, values(fingerprint)),
                    size = if(:size = 0 and %s, size, values(size)),
                    device_model_key = values(device_model_key),
                    payload_model_key = values(payload_model_key),
                    payload_model_keys = values(payload_model_keys),
                    template_types = values(template_types),
                    template_type = values(template_type),
                    wayline_type = values(wayline_type),
                    payload = values(payload),
                    mileage = values(mileage),
                    update_time = values(update_time)
                """.formatted(built ? "false" : "true"), params);
    }

    private void upsertBusinessWayline(Map<String, Object> payload, String status) {
        if (!database.tableExists("uav_wayline")) {
            return;
        }
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("waylineId", string(payload, "wayline_id"));
        params.put("workspaceId", string(payload, "workspace_id"));
        params.put("projectId", emptyToNull(string(payload, "project_id")));
        params.put("sectionId", emptyToNull(string(payload, "section_id")));
        params.put("groupId", emptyToNull(string(payload, "group_id")));
        params.put("name", string(payload, "name"));
        params.put("waylineType", intValue(payload.get("wayline_type"), 0));
        params.put("templateType", intValue(payload.get("template_type"), 0));
        params.put("deviceModelKey", string(payload, "device_model_key"));
        params.put("payloadModelKey", string(payload, "payload_model_key"));
        params.put("objectKey", string(payload, "object_key"));
        params.put("url", string(payload, "url"));
        params.put("fingerprint", string(payload, "fingerprint"));
        params.put("sizeBytes", longValue(payload.get("size_bytes"), longValue(payload.get("size"), 0L)));
        params.put("mileage", payload.getOrDefault("mileage", BigDecimal.ZERO));
        params.put("pointCount", intValue(payload.get("point_count"), 0));
        params.put("waylineJson", toJson(payload));
        params.put("wpmlSummary", toJson(payload.getOrDefault("wpml_summary", Collections.emptyMap())));
        params.put("status", status);
        params.put("createdBy", numericOrNull(string(payload, "created_by")));
        try {
            database.update("""
                    insert into uav_wayline(
                        wayline_id, workspace_id, project_id, section_id, group_id,
                        wayline_name, wayline_type, template_type, device_model_key, payload_model_key,
                        object_key, url, fingerprint, size_bytes, mileage_m, point_count,
                        wayline_json, wpml_summary, status, created_by
                    ) values (
                        :waylineId, :workspaceId, :projectId, :sectionId, :groupId,
                        :name, :waylineType, :templateType, :deviceModelKey, :payloadModelKey,
                        :objectKey, :url, :fingerprint, :sizeBytes, :mileage, :pointCount,
                        cast(:waylineJson as json), cast(:wpmlSummary as json), :status, :createdBy
                    )
                    on duplicate key update
                        project_id = values(project_id),
                        section_id = values(section_id),
                        group_id = values(group_id),
                        wayline_name = values(wayline_name),
                        wayline_type = values(wayline_type),
                        template_type = values(template_type),
                        device_model_key = values(device_model_key),
                        payload_model_key = values(payload_model_key),
                        object_key = if(:objectKey = '', object_key, values(object_key)),
                        url = if(:url = '', url, values(url)),
                        fingerprint = if(:fingerprint = '', fingerprint, values(fingerprint)),
                        size_bytes = if(:sizeBytes = 0, size_bytes, values(size_bytes)),
                        mileage_m = values(mileage_m),
                        point_count = values(point_count),
                        wayline_json = values(wayline_json),
                        wpml_summary = values(wpml_summary),
                        status = values(status),
                        deleted_at = null
                    """, params);
        } catch (Exception ignored) {
            // Business mirror tables are useful for the UI, but the DJI-compatible wayline_file is the source of truth.
        }
    }

    private List<Map<String, Object>> listWaylines(String workspaceId, UserScope scope, boolean draftsOnly, int limit) {
        if (!database.tableExists("wayline_file")) {
            return List.of();
        }
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("workspaceId", workspaceId);
        params.put("limit", Math.max(1, Math.min(limit, 200)));
        StringBuilder sql = new StringBuilder("""
                select wf.*, uw.project_id, uw.section_id, uw.status
                from wayline_file wf
                left join uav_wayline uw on uw.wayline_id = wf.wayline_id
                where wf.workspace_id = :workspaceId
                  and (uw.deleted_at is null or uw.deleted_at is null)
                """);
        if (draftsOnly) {
            sql.append(" and (uw.status is null or uw.status = 'draft') ");
        }
        appendScopeFilter(sql, params, scope);
        sql.append(" order by wf.update_time desc limit :limit");
        List<Map<String, Object>> rows = database.query(sql.toString(), params);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            out.add(decorateRow(row));
        }
        return out;
    }

    private void appendScopeFilter(StringBuilder sql, Map<String, Object> params, UserScope scope) {
        if (scope == null || scope.level() <= 1) {
            return;
        }
        Set<String> projectIds = scope.projectIds() == null ? Set.of() : new HashSet<>(scope.projectIds());
        if (projectIds.isEmpty()) {
            sql.append(" and 1 = 0 ");
            return;
        }
        sql.append(" and uw.project_id in (:projectIds) ");
        params.put("projectIds", projectIds);
    }

    private Optional<Map<String, Object>> loadPayload(String workspaceId, String waylineId) {
        return findFile(workspaceId, waylineId).map(row -> {
            Object rawPayload = database.pick(row, "payload", "wayline_json", "waylineJson");
            Map<String, Object> payload = mapFromJson(rawPayload == null ? "" : String.valueOf(rawPayload));
            if (payload.isEmpty()) {
                payload.put("wayline_id", database.pickString(row, "wayline_id", "waylineId"));
                payload.put("name", database.pickString(row, "name"));
                payload.put("workspace_id", database.pickString(row, "workspace_id", "workspaceId"));
            }
            return payload;
        });
    }

    private GeneratedKmz generateKmz(Map<String, Object> payload, List<Map<String, Object>> points) {
        try {
            String template = templateKml(payload, points);
            String waylines = waylinesWpml(payload, points);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            try (ZipOutputStream zip = new ZipOutputStream(output, StandardCharsets.UTF_8)) {
                addZipEntry(zip, "wpmz/template.kml", template);
                addZipEntry(zip, "wpmz/waylines.wpml", waylines);
            }
            byte[] bytes = output.toByteArray();
            String fingerprint = sha256(bytes);
            String objectKey = "wayline/" + encodePath(string(payload, "workspace_id")) + "/" + encodePath(string(payload, "wayline_id")) + ".kmz";
            return new GeneratedKmz(objectKey, fingerprint, bytes);
        } catch (Exception ex) {
            throw new IllegalStateException("failed to build wayline KMZ: " + ex.getMessage(), ex);
        }
    }

    private String templateKml(Map<String, Object> payload, List<Map<String, Object>> points) {
        StringBuilder xml = xmlHeader(payload, points);
        xml.append("      <wpml:templateType>waypoint</wpml:templateType>\n");
        xml.append("      <wpml:templateId>0</wpml:templateId>\n");
        xml.append("      <wpml:waylineCoordinateSysParam>\n");
        xml.append("        <wpml:coordinateMode>WGS84</wpml:coordinateMode>\n");
        xml.append("        <wpml:heightMode>relativeToStartPoint</wpml:heightMode>\n");
        xml.append("      </wpml:waylineCoordinateSysParam>\n");
        appendPlacemark(xml, points, true);
        xml.append("    </Folder>\n");
        xml.append("  </Document>\n");
        xml.append("</kml>\n");
        return xml.toString();
    }

    private String waylinesWpml(Map<String, Object> payload, List<Map<String, Object>> points) {
        StringBuilder xml = xmlHeader(payload, points);
        xml.append("      <wpml:templateId>0</wpml:templateId>\n");
        xml.append("      <wpml:executeHeightMode>relativeToStartPoint</wpml:executeHeightMode>\n");
        xml.append("      <wpml:waylineId>0</wpml:waylineId>\n");
        xml.append("      <wpml:distance>").append(format(mileage(points))).append("</wpml:distance>\n");
        xml.append("      <wpml:duration>").append(Math.max(1, Math.round(mileage(points) / Math.max(1, globalSpeed(payload))))).append("</wpml:duration>\n");
        xml.append("      <wpml:autoFlightSpeed>").append(format(globalSpeed(payload))).append("</wpml:autoFlightSpeed>\n");
        appendPlacemark(xml, points, false);
        xml.append("    </Folder>\n");
        xml.append("  </Document>\n");
        xml.append("</kml>\n");
        return xml.toString();
    }

    private StringBuilder xmlHeader(Map<String, Object> payload, List<Map<String, Object>> points) {
        Map<String, Object> global = mapValue(payload.get("global"));
        StringBuilder xml = new StringBuilder();
        xml.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        xml.append("<kml xmlns=\"http://www.opengis.net/kml/2.2\" xmlns:wpml=\"http://www.dji.com/wpmz/1.0.2\">\n");
        xml.append("  <Document>\n");
        xml.append("    <wpml:author>").append(escape(firstText(string(payload, "username"), "wrj"))).append("</wpml:author>\n");
        xml.append("    <wpml:createTime>").append(System.currentTimeMillis()).append("</wpml:createTime>\n");
        xml.append("    <wpml:updateTime>").append(System.currentTimeMillis()).append("</wpml:updateTime>\n");
        xml.append("    <wpml:missionConfig>\n");
        xml.append("      <wpml:flyToWaylineMode>safely</wpml:flyToWaylineMode>\n");
        xml.append("      <wpml:finishAction>").append(escape(firstText(String.valueOf(global.get("finish_action")), "goHome"))).append("</wpml:finishAction>\n");
        xml.append("      <wpml:exitOnRCLost>executeLostAction</wpml:exitOnRCLost>\n");
        xml.append("      <wpml:executeRCLostAction>").append(escape(firstText(String.valueOf(global.get("lost_action")), "goBack"))).append("</wpml:executeRCLostAction>\n");
        xml.append("      <wpml:takeOffSecurityHeight>20</wpml:takeOffSecurityHeight>\n");
        xml.append("      <wpml:globalTransitionalSpeed>").append(format(globalSpeed(payload))).append("</wpml:globalTransitionalSpeed>\n");
        xml.append("    </wpml:missionConfig>\n");
        xml.append("    <Folder>\n");
        xml.append("      <wpml:waylineId>0</wpml:waylineId>\n");
        xml.append("      <name>").append(escape(string(payload, "name"))).append("</name>\n");
        xml.append("      <wpml:coordinateMode>WGS84</wpml:coordinateMode>\n");
        xml.append("      <wpml:payloadModelKey>").append(escape(string(payload, "payload_model_key"))).append("</wpml:payloadModelKey>\n");
        xml.append("      <wpml:droneInfo><wpml:droneEnumValue>67</wpml:droneEnumValue><wpml:droneSubEnumValue>0</wpml:droneSubEnumValue></wpml:droneInfo>\n");
        xml.append("      <wpml:payloadInfo><wpml:payloadEnumValue>53</wpml:payloadEnumValue><wpml:payloadSubEnumValue>0</wpml:payloadSubEnumValue><wpml:payloadPositionIndex>0</wpml:payloadPositionIndex></wpml:payloadInfo>\n");
        return xml;
    }

    private void appendPlacemark(StringBuilder xml, List<Map<String, Object>> points, boolean template) {
        int index = 0;
        for (Map<String, Object> point : points) {
            double longitude = doubleValue(point.get("longitude"), 0);
            double latitude = doubleValue(point.get("latitude"), 0);
            double height = doubleValue(point.get("height"), 120);
            double speed = doubleValue(point.get("speed"), 8);
            xml.append("      <Placemark>\n");
            xml.append("        <Point><coordinates>").append(format(longitude)).append(",").append(format(latitude)).append("</coordinates></Point>\n");
            xml.append("        <wpml:index>").append(index).append("</wpml:index>\n");
            xml.append("        <wpml:ellipsoidHeight>").append(format(height)).append("</wpml:ellipsoidHeight>\n");
            xml.append("        <wpml:height>").append(format(height)).append("</wpml:height>\n");
            xml.append("        <wpml:waypointSpeed>").append(format(speed)).append("</wpml:waypointSpeed>\n");
            xml.append("        <wpml:waypointHeadingParam><wpml:waypointHeadingMode>followWayline</wpml:waypointHeadingMode></wpml:waypointHeadingParam>\n");
            xml.append("        <wpml:waypointTurnParam><wpml:waypointTurnMode>toPointAndStopWithDiscontinuityCurvature</wpml:waypointTurnMode><wpml:waypointTurnDampingDist>0</wpml:waypointTurnDampingDist></wpml:waypointTurnParam>\n");
            if (!template) {
                appendActions(xml, point, index);
            }
            xml.append("      </Placemark>\n");
            index++;
        }
    }

    private void appendActions(StringBuilder xml, Map<String, Object> point, int pointIndex) {
        Object actionsValue = point.get("actions");
        if (!(actionsValue instanceof List<?> actions) || actions.isEmpty()) {
            return;
        }
        xml.append("        <wpml:actionGroup>\n");
        xml.append("          <wpml:actionGroupId>").append(pointIndex).append("</wpml:actionGroupId>\n");
        xml.append("          <wpml:actionGroupStartIndex>").append(pointIndex).append("</wpml:actionGroupStartIndex>\n");
        xml.append("          <wpml:actionGroupEndIndex>").append(pointIndex).append("</wpml:actionGroupEndIndex>\n");
        xml.append("          <wpml:actionGroupMode>sequence</wpml:actionGroupMode>\n");
        xml.append("          <wpml:actionTrigger><wpml:actionTriggerType>reachPoint</wpml:actionTriggerType></wpml:actionTrigger>\n");
        int actionId = 0;
        for (Object actionValue : actions) {
            Map<String, Object> action = mapValue(actionValue);
            String type = firstText(text(action, "type", "action", "name"), "take_photo").toLowerCase(Locale.ROOT).replace('-', '_');
            String function = switch (type) {
                case "start_record", "start_recording", "record_start", "camera_recording_start" -> "startRecord";
                case "stop_record", "stop_recording", "record_stop", "camera_recording_stop" -> "stopRecord";
                case "gimbal_rotate", "gimbal_pitch" -> "gimbalRotate";
                case "hover" -> "hover";
                default -> "takePhoto";
            };
            xml.append("          <wpml:action>\n");
            xml.append("            <wpml:actionId>").append(actionId++).append("</wpml:actionId>\n");
            xml.append("            <wpml:actionActuatorFunc>").append(function).append("</wpml:actionActuatorFunc>\n");
            xml.append("            <wpml:actionActuatorFuncParam>\n");
            xml.append("              <wpml:payloadPositionIndex>").append(escape(firstText(text(action, "payload_index", "payloadIndex"), "0"))).append("</wpml:payloadPositionIndex>\n");
            if ("gimbalRotate".equals(function)) {
                xml.append("              <wpml:gimbalPitchRotateEnable>1</wpml:gimbalPitchRotateEnable>\n");
                xml.append("              <wpml:gimbalPitchRotateAngle>").append(format(doubleValue(firstObject(action, "pitch", "gimbal_pitch", "gimbalPitch"), doubleValue(point.get("gimbal_pitch"), -45)))).append("</wpml:gimbalPitchRotateAngle>\n");
            }
            if ("hover".equals(function)) {
                xml.append("              <wpml:hoverTime>").append(Math.max(1, intValue(firstObject(action, "seconds", "duration"), 3))).append("</wpml:hoverTime>\n");
            }
            xml.append("            </wpml:actionActuatorFuncParam>\n");
            xml.append("          </wpml:action>\n");
        }
        xml.append("        </wpml:actionGroup>\n");
    }

    private void addZipEntry(ZipOutputStream zip, String name, String content) throws Exception {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(content.getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }

    private void writeKmz(String objectKey, byte[] bytes) {
        try {
            Path path = storagePath(objectKey);
            Files.createDirectories(path.getParent());
            Files.write(path, bytes);
        } catch (Exception ex) {
            throw new IllegalStateException("failed to write KMZ: " + ex.getMessage(), ex);
        }
    }

    private Path storagePath(String objectKey) {
        Path root = Path.of(firstText(properties.getWayline().getStorageRoot(), "/opt/wrj-mvp/backend/waylines")).normalize();
        return root.resolve(objectKey).normalize();
    }

    private String publicUrl(String workspaceId, String waylineId) {
        String base = firstText(properties.getWayline().getPublicBaseUrl(),
                "http://" + firstText(properties.getOnboarding().getHost(), "127.0.0.1") + "/uav-new-api");
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base + "/wayline/api/v1/workspaces/" + encodePath(workspaceId) + "/waylines/" + encodePath(waylineId) + "/download";
    }

    private Map<String, Object> decorateRow(Map<String, Object> row) {
        Map<String, Object> out = new LinkedHashMap<>(row);
        Map<String, Object> payload = mapFromJson(String.valueOf(database.pick(row, "payload", "wayline_json", "waylineJson")));
        if (!payload.isEmpty()) {
            out.put("payload", payload);
            out.put("points", payload.getOrDefault("points", Collections.emptyList()));
            out.put("coordinate_system", payload.getOrDefault("coordinate_system", "WGS84"));
            out.put("source_coordinate_system", payload.getOrDefault("source_coordinate_system", "WGS84"));
            out.put("point_count", payload.getOrDefault("point_count", 0));
        }
        out.put("file", fileDescriptor(row));
        out.put("issue_available", hasText(database.pickString(row, "url")) && hasText(firstText(database.pickString(row, "fingerprint"), database.pickString(row, "sign"))));
        out.put("issueAvailable", out.get("issue_available"));
        return out;
    }

    private Map<String, Object> response(Map<String, Object> payload, String status) {
        Map<String, Object> out = new LinkedHashMap<>(payload);
        out.put("status", status);
        out.put("issue_available", "ready".equals(status) && hasText(string(payload, "url")) && hasText(string(payload, "fingerprint")));
        out.put("issueAvailable", out.get("issue_available"));
        out.put("file", Map.of(
                "url", string(payload, "url"),
                "fingerprint", string(payload, "fingerprint"),
                "object_key", string(payload, "object_key"),
                "wayline_id", string(payload, "wayline_id"),
                "file_id", string(payload, "file_id")
        ));
        return out;
    }

    private boolean canSee(UserScope scope, Map<String, Object> row) {
        if (scope == null) {
            return false;
        }
        if (scope.level() <= 1) {
            return true;
        }
        String projectId = database.pickString(row, "project_id", "projectId");
        return hasText(projectId) && scope.projectIds().contains(projectId);
    }

    private String firstSourceCoordinateSystem(List<Map<String, Object>> points, Map<String, Object> body) {
        if (!points.isEmpty()) {
            return String.valueOf(points.get(0).getOrDefault("source_coordinate_system", "WGS84"));
        }
        return firstText(text(body, "coordinate_system", "coordinateSystem", "source_coordinate_system", "sourceCoordinateSystem"), "WGS84");
    }

    private int waylineType(Map<String, Object> body) {
        Object value = firstObject(body, "wayline_type", "waylineType");
        if (value instanceof Number number) {
            return number.intValue();
        }
        String type = firstText(String.valueOf(firstObject(body, "type", "wayline_kind", "waylineKind")), "waypoint").toLowerCase(Locale.ROOT);
        if (type.contains("mapping")) {
            return 1;
        }
        if (type.contains("strip")) {
            return 2;
        }
        return 0;
    }

    private int templateType(Map<String, Object> body, int waylineType) {
        Object value = firstObject(body, "template_type", "templateType");
        if (value instanceof Number number) {
            return number.intValue();
        }
        return waylineType;
    }

    private double mileage(List<Map<String, Object>> points) {
        double total = 0;
        for (int i = 1; i < points.size(); i++) {
            total += distance(
                    doubleValue(points.get(i - 1).get("longitude"), 0),
                    doubleValue(points.get(i - 1).get("latitude"), 0),
                    doubleValue(points.get(i).get("longitude"), 0),
                    doubleValue(points.get(i).get("latitude"), 0));
        }
        return total;
    }

    private double distance(double lng1, double lat1, double lng2, double lat2) {
        double earth = 6371008.8;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return earth * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private double globalSpeed(Map<String, Object> payload) {
        Map<String, Object> global = mapValue(payload.get("global"));
        return doubleValue(firstObject(global, "speed", "global_speed", "globalSpeed"), 8.0);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> pointList(Object value) {
        if (!(value instanceof List<?> list)) {
            return List.of();
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Map<?, ?> map) {
                Map<String, Object> point = new LinkedHashMap<>();
                map.forEach((key, raw) -> point.put(String.valueOf(key), raw));
                out.add(point);
            }
        }
        return out;
    }

    private String sha256(byte[] bytes) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        return HexFormat.of().formatHex(digest.digest(bytes));
    }

    private String encodePath(String value) {
        return URLEncoder.encode(firstText(value, "unknown"), StandardCharsets.UTF_8).replace("+", "%20");
    }

    private String escape(String value) {
        return firstText(value, "")
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }

    private String format(double value) {
        return BigDecimal.valueOf(value).stripTrailingZeros().toPlainString();
    }

    private Map<String, Object> mapFromJson(String raw) {
        if (!hasText(raw) || "null".equalsIgnoreCase(raw)) {
            return new LinkedHashMap<>();
        }
        try {
            return objectMapper.readValue(raw, MAP_TYPE);
        } catch (Exception ignored) {
            return new LinkedHashMap<>();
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

    private String firstProjectId(UserScope scope) {
        if (scope == null || scope.projectIds() == null || scope.projectIds().isEmpty()) {
            return "";
        }
        return scope.projectIds().iterator().next();
    }

    private String firstSectionId(UserScope scope) {
        if (scope == null || scope.sectionIds() == null || scope.sectionIds().isEmpty()) {
            return "";
        }
        return scope.sectionIds().iterator().next();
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

    private double doubleValue(Object value, double fallback) {
        if (value instanceof Number number) {
            return number.doubleValue();
        }
        try {
            return Double.parseDouble(String.valueOf(value));
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private record GeneratedKmz(String objectKey, String fingerprint, byte[] bytes) {
    }
}
