package com.maxv.wrj.device;

import com.maxv.wrj.common.ApiResponse;
import com.maxv.wrj.common.PaginationData;
import com.maxv.wrj.auth.JwtService;
import com.maxv.wrj.auth.ScopeService;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import com.maxv.wrj.db.RedisStateService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/manage/api/v1")
public class DeviceController {
    private final WrjProperties properties;
    private final JwtService jwtService;
    private final ScopeService scopeService;
    private final DatabaseService database;
    private final RedisStateService redisState;

    public DeviceController(WrjProperties properties, JwtService jwtService, ScopeService scopeService, DatabaseService database, RedisStateService redisState) {
        this.properties = properties;
        this.jwtService = jwtService;
        this.scopeService = scopeService;
        this.database = database;
        this.redisState = redisState;
    }

    @GetMapping("/devices/{workspace_id}/devices")
    public ApiResponse<Object> devices(@PathVariable("workspace_id") String workspaceId,
                                       @RequestHeader(value = "Authorization", required = false) String authorization,
                                       @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Object> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        List<Map<String, Object>> rows = database.list("manage_device", Map.of("workspace_id", workspaceId), 500);
        rows.forEach(this::attachRedisStatus);
        return ApiResponse.success(rows);
    }

    @GetMapping("/devices/{workspace_id}/devices/bound")
    public ApiResponse<PaginationData<Map<String, Object>>> boundDevices(@PathVariable("workspace_id") String workspaceId,
                                                                         @RequestParam(name = "page", defaultValue = "1") long page,
                                                                         @RequestParam(name = "page_size", defaultValue = "50") long pageSize,
                                                                         @RequestHeader(value = "Authorization", required = false) String authorization,
                                                                         @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<PaginationData<Map<String, Object>>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        PaginationData<Map<String, Object>> data = database.page("manage_device", Map.of("workspace_id", workspaceId), page, pageSize);
        data.getList().forEach(this::attachRedisStatus);
        return ApiResponse.success(data);
    }

    @GetMapping("/devices/{workspace_id}/devices/hms")
    public ApiResponse<PaginationData<Map<String, Object>>> hms(@PathVariable("workspace_id") String workspaceId,
                                                                @RequestParam(name = "page", defaultValue = "1") long page,
                                                                @RequestParam(name = "page_size", defaultValue = "50") long pageSize,
                                                                @RequestHeader(value = "Authorization", required = false) String authorization,
                                                                @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<PaginationData<Map<String, Object>>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(database.page("manage_device_hms", Map.of("workspace_id", workspaceId), page, pageSize));
    }

    @GetMapping("/devices/{workspace_id}/devices/hms/{device_sn}")
    public ApiResponse<PaginationData<Map<String, Object>>> hmsByDevice(@PathVariable("workspace_id") String workspaceId,
                                                                        @PathVariable("device_sn") String deviceSn,
                                                                        @RequestParam(name = "page", defaultValue = "1") long page,
                                                                        @RequestParam(name = "page_size", defaultValue = "50") long pageSize,
                                                                        @RequestHeader(value = "Authorization", required = false) String authorization,
                                                                        @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<PaginationData<Map<String, Object>>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        Map<String, Object> filters = new LinkedHashMap<>();
        filters.put("workspace_id", workspaceId);
        filters.put("device_sn", deviceSn);
        filters.put("sn", deviceSn);
        return ApiResponse.success(database.page("manage_device_hms", filters, page, pageSize));
    }

    @PutMapping("/devices/{workspace_id}/devices/hms/{device_sn}")
    public ApiResponse<Map<String, Object>> readHmsByDevice(@PathVariable("workspace_id") String workspaceId,
                                                            @PathVariable("device_sn") String deviceSn,
                                                            @RequestHeader(value = "Authorization", required = false) String authorization,
                                                            @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        Map<String, Object> data = dryRun("device:hms:read", Collections.emptyMap());
        data.put("workspace_id", workspaceId);
        data.put("device_sn", deviceSn);
        return ApiResponse.success(data);
    }

    @GetMapping("/devices/{workspace_id}/devices/{device_sn}")
    public ApiResponse<Map<String, Object>> device(@PathVariable("workspace_id") String workspaceId,
                                                   @PathVariable("device_sn") String deviceSn,
                                                   @RequestHeader(value = "Authorization", required = false) String authorization,
                                                   @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        Optional<Map<String, Object>> data = database.first("manage_device", Map.of("workspace_id", workspaceId, "device_sn", deviceSn));
        Map<String, Object> row = data.map(LinkedHashMap::new).orElseGet(LinkedHashMap::new);
        attachRedisStatus(row);
        return ApiResponse.success(row);
    }

    @PutMapping("/devices/{workspace_id}/devices/{device_sn}")
    public ApiResponse<Map<String, Object>> updateDevice(@PathVariable("workspace_id") String workspaceId,
                                                        @PathVariable("device_sn") String deviceSn,
                                                        @RequestBody(required = false) Map<String, Object> body,
                                                        @RequestHeader(value = "Authorization", required = false) String authorization,
                                                        @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        Map<String, Object> data = dryRun("device:update", body);
        data.put("workspace_id", workspaceId);
        data.put("device_sn", deviceSn);
        return ApiResponse.success(data);
    }

    @PutMapping("/devices/{workspace_id}/devices/{device_sn}/property")
    public ApiResponse<Map<String, Object>> deviceProperty(@PathVariable("workspace_id") String workspaceId,
                                                           @PathVariable("device_sn") String deviceSn,
                                                           @RequestBody(required = false) Map<String, Object> body,
                                                           @RequestHeader(value = "Authorization", required = false) String authorization,
                                                           @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        Map<String, Object> data = dryRun("device:property", body);
        data.put("workspace_id", workspaceId);
        data.put("device_sn", deviceSn);
        return ApiResponse.success(data);
    }

    @PostMapping("/devices/{workspace_id}/devices/ota")
    public ApiResponse<Map<String, Object>> ota(@PathVariable("workspace_id") String workspaceId,
                                                @RequestBody(required = false) Map<String, Object> body,
                                                @RequestHeader(value = "Authorization", required = false) String authorization,
                                                @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        Map<String, Object> data = dryRun("device:ota", body);
        data.put("workspace_id", workspaceId);
        return ApiResponse.success(data);
    }

    @PostMapping("/devices/{device_sn}/binding")
    public ApiResponse<Map<String, Object>> bindDevice(@PathVariable("device_sn") String deviceSn,
                                                       @RequestBody(required = false) Map<String, Object> body) {
        Map<String, Object> data = dryRun("device:binding", body);
        data.put("device_sn", deviceSn);
        return ApiResponse.success(data);
    }

    @DeleteMapping("/devices/{device_sn}/unbinding")
    public ApiResponse<Map<String, Object>> unbindDevice(@PathVariable("device_sn") String deviceSn) {
        Map<String, Object> data = dryRun("device:unbinding", Collections.emptyMap());
        data.put("device_sn", deviceSn);
        return ApiResponse.success(data);
    }

    @GetMapping("/workspaces/firmware-release-notes/latest")
    public ApiResponse<Map<String, Object>> latestFirmware(@RequestParam Map<String, String> params) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("device_name", params.getOrDefault("device_name", ""));
        data.put("product_version", "");
        data.put("release_note", "");
        data.put("releaseNote", "");
        return ApiResponse.success(data);
    }

    @GetMapping("/devices/{workspace_id}/topology")
    public ApiResponse<Map<String, Object>> topology(@PathVariable("workspace_id") String workspaceId,
                                                     @RequestHeader(value = "Authorization", required = false) String authorization,
                                                     @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(topologyResponse(workspaceId));
    }

    @GetMapping("/workspaces/{workspace_id}/devices/topologies")
    public ApiResponse<Map<String, Object>> pilotTopology(@PathVariable("workspace_id") String workspaceId,
                                                          @RequestHeader(value = "Authorization", required = false) String authorization,
                                                          @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(topologyResponse(workspaceId));
    }

    @GetMapping("/devices/{workspace_id}/onboarding")
    public ApiResponse<Map<String, Object>> onboarding(@PathVariable("workspace_id") String workspaceId,
                                                       @RequestHeader(value = "Authorization", required = false) String authorization,
                                                       @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        WrjProperties.Onboarding onboarding = properties.getOnboarding();
        Map<String, Object> workspace = database.firstBy("manage_workspace", "workspace_id", workspaceId)
                .map(LinkedHashMap::new)
                .orElseGet(LinkedHashMap::new);
        String bindCode = firstText(
                database.pickString(workspace, "device_binding_code", "deviceBindingCode"),
                database.pickString(workspace, "bind_code", "bindCode"),
                database.pickString(workspace, "binding_code", "bindingCode"),
                workspaceId);
        String workspaceName = firstText(database.pickString(workspace, "workspace_name", "workspaceName"), workspaceId);
        String orgId = firstText(database.pickString(workspace, "org_id", "orgId"), properties.getDefaultUser().getOrgId());
        List<Map<String, Object>> devices = database.list("manage_device", Map.of("workspace_id", workspaceId), 500);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("workspace", workspace);
        data.put("workspace_id", workspaceId);
        data.put("workspaceId", workspaceId);
        data.put("workspace_name", workspaceName);
        data.put("workspaceName", workspaceName);
        data.put("organization_id", orgId);
        data.put("organizationId", orgId);
        data.put("org_id", orgId);
        data.put("orgId", orgId);
        data.put("bind_code", bindCode);
        data.put("bindCode", bindCode);
        data.put("device_binding_code", bindCode);
        data.put("deviceBindingCode", bindCode);
        data.put("binding_code", bindCode);
        data.put("bindingCode", bindCode);
        data.put("platform_name", firstText(database.pickString(workspace, "platform_name", "platformName"), "无人机数智巡检平台"));
        data.put("platformName", data.get("platform_name"));
        data.put("mqtt_gateway_address", onboarding.getGatewayAddress());
        data.put("mqttGatewayAddress", onboarding.getGatewayAddress());
        data.put("mqtt_gateway_display", onboarding.getGatewayDisplay());
        data.put("mqttGatewayDisplay", onboarding.getGatewayDisplay());
        data.put("mqtt_host", onboarding.getMqttHost());
        data.put("mqttHost", onboarding.getMqttHost());
        data.put("mqtt_port", onboarding.getMqttPort());
        data.put("mqttPort", onboarding.getMqttPort());
        data.put("mqtt_protocol", onboarding.getMqttProtocol());
        data.put("mqttProtocol", onboarding.getMqttProtocol());
        data.put("mqtt_tls", onboarding.isMqttTls());
        data.put("mqttTls", onboarding.isMqttTls());
        data.put("mqtt_anonymous", onboarding.isMqttAnonymous());
        data.put("mqttAnonymous", onboarding.isMqttAnonymous());
        data.put("mqtt_username", onboarding.isMqttAnonymous() ? "" : onboarding.getMqttUsername());
        data.put("mqttUsername", data.get("mqtt_username"));
        data.put("mqtt_password", onboarding.isMqttAnonymous() ? "" : onboarding.getMqttPassword());
        data.put("mqttPassword", data.get("mqtt_password"));
        data.put("mqtt_password_required", !onboarding.isMqttAnonymous() && !onboarding.getMqttPassword().isBlank());
        data.put("mqttPasswordRequired", data.get("mqtt_password_required"));
        data.put("mqtt_ready", true);
        data.put("mqttReady", true);
        data.put("deviceCount", devices.size());
        data.put("devices", devices);
        data.put("mqttRequests", List.of(
                "thing/product/{dock_sn}/requests: airport_bind_status",
                "thing/product/{dock_sn}/requests: airport_organization_get",
                "thing/product/{dock_sn}/requests: airport_organization_bind"));
        data.put("note", "请在 DJI Pilot 2 云服务配置中填入 MQTT 网关、账号、密码和绑定码；工作空间 ID 仅用于后台诊断，不是 Pilot 2 必填项。");
        return ApiResponse.success(data);
    }

    private Map<String, Object> topologyResponse(String workspaceId) {
        Map<String, Object> data = new LinkedHashMap<>();
        List<Map<String, Object>> devices = database.list("manage_device", Map.of("workspace_id", workspaceId), 500);
        devices.forEach(this::attachRedisStatus);
        data.put("workspace_id", workspaceId);
        data.put("workspaceId", workspaceId);
        data.put("devices", devices);
        data.put("list", devices);
        return data;
    }

    private Map<String, Object> dryRun(String action, Object body) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("action", action);
        data.put("dry_run", true);
        data.put("dryRun", true);
        data.put("request", body == null ? Collections.emptyMap() : body);
        return data;
    }

    private void attachRedisStatus(Map<String, Object> row) {
        String deviceSn = database.pickString(row, "device_sn", "deviceSn", "gateway_sn", "gatewaySn");
        if (deviceSn.isBlank()) {
            return;
        }
        String osd = firstText(redisState.get("device_osd:" + deviceSn), redisState.get("osd:" + deviceSn));
        String status = redisState.get("device_status:" + deviceSn);
        String state = redisState.get("device_state:" + deviceSn);
        String online = redisState.get("online:" + deviceSn);
        String request = redisState.get("device_request:" + deviceSn);
        boolean mqttAvailable = osd != null || status != null || state != null || request != null || online != null;
        row.put("redis_osd_available", osd != null);
        row.put("redisOsdAvailable", osd != null);
        row.put("redis_status_available", status != null);
        row.put("redisStatusAvailable", status != null);
        row.put("redis_state_available", state != null);
        row.put("redisStateAvailable", state != null);
        row.put("redis_mqtt_available", mqttAvailable);
        row.put("redisMqttAvailable", mqttAvailable);
        row.put("online_status", mqttAvailable);
        row.put("onlineStatus", mqttAvailable);
    }

    private <T> ApiResponse<T> denyIfWorkspaceForbidden(String workspaceId, String authorization, String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        return null;
    }

    private UserScope currentScope(String authorization, String xAuthToken) {
        String token = firstText(jwtService.stripBearer(authorization), jwtService.stripBearer(xAuthToken));
        return jwtService.parse(token)
                .map(payload -> scopeService.scopeForUsername(String.valueOf(payload.getOrDefault("username", ""))))
                .orElse(null);
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return null;
    }
}
