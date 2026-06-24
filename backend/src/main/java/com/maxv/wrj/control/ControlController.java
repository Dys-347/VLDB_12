package com.maxv.wrj.control;

import com.maxv.wrj.auth.JwtService;
import com.maxv.wrj.auth.ScopeService;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.common.ApiResponse;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/control/api/v1")
public class ControlController {
    private final JwtService jwtService;
    private final ScopeService scopeService;
    private final ControlCommandService control;

    public ControlController(JwtService jwtService, ScopeService scopeService, ControlCommandService control) {
        this.jwtService = jwtService;
        this.scopeService = scopeService;
        this.control = control;
    }

    @GetMapping("/devices/{sn}/drc/status")
    public ApiResponse<Map<String, Object>> drcStatus(@PathVariable String sn,
                                                      @RequestHeader(value = "Authorization", required = false) String authorization,
                                                      @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        ApiResponse<Map<String, Object>> denied = denyIfDeviceForbidden(scope, sn);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(control.status(sn, scope));
    }

    @PostMapping("/workspaces/{workspace_id}/drc/connect")
    public ApiResponse<Map<String, Object>> drcConnect(@PathVariable("workspace_id") String workspaceId,
                                                       @RequestBody(required = false) Map<String, Object> body,
                                                       @RequestHeader(value = "Authorization", required = false) String authorization,
                                                       @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        return ApiResponse.success(control.drcConnect(workspaceId, safeBody(body), scope));
    }

    @PostMapping("/workspaces/{workspace_id}/drc/enter")
    public ApiResponse<Map<String, Object>> drcEnter(@PathVariable("workspace_id") String workspaceId,
                                                     @RequestBody(required = false) Map<String, Object> body,
                                                     @RequestHeader(value = "Authorization", required = false) String authorization,
                                                     @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        Map<String, Object> request = safeBody(body);
        String dockSn = firstText(text(request, "dock_sn", "dockSn", "device_sn", "deviceSn", "sn"), "");
        return ApiResponse.success(control.command(dockSn, "drc_mode_enter", request, scope, false));
    }

    @PostMapping("/workspaces/{workspace_id}/drc/exit")
    public ApiResponse<Map<String, Object>> drcExit(@PathVariable("workspace_id") String workspaceId,
                                                    @RequestBody(required = false) Map<String, Object> body,
                                                    @RequestHeader(value = "Authorization", required = false) String authorization,
                                                    @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        Map<String, Object> request = safeBody(body);
        String dockSn = firstText(text(request, "dock_sn", "dockSn", "device_sn", "deviceSn", "sn"), "");
        return ApiResponse.success(control.command(dockSn, "drc_mode_exit", request, scope, false));
    }

    @GetMapping("/pilot/{device_sn}/cloud/auth")
    public ApiResponse<Map<String, Object>> cloudAuth(@PathVariable("device_sn") String deviceSn,
                                                      @RequestHeader(value = "Authorization", required = false) String authorization,
                                                      @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        ApiResponse<Map<String, Object>> denied = denyIfDeviceForbidden(scope, deviceSn);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(control.command(deviceSn, "cloud_control_auth", Map.of("device_sn", deviceSn), scope, false));
    }

    @GetMapping("/pilot/{device_sn}/cloud/release")
    public ApiResponse<Map<String, Object>> cloudRelease(@PathVariable("device_sn") String deviceSn,
                                                         @RequestHeader(value = "Authorization", required = false) String authorization,
                                                         @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        ApiResponse<Map<String, Object>> denied = denyIfDeviceForbidden(scope, deviceSn);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(control.command(deviceSn, "cloud_control_release", Map.of("device_sn", deviceSn), scope, false));
    }

    @PostMapping("/devices/{sn}/preflight/{service_identifier}")
    public ApiResponse<Map<String, Object>> preflight(@PathVariable String sn,
                                                      @PathVariable("service_identifier") String serviceIdentifier,
                                                      @RequestBody(required = false) Map<String, Object> body,
                                                      @RequestHeader(value = "Authorization", required = false) String authorization,
                                                      @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        ApiResponse<Map<String, Object>> denied = denyIfDeviceForbidden(scope, sn);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(control.command(sn, serviceIdentifier, safeBody(body), scope, true));
    }

    @PostMapping("/devices/{sn}/jobs/{service_identifier}/preview")
    public ApiResponse<Map<String, Object>> previewJob(@PathVariable String sn,
                                                       @PathVariable("service_identifier") String serviceIdentifier,
                                                       @RequestBody(required = false) Map<String, Object> body,
                                                       @RequestHeader(value = "Authorization", required = false) String authorization,
                                                       @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return preflight(sn, serviceIdentifier, body, authorization, xAuthToken);
    }

    @PostMapping("/devices/{sn}/jobs/{service_identifier}")
    public ApiResponse<Map<String, Object>> createJob(@PathVariable String sn,
                                                      @PathVariable("service_identifier") String serviceIdentifier,
                                                      @RequestBody(required = false) Map<String, Object> body,
                                                      @RequestHeader(value = "Authorization", required = false) String authorization,
                                                      @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        ApiResponse<Map<String, Object>> denied = denyIfDeviceForbidden(scope, sn);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(control.command(sn, serviceIdentifier, safeBody(body), scope, false));
    }

    @DeleteMapping("/devices/{sn}/jobs/fly-to-point")
    public ApiResponse<Map<String, Object>> stopFlyToPoint(@PathVariable String sn,
                                                           @RequestHeader(value = "Authorization", required = false) String authorization,
                                                           @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return createJob(sn, "fly_to_point_stop", Collections.emptyMap(), authorization, xAuthToken);
    }

    @PostMapping("/devices/{sn}/authority/flight")
    public ApiResponse<Map<String, Object>> flightAuthority(@PathVariable String sn,
                                                           @RequestHeader(value = "Authorization", required = false) String authorization,
                                                           @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return createJob(sn, "flight_authority_grab", Map.of("authority", "flight"), authorization, xAuthToken);
    }

    @PostMapping("/devices/{sn}/authority/payload")
    public ApiResponse<Map<String, Object>> payloadAuthority(@PathVariable String sn,
                                                            @RequestBody(required = false) Map<String, Object> body,
                                                            @RequestHeader(value = "Authorization", required = false) String authorization,
                                                            @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return createJob(sn, "payload_authority_grab", safeBody(body), authorization, xAuthToken);
    }

    @PostMapping("/devices/{sn}/payload/commands")
    public ApiResponse<Map<String, Object>> payloadCommand(@PathVariable String sn,
                                                           @RequestBody(required = false) Map<String, Object> body,
                                                           @RequestHeader(value = "Authorization", required = false) String authorization,
                                                           @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return createJob(sn, "payload_control", safeBody(body), authorization, xAuthToken);
    }

    @GetMapping("/devices/publish/records")
    public ApiResponse<List<Map<String, Object>>> publishRecords() {
        return ApiResponse.success(control.recent());
    }

    @GetMapping("/devices/dry-run/records")
    public ApiResponse<List<Map<String, Object>>> dryRunRecords() {
        return ApiResponse.success(control.recent());
    }

    private ApiResponse<Map<String, Object>> denyIfDeviceForbidden(UserScope scope, String sn) {
        if (scopeService.canAccessDevice(scope, sn)) {
            return null;
        }
        return ApiResponse.fail(403, "device is outside current project scope");
    }

    private UserScope currentScope(String authorization, String xAuthToken) {
        String token = firstText(jwtService.stripBearer(authorization), jwtService.stripBearer(xAuthToken));
        return jwtService.parse(token)
                .map(payload -> scopeService.scopeForUsername(String.valueOf(payload.getOrDefault("username", ""))))
                .orElse(null);
    }

    private Map<String, Object> safeBody(Map<String, Object> body) {
        return body == null ? new LinkedHashMap<>() : new LinkedHashMap<>(body);
    }

    private String text(Map<String, Object> body, String... keys) {
        for (String key : keys) {
            Object value = body.get(key);
            if (value != null && !String.valueOf(value).isBlank()) {
                return String.valueOf(value);
            }
        }
        return "";
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return "";
    }
}
