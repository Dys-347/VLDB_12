package com.maxv.wrj.live;

import com.maxv.wrj.auth.JwtService;
import com.maxv.wrj.auth.ScopeService;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.common.ApiResponse;
import com.maxv.wrj.db.DatabaseService;
import com.maxv.wrj.db.RedisStateService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/manage/api/v1/live")
public class LiveController {
    private final JwtService jwtService;
    private final ScopeService scopeService;
    private final DatabaseService database;
    private final RedisStateService redisState;
    private final LiveRuntimeService liveRuntimeService;

    public LiveController(JwtService jwtService,
                          ScopeService scopeService,
                          DatabaseService database,
                          RedisStateService redisState,
                          LiveRuntimeService liveRuntimeService) {
        this.jwtService = jwtService;
        this.scopeService = scopeService;
        this.database = database;
        this.redisState = redisState;
        this.liveRuntimeService = liveRuntimeService;
    }

    @GetMapping("/capacity")
    public ApiResponse<Object> capacity(@RequestParam(name = "workspace_id", required = false) String workspaceId,
                                        @RequestHeader(value = "Authorization", required = false) String authorization,
                                        @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (workspaceId != null && !workspaceId.isBlank() && !scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        List<Map<String, Object>> devices = devicesForScope(scope, workspaceId);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> device : devices) {
            String deviceSn = database.pickString(device, "device_sn", "deviceSn", "gateway_sn", "gatewaySn");
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("device_sn", deviceSn);
            item.put("deviceSn", deviceSn);
            item.put("name", database.pickString(device, "nickname", "device_name", "name"));
            item.put("workspace_id", database.pickString(device, "workspace_id", "workspaceId"));
            item.put("capacity", firstText(redisState.get("live_capacity:" + deviceSn), redisState.hashGet("live_capacity", deviceSn), ""));
            item.put("available", !deviceSn.isBlank());
            out.add(item);
        }
        return ApiResponse.success(out);
    }

    @PostMapping("/streams/start")
    public ApiResponse<Map<String, Object>> start(@RequestBody(required = false) Map<String, Object> body,
                                                  @RequestHeader(value = "Authorization", required = false) String authorization,
                                                  @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfLiveBodyForbidden(body, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(liveRuntimeService.start(body));
    }

    @PostMapping("/streams/stop")
    public ApiResponse<Map<String, Object>> stop(@RequestBody(required = false) Map<String, Object> body,
                                                 @RequestHeader(value = "Authorization", required = false) String authorization,
                                                 @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfLiveBodyForbidden(body, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(liveRuntimeService.stop(body));
    }

    @PostMapping("/streams/update")
    public ApiResponse<Map<String, Object>> update(@RequestBody(required = false) Map<String, Object> body,
                                                   @RequestHeader(value = "Authorization", required = false) String authorization,
                                                   @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfLiveBodyForbidden(body, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(liveRuntimeService.update(body));
    }

    @PostMapping("/streams/switch")
    public ApiResponse<Map<String, Object>> switchLens(@RequestBody(required = false) Map<String, Object> body,
                                                       @RequestHeader(value = "Authorization", required = false) String authorization,
                                                       @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfLiveBodyForbidden(body, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(liveRuntimeService.switchLens(body));
    }

    @GetMapping("/{workspace_id}/streams/start/{device_sn}")
    public ApiResponse<Map<String, Object>> startByDevice(@PathVariable("workspace_id") String workspaceId,
                                                          @PathVariable("device_sn") String deviceSn,
                                                          @RequestParam(defaultValue = "0") Integer urlType,
                                                          @RequestParam(defaultValue = "2") Integer quality,
                                                          @RequestHeader(value = "Authorization", required = false) String authorization,
                                                          @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(liveRuntimeService.startByDevice(workspaceId, deviceSn, urlType, quality, "startByDevice"));
    }

    @GetMapping("/{workspace_id}/streams/refresh/{device_sn}")
    public ApiResponse<Map<String, Object>> refreshByDevice(@PathVariable("workspace_id") String workspaceId,
                                                            @PathVariable("device_sn") String deviceSn,
                                                            @RequestParam(defaultValue = "0") Integer urlType,
                                                            @RequestParam(defaultValue = "2") Integer quality,
                                                            @RequestHeader(value = "Authorization", required = false) String authorization,
                                                            @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfWorkspaceForbidden(workspaceId, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(liveRuntimeService.startByDevice(workspaceId, deviceSn, urlType, quality, "refreshByDevice"));
    }

    @GetMapping("/streams/clean/{device_sn}")
    public ApiResponse<Map<String, Object>> clean(@PathVariable("device_sn") String deviceSn,
                                                  @RequestHeader(value = "Authorization", required = false) String authorization,
                                                  @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        ApiResponse<Map<String, Object>> denied = denyIfDeviceForbidden(deviceSn, authorization, xAuthToken);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(liveRuntimeService.clean(deviceSn));
    }

    private List<Map<String, Object>> devicesForScope(UserScope scope, String workspaceId) {
        if (workspaceId != null && !workspaceId.isBlank()) {
            return database.list("manage_device", Map.of("workspace_id", workspaceId), 500);
        }
        if (scope.level() <= 1) {
            return database.list("manage_device", Map.of(), 500);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (String allowedWorkspaceId : scopeService.workspaceIds(scope)) {
            out.addAll(database.list("manage_device", Map.of("workspace_id", allowedWorkspaceId), 500));
        }
        return out;
    }

    private ApiResponse<Map<String, Object>> denyIfLiveBodyForbidden(Map<String, Object> body, String authorization, String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (scope.level() <= 1) {
            return null;
        }
        String workspaceId = body == null ? "" : firstText(
                stringValue(body.get("workspace_id")),
                stringValue(body.get("workspaceId")));
        if (!workspaceId.isBlank()) {
            return scopeService.canAccessWorkspace(scope, workspaceId)
                    ? null
                    : ApiResponse.fail(403, "workspace is outside current project scope");
        }
        String deviceSn = body == null ? "" : firstText(
                stringValue(body.get("device_sn")),
                stringValue(body.get("deviceSn")),
                stringValue(body.get("sn")));
        if (!deviceSn.isBlank()) {
            return scopeService.canAccessDevice(scope, deviceSn)
                    ? null
                    : ApiResponse.fail(403, "device is outside current project scope");
        }
        String videoSourceSn = sourceSnFromVideoId(body == null ? "" : firstText(
                stringValue(body.get("video_id")),
                stringValue(body.get("videoId"))));
        if (!videoSourceSn.isBlank()) {
            return scopeService.canAccessDevice(scope, videoSourceSn)
                    ? null
                    : ApiResponse.fail(403, "device is outside current project scope");
        }
        return ApiResponse.fail(400, "workspace_id or device_sn is required");
    }

    private ApiResponse<Map<String, Object>> denyIfWorkspaceForbidden(String workspaceId, String authorization, String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        return null;
    }

    private ApiResponse<Map<String, Object>> denyIfDeviceForbidden(String deviceSn, String authorization, String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (!scopeService.canAccessDevice(scope, deviceSn)) {
            return ApiResponse.fail(403, "device is outside current project scope");
        }
        return null;
    }

    private UserScope currentScope(String authorization, String xAuthToken) {
        String token = firstText(jwtService.stripBearer(authorization), jwtService.stripBearer(xAuthToken));
        return jwtService.parse(token)
                .map(payload -> scopeService.scopeForUsername(String.valueOf(payload.getOrDefault("username", ""))))
                .orElse(null);
    }

    private String sourceSnFromVideoId(String videoId) {
        if (videoId == null || videoId.isBlank()) {
            return "";
        }
        int slash = videoId.indexOf('/');
        return slash > 0 ? videoId.substring(0, slash) : videoId;
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return "";
    }

    private String stringValue(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
