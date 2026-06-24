package com.maxv.wrj.wayline;

import com.maxv.wrj.auth.JwtService;
import com.maxv.wrj.auth.ScopeService;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.common.ApiResponse;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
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

import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/wayline/api/v1")
public class WaylineController {
    private final JwtService jwtService;
    private final ScopeService scopeService;
    private final WaylineFileService waylineFiles;
    private final WaylineTaskService tasks;

    public WaylineController(JwtService jwtService,
                             ScopeService scopeService,
                             WaylineFileService waylineFiles,
                             WaylineTaskService tasks) {
        this.jwtService = jwtService;
        this.scopeService = scopeService;
        this.waylineFiles = waylineFiles;
        this.tasks = tasks;
    }

    @GetMapping("/workspaces/{workspace_id}/drafts")
    public ApiResponse<List<Map<String, Object>>> drafts(@PathVariable("workspace_id") String workspaceId,
                                                         @RequestParam(value = "limit", defaultValue = "100") int limit,
                                                         @RequestHeader(value = "Authorization", required = false) String authorization,
                                                         @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<List<Map<String, Object>>> denied = denyList(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(waylineFiles.drafts(workspaceId, scope, limit));
    }

    @PostMapping("/workspaces/{workspace_id}/drafts")
    public ApiResponse<Map<String, Object>> createDraft(@PathVariable("workspace_id") String workspaceId,
                                                        @RequestBody(required = false) Map<String, Object> body,
                                                        @RequestHeader(value = "Authorization", required = false) String authorization,
                                                        @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(waylineFiles.createDraft(workspaceId, safeBody(body), scope));
    }

    @GetMapping("/workspaces/{workspace_id}/drafts/{wayline_id}")
    public ApiResponse<Map<String, Object>> draft(@PathVariable("workspace_id") String workspaceId,
                                                  @PathVariable("wayline_id") String waylineId,
                                                  @RequestHeader(value = "Authorization", required = false) String authorization,
                                                  @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        return wayline(workspaceId, waylineId, authorization, xAuthToken);
    }

    @PutMapping("/workspaces/{workspace_id}/drafts/{wayline_id}")
    public ApiResponse<Map<String, Object>> updateDraft(@PathVariable("workspace_id") String workspaceId,
                                                        @PathVariable("wayline_id") String waylineId,
                                                        @RequestBody(required = false) Map<String, Object> body,
                                                        @RequestHeader(value = "Authorization", required = false) String authorization,
                                                        @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(waylineFiles.updateDraft(workspaceId, waylineId, safeBody(body), scope));
    }

    @DeleteMapping("/workspaces/{workspace_id}/drafts/{wayline_id}")
    public ApiResponse<Map<String, Object>> deleteDraft(@PathVariable("workspace_id") String workspaceId,
                                                        @PathVariable("wayline_id") String waylineId,
                                                        @RequestHeader(value = "Authorization", required = false) String authorization,
                                                        @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        waylineFiles.deleteDraft(workspaceId, waylineId, scope);
        return ApiResponse.success(Map.of("deleted", true, "wayline_id", waylineId));
    }

    @PostMapping("/workspaces/{workspace_id}/drafts/{wayline_id}/build-kmz")
    public ApiResponse<Map<String, Object>> buildKmz(@PathVariable("workspace_id") String workspaceId,
                                                     @PathVariable("wayline_id") String waylineId,
                                                     @RequestBody(required = false) Map<String, Object> body,
                                                     @RequestHeader(value = "Authorization", required = false) String authorization,
                                                     @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(waylineFiles.buildKmz(workspaceId, waylineId, safeBody(body), scope));
    }

    @GetMapping("/workspaces/{workspace_id}/waylines")
    public ApiResponse<List<Map<String, Object>>> waylines(@PathVariable("workspace_id") String workspaceId,
                                                           @RequestParam(value = "limit", defaultValue = "100") int limit,
                                                           @RequestHeader(value = "Authorization", required = false) String authorization,
                                                           @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<List<Map<String, Object>>> denied = denyList(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(waylineFiles.waylines(workspaceId, scope, limit));
    }

    @GetMapping("/workspaces/{workspace_id}/waylines/{wayline_id}")
    public ApiResponse<Map<String, Object>> wayline(@PathVariable("workspace_id") String workspaceId,
                                                    @PathVariable("wayline_id") String waylineId,
                                                    @RequestHeader(value = "Authorization", required = false) String authorization,
                                                    @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return waylineFiles.detail(workspaceId, waylineId, scope)
                .map(ApiResponse::success)
                .orElseGet(() -> ApiResponse.fail(404, "wayline not found"));
    }

    @GetMapping("/workspaces/{workspace_id}/waylines/{wayline_id}/download")
    public ResponseEntity<Resource> download(@PathVariable("workspace_id") String workspaceId,
                                             @PathVariable("wayline_id") String waylineId) {
        Path path = waylineFiles.downloadPath(workspaceId, waylineId)
                .orElseThrow(() -> new IllegalArgumentException("wayline KMZ file not found"));
        Resource resource = new FileSystemResource(path);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + waylineId + ".kmz\"")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(resource);
    }

    @GetMapping("/workspaces/{workspace_id}/mission-context")
    public ApiResponse<Map<String, Object>> missionContext(@PathVariable("workspace_id") String workspaceId,
                                                           @RequestHeader(value = "Authorization", required = false) String authorization,
                                                           @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(tasks.missionContext(workspaceId, scope));
    }

    @PostMapping("/workspaces/{workspace_id}/flight-tasks/preview")
    public ApiResponse<Map<String, Object>> previewTask(@PathVariable("workspace_id") String workspaceId,
                                                        @RequestBody(required = false) Map<String, Object> body,
                                                        @RequestHeader(value = "Authorization", required = false) String authorization,
                                                        @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(tasks.preview(workspaceId, safeBody(body), scope));
    }

    @PostMapping("/workspaces/{workspace_id}/flight-tasks")
    public ApiResponse<Map<String, Object>> createTask(@PathVariable("workspace_id") String workspaceId,
                                                       @RequestBody(required = false) Map<String, Object> body,
                                                       @RequestHeader(value = "Authorization", required = false) String authorization,
                                                       @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(tasks.issue(workspaceId, safeBody(body), scope, false));
    }

    @PostMapping("/workspaces/{workspace_id}/flight-tasks/{job_id}/execute")
    public ApiResponse<Map<String, Object>> executeTask(@PathVariable("workspace_id") String workspaceId,
                                                        @PathVariable("job_id") String jobId,
                                                        @RequestBody(required = false) Map<String, Object> body,
                                                        @RequestHeader(value = "Authorization", required = false) String authorization,
                                                        @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(tasks.execute(workspaceId, jobId, safeBody(body), scope));
    }

    @GetMapping("/workspaces/{workspace_id}/flight-tasks")
    public ApiResponse<Map<String, Object>> listTasks(@PathVariable("workspace_id") String workspaceId,
                                                      @RequestParam(value = "page", defaultValue = "1") long page,
                                                      @RequestParam(value = "page_size", defaultValue = "20") long pageSize,
                                                      @RequestHeader(value = "Authorization", required = false) String authorization,
                                                      @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(tasks.jobs(workspaceId, scope, page, pageSize));
    }

    @GetMapping("/workspaces/{workspace_id}/flight-tasks/{job_id}")
    public ApiResponse<Map<String, Object>> task(@PathVariable("workspace_id") String workspaceId,
                                                 @PathVariable("job_id") String jobId,
                                                 @RequestHeader(value = "Authorization", required = false) String authorization,
                                                 @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<Map<String, Object>> denied = deny(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return tasks.job(jobId)
                .filter(row -> workspaceId.equals(String.valueOf(row.get("workspace_id"))))
                .map(ApiResponse::success)
                .orElseGet(() -> ApiResponse.fail(404, "flight task not found"));
    }

    @GetMapping("/workspaces/{workspace_id}/flight-tasks/{job_id}/logs")
    public ApiResponse<List<Map<String, Object>>> taskLogs(@PathVariable("workspace_id") String workspaceId,
                                                           @PathVariable("job_id") String jobId,
                                                           @RequestHeader(value = "Authorization", required = false) String authorization,
                                                           @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        ApiResponse<List<Map<String, Object>>> denied = denyList(scope, workspaceId);
        if (denied != null) {
            return denied;
        }
        return ApiResponse.success(tasks.logs(jobId));
    }

    private ApiResponse<Map<String, Object>> deny(UserScope scope, String workspaceId) {
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (!scopeService.canAccessWorkspace(scope, workspaceId)) {
            return ApiResponse.fail(403, "workspace is outside current project scope");
        }
        return null;
    }

    private ApiResponse<List<Map<String, Object>>> denyList(UserScope scope, String workspaceId) {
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

    private Map<String, Object> safeBody(Map<String, Object> body) {
        return body == null ? new LinkedHashMap<>() : new LinkedHashMap<>(body);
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
