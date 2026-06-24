package com.maxv.wrj.business;

import com.maxv.wrj.auth.JwtService;
import com.maxv.wrj.auth.ScopeService;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.common.ApiResponse;
import com.maxv.wrj.db.DatabaseService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/business")
public class BusinessController {
    private final JwtService jwtService;
    private final ScopeService scopeService;
    private final DatabaseService database;

    public BusinessController(JwtService jwtService, ScopeService scopeService, DatabaseService database) {
        this.jwtService = jwtService;
        this.scopeService = scopeService;
        this.database = database;
    }

    @GetMapping("/projects")
    public ApiResponse<List<Map<String, Object>>> projects(@RequestHeader(value = "Authorization", required = false) String authorization,
                                                           @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        return ApiResponse.success(projectsFor(scope));
    }

    @GetMapping("/projects/{projectId}")
    public ApiResponse<Map<String, Object>> project(@PathVariable String projectId,
                                                    @RequestHeader(value = "Authorization", required = false) String authorization,
                                                    @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        if (!canAccessProject(scope, projectId)) {
            return ApiResponse.fail(403, "project is outside current scope");
        }
        return projectsFor(scope).stream()
                .filter(item -> projectId.equals(String.valueOf(item.get("projectId"))))
                .findFirst()
                .map(ApiResponse::success)
                .orElseGet(() -> ApiResponse.fail(404, "project not found"));
    }

    @GetMapping("/dashboard/summary")
    public ApiResponse<Map<String, Object>> dashboardSummary(@RequestHeader(value = "Authorization", required = false) String authorization,
                                                             @RequestHeader(value = "x-auth-token", required = false) String xAuthToken) {
        UserScope scope = currentScope(authorization, xAuthToken);
        if (scope == null) {
            return ApiResponse.fail(401, "unauthorized");
        }
        List<Map<String, Object>> projects = projectsFor(scope);
        int aiResultCount = projects.stream().mapToInt(item -> intValue(item.get("issueCount"))).sum();
        int openIssueCount = projects.stream().mapToInt(item -> intValue(item.get("highRiskCount"))).sum();
        int pendingReportCount = Math.max(0, (int) projects.stream().filter(item -> intValue(item.get("highRiskCount")) > 0).count());
        int avgClosedRate = projects.isEmpty()
                ? 0
                : (int) Math.round(projects.stream().mapToInt(item -> intValue(item.get("closedRate"))).average().orElse(0));
        List<Map<String, Object>> riskProjects = projects.stream()
                .filter(item -> !"LOW".equals(item.get("riskLevel")))
                .sorted(Comparator.comparingInt((Map<String, Object> item) -> intValue(item.get("highRiskCount"))).reversed())
                .toList();

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("projectCount", projects.size());
        data.put("aiResultCount", aiResultCount);
        data.put("openIssueCount", openIssueCount);
        data.put("pendingReportCount", pendingReportCount);
        data.put("avgClosedRate", avgClosedRate);
        data.put("riskProjects", riskProjects);
        data.put("largeModelSummary", projects.isEmpty()
                ? "当前账号没有可查看项目。"
                : "当前账号仅汇总授权项目范围内的巡检、风险和机场运行态势。");
        return ApiResponse.success(data);
    }

    private List<Map<String, Object>> projectsFor(UserScope scope) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> project : scope.projects()) {
            String projectId = String.valueOf(project.getOrDefault("id", ""));
            if (projectId.isBlank()) {
                continue;
            }
            Optional<Map<String, Object>> row = database.firstBy("biz_project", "project_id", projectId);
            out.add(toBusinessProject(project, row.orElse(Map.of())));
        }
        return out;
    }

    private Map<String, Object> toBusinessProject(Map<String, Object> project, Map<String, Object> row) {
        String projectId = String.valueOf(project.getOrDefault("id", ""));
        String workspaceId = firstText(database.pickString(project, "workspaceId", "workspace_id"), database.pickString(row, "workspace_id", "workspaceId"));
        int droneCount = workspaceId.isBlank() ? 0 : database.list("manage_device", Map.of("workspace_id", workspaceId), 500).size();
        Metrics metrics = metrics(projectId, droneCount);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("projectId", projectId);
        data.put("province", firstText(database.pickString(row, "province"), "湖北"));
        data.put("city", firstText(database.pickString(row, "city"), "黄冈"));
        data.put("name", firstText(String.valueOf(project.getOrDefault("name", "")), database.pickString(row, "project_name", "name"), projectId));
        data.put("section", firstSectionName(project));
        data.put("mileage", firstText(database.pickString(row, "mileage"), "K0+000 - K18+500"));
        data.put("progress", metrics.progress());
        data.put("riskLevel", metrics.riskLevel());
        data.put("droneCount", Math.max(droneCount, metrics.droneCount()));
        data.put("issueCount", metrics.issueCount());
        data.put("highRiskCount", metrics.highRiskCount());
        data.put("closedRate", metrics.closedRate());
        return data;
    }

    private Metrics metrics(String projectId, int droneCount) {
        if ("mayangbei".equals(projectId)) {
            return new Metrics(78, "HIGH", Math.max(1, droneCount), 14, 4, 67);
        }
        return new Metrics(70, droneCount > 0 ? "MEDIUM" : "LOW", Math.max(1, droneCount), 0, 0, 80);
    }

    private String firstSectionName(Map<String, Object> project) {
        Object children = project.get("children");
        if (children instanceof Iterable<?> iterable) {
            for (Object item : iterable) {
                if (item instanceof Map<?, ?> map) {
                    Object name = map.get("name");
                    if (name != null && !String.valueOf(name).isBlank()) {
                        return String.valueOf(name);
                    }
                }
            }
        }
        return "项目范围";
    }

    private boolean canAccessProject(UserScope scope, String projectId) {
        return scope.level() <= 1 || scope.projectIds().contains(projectId);
    }

    private UserScope currentScope(String authorization, String xAuthToken) {
        String token = firstText(jwtService.stripBearer(authorization), jwtService.stripBearer(xAuthToken));
        return jwtService.parse(token)
                .map(payload -> scopeService.scopeForUsername(String.valueOf(payload.getOrDefault("username", ""))))
                .orElse(null);
    }

    private int intValue(Object value) {
        if (value instanceof Number number) {
            return number.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (Exception ignored) {
            return 0;
        }
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.trim().isEmpty()) {
                return value.trim();
            }
        }
        return "";
    }

    private record Metrics(int progress, String riskLevel, int droneCount, int issueCount, int highRiskCount, int closedRate) {
    }
}
