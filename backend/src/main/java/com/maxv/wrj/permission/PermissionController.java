package com.maxv.wrj.permission;

import com.maxv.wrj.auth.JwtService;
import com.maxv.wrj.auth.ScopeService;
import com.maxv.wrj.auth.UserScope;
import com.maxv.wrj.common.ApiResponse;
import com.maxv.wrj.db.DatabaseService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/permission")
public class PermissionController {
    private final JwtService jwtService;
    private final ScopeService scopeService;
    private final DatabaseService database;

    public PermissionController(JwtService jwtService, ScopeService scopeService, DatabaseService database) {
        this.jwtService = jwtService;
        this.scopeService = scopeService;
        this.database = database;
    }

    @GetMapping("/org")
    public ApiResponse<List<Map<String, Object>>> org(@RequestHeader(value = "Authorization", required = false) String authorization) {
        UserScope scope = currentScope(authorization);
        return ApiResponse.success(scopeService.organizationTree(scope));
    }

    @PostMapping("/org")
    public ApiResponse<Void> saveOrg(@RequestBody(required = false) Object body) {
        return ApiResponse.success();
    }

    @GetMapping("/people")
    public ApiResponse<List<Map<String, Object>>> people(@RequestHeader(value = "Authorization", required = false) String authorization) {
        UserScope scope = currentScope(authorization);
        return ApiResponse.success(scopeService.people(scope));
    }

    @PostMapping("/people")
    public ApiResponse<Void> savePerson(@RequestBody(required = false) Object body) {
        return ApiResponse.success();
    }

    @DeleteMapping("/people/{id}")
    public ApiResponse<Void> deletePerson(@PathVariable String id) {
        return ApiResponse.success();
    }

    @GetMapping("/matrix")
    public ApiResponse<Map<String, List<Map<String, Object>>>> matrix() {
        Map<String, List<Map<String, Object>>> data = matrixFromDatabase();
        if (data.isEmpty()) {
            data.put("集团级管理员", cells(true, true, true, true));
            data.put("项目级管理员", cells(true, true, false, true));
            data.put("标段级管理员", cells(true, true, false, false));
        }
        return ApiResponse.success(data);
    }

    @PostMapping("/matrix")
    public ApiResponse<Void> saveMatrix(@RequestBody(required = false) Object body) {
        return ApiResponse.success();
    }

    private UserScope currentScope(String authorization) {
        String username = jwtService.parse(jwtService.stripBearer(authorization))
                .map(payload -> String.valueOf(payload.getOrDefault("username", "")))
                .orElse("");
        return scopeService.scopeForUsername(username);
    }

    private Map<String, List<Map<String, Object>>> matrixFromDatabase() {
        Map<String, List<Map<String, Object>>> data = new LinkedHashMap<>();
        if (!database.tableExists("sys_permission_matrix")) {
            return data;
        }
        for (Map<String, Object> row : database.list("sys_permission_matrix", Map.of(), 500)) {
            String roleName = roleName(database.pickString(row, "role_code", "roleCode"));
            Map<String, Object> cell = new LinkedHashMap<>();
            cell.put("module", database.pickString(row, "module_code", "moduleCode", "module"));
            cell.put("view", truthy(database.pickString(row, "can_view", "view")));
            cell.put("edit", truthy(database.pickString(row, "can_edit", "edit")));
            cell.put("delete", truthy(database.pickString(row, "can_delete", "delete")));
            cell.put("export", truthy(database.pickString(row, "can_export", "export")));
            cell.put("approve", truthy(database.pickString(row, "can_approve", "approve")));
            cell.put("push", truthy(database.pickString(row, "can_push", "push")));
            data.computeIfAbsent(roleName, ignored -> new ArrayList<>()).add(cell);
        }
        return data;
    }

    private List<Map<String, Object>> cells(boolean view, boolean edit, boolean delete, boolean export) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (String module : List.of("project", "section", "device", "media", "flight", "report")) {
            Map<String, Object> cell = new LinkedHashMap<>();
            cell.put("module", module);
            cell.put("view", view);
            cell.put("edit", edit);
            cell.put("delete", delete);
            cell.put("export", export);
            cell.put("approve", edit);
            cell.put("push", edit);
            out.add(cell);
        }
        return out;
    }

    private String roleName(String roleCode) {
        if ("group_admin".equals(roleCode)) {
            return "集团级管理员";
        }
        if ("project_admin".equals(roleCode)) {
            return "项目级管理员";
        }
        if ("section_admin".equals(roleCode)) {
            return "标段级管理员";
        }
        return roleCode == null || roleCode.isBlank() ? "未命名角色" : roleCode;
    }

    private boolean truthy(String value) {
        return "1".equals(value) || "true".equalsIgnoreCase(value) || "yes".equalsIgnoreCase(value);
    }
}
