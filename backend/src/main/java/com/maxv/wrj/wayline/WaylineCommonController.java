package com.maxv.wrj.wayline;

import com.maxv.wrj.auth.JwtService;
import com.maxv.wrj.auth.ScopeService;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.common.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/sys/api/v1/common")
public class WaylineCommonController {
    private final JwtService jwtService;
    private final ScopeService scopeService;
    private final WaylineFileService waylineFiles;

    public WaylineCommonController(JwtService jwtService, ScopeService scopeService, WaylineFileService waylineFiles) {
        this.jwtService = jwtService;
        this.scopeService = scopeService;
        this.waylineFiles = waylineFiles;
    }

    @PostMapping("/createWayline")
    public ApiResponse<Map<String, Object>> createWayline(@RequestBody(required = false) Map<String, Object> body,
                                                          @RequestHeader(value = "Authorization", required = false) String authorization,
                                                          @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        Map<String, Object> request = safeBody(body);
        String workspaceId = firstText(text(request, "workspace_id", "workspaceId"), scope.workspaceId());
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        return ApiResponse.success(waylineFiles.createDraft(workspaceId, request, scope));
    }

    @PostMapping("/updateWayline")
    public ApiResponse<Map<String, Object>> updateWayline(@RequestBody(required = false) Map<String, Object> body,
                                                          @RequestHeader(value = "Authorization", required = false) String authorization,
                                                          @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        Map<String, Object> request = safeBody(body);
        String workspaceId = firstText(text(request, "workspace_id", "workspaceId"), scope.workspaceId());
        String waylineId = text(request, "wayline_id", "waylineId", "id");
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        return ApiResponse.success(waylineFiles.updateDraft(workspaceId, waylineId, request, scope));
    }

    @PostMapping("/buildKmz")
    public ApiResponse<Map<String, Object>> buildKmz(@RequestBody(required = false) Map<String, Object> body,
                                                     @RequestHeader(value = "Authorization", required = false) String authorization,
                                                     @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        Map<String, Object> request = safeBody(body);
        String workspaceId = firstText(text(request, "workspace_id", "workspaceId"), scope.workspaceId());
        String waylineId = text(request, "wayline_id", "waylineId", "id");
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        return ApiResponse.success(waylineFiles.buildKmz(workspaceId, waylineId, request, scope));
    }

    @GetMapping("/getKmzContent")
    public ApiResponse<Map<String, Object>> getKmzContent(@RequestParam(value = "workspace_id", required = false) String workspaceId,
                                                          @RequestParam(value = "wayline_id", required = false) String waylineId,
                                                          @RequestParam(value = "file_id", required = false) String fileId,
                                                          @RequestHeader(value = "Authorization", required = false) String authorization,
                                                          @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return fileInfo(workspaceId, waylineId, fileId, authorization, xAuthToken);
    }

    @GetMapping("/getFileKmz")
    public ApiResponse<Map<String, Object>> getFileKmz(@RequestParam(value = "workspace_id", required = false) String workspaceId,
                                                       @RequestParam(value = "wayline_id", required = false) String waylineId,
                                                       @RequestParam(value = "file_id", required = false) String fileId,
                                                       @RequestHeader(value = "Authorization", required = false) String authorization,
                                                       @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return fileInfo(workspaceId, waylineId, fileId, authorization, xAuthToken);
    }

    private ApiResponse<Map<String, Object>> fileInfo(String workspaceId,
                                                      String waylineId,
                                                      String fileId,
                                                      String authorization,
                                                      String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        String effectiveWorkspace = firstText(workspaceId, scope.workspaceId());
        if (!scopeService.canAccessWorkspace(scope, effectiveWorkspace)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        String id = firstText(waylineId, fileId);
        return waylineFiles.detail(effectiveWorkspace, id, scope)
                .map(ApiResponse::success)
                .orElseGet(() -> ApiResponse.fail(404, "wayline not found"));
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
                return value.trim();
            }
        }
        return "";
    }
}
