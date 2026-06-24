package com.maxv.wrj.auth;

import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
public class ScopeService {
    private final WrjProperties properties;
    private final DatabaseService database;

    public ScopeService(WrjProperties properties, DatabaseService database) {
        this.properties = properties;
        this.database = database;
    }

    public UserScope scopeForUsername(String username) {
        String effective = firstText(username, properties.getDefaultUser().getUsername());
        Optional<Map<String, Object>> user = database.firstBy("manage_user", "username", effective);
        if (user.isEmpty()) {
            user = database.firstBy("sys_user", "username", effective);
        }
        return scopeForUser(user.orElseGet(this::defaultUser));
    }

    public UserScope scopeForUser(Map<String, Object> user) {
        String workspaceId = firstText(
                database.pickString(user, "workspace_id", "workspaceId"),
                properties.getDefaultUser().getWorkspaceId());
        String orgId = firstText(
                database.pickString(user, "org_id", "orgId", "group_id", "groupId", "default_group_id", "defaultGroupId"),
                properties.getDefaultUser().getOrgId());
        String username = firstText(database.pickString(user, "username"), properties.getDefaultUser().getUsername());
        String userId = firstText(database.pickString(user, "user_id", "userId", "id"), properties.getDefaultUser().getUserId());
        int userType = database.pickInt(user, properties.getDefaultUser().getUserType(),
                "user_type", "userType", "permission_level", "permissionLevel", "scope_level", "scopeLevel");
        int level = normalizeLevel(userType);

        List<Map<String, Object>> projects = projectsForUser(username, userId, orgId, workspaceId, level);
        Set<String> projectIds = new LinkedHashSet<>();
        Set<String> sectionIds = new LinkedHashSet<>();
        for (Map<String, Object> project : projects) {
            projectIds.add(String.valueOf(project.get("id")));
            Object sections = project.get("children");
            if (sections instanceof Iterable<?> iterable) {
                for (Object item : iterable) {
                    if (item instanceof Map<?, ?> map && map.get("id") != null) {
                        sectionIds.add(String.valueOf(map.get("id")));
                    }
                }
            }
        }

        return new UserScope(userId, username, userType, workspaceId, orgId, level, projectIds, sectionIds, projects);
    }

    public List<Map<String, Object>> organizationTree(UserScope scope) {
        if (scope.level() > 1) {
            Map<String, Object> group = new LinkedHashMap<>();
            group.put("id", scope.orgId());
            group.put("name", groupName(scope.orgId()));
            group.put("type", "group");
            group.put("children", scope.projects());
            return List.of(group);
        }

        List<Map<String, Object>> groups = new ArrayList<>();
        if (database.tableExists("biz_group")) {
            List<Map<String, Object>> groupRows = database.list("biz_group", Map.of(), 200);
            for (Map<String, Object> group : groupRows) {
                Map<String, Object> item = new LinkedHashMap<>();
                String groupId = database.pickString(group, "group_id", "id");
                item.put("id", groupId);
                item.put("name", database.pickString(group, "group_name", "name"));
                item.put("type", "group");
                item.put("children", projectsFor(groupId, scope.workspaceId()));
                groups.add(item);
            }
        }
        if (groups.isEmpty()) {
            Map<String, Object> fallback = new LinkedHashMap<>();
            fallback.put("id", scope.orgId());
            fallback.put("name", scope.orgId());
            fallback.put("type", "group");
            fallback.put("children", scope.projects());
            groups.add(fallback);
        }
        return groups;
    }

    public List<Map<String, Object>> people(UserScope scope) {
        List<Map<String, Object>> rows = database.list("manage_user", Map.of(), 500);
        if (rows.isEmpty()) {
            rows = database.list("sys_user", Map.of(), 500);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            UserScope rowScope = scopeForUser(row);
            if (!canSeeUser(scope, rowScope)) {
                continue;
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", firstText(database.pickString(row, "user_id", "id"), database.pickString(row, "username")));
            item.put("username", database.pickString(row, "username"));
            item.put("name", firstText(database.pickString(row, "nick_name", "nickname", "real_name", "name"), database.pickString(row, "username")));
            item.put("phone", database.pickString(row, "phone", "mobile"));
            item.put("role", levelName(rowScope.level()));
            item.put("workspaceId", rowScope.workspaceId());
            item.put("orgId", rowScope.orgId());
            item.put("status", database.pickInt(row, 1, "status", "enabled") == 0 ? "disabled" : "active");
            out.add(item);
        }
        if (out.isEmpty() && properties.getDefaultUser().isEnabled()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", properties.getDefaultUser().getUserId());
            item.put("username", properties.getDefaultUser().getUsername());
            item.put("name", "系统管理员");
            item.put("role", levelName(properties.getDefaultUser().getUserType()));
            item.put("workspaceId", properties.getDefaultUser().getWorkspaceId());
            item.put("orgId", properties.getDefaultUser().getOrgId());
            item.put("status", "active");
            out.add(item);
        }
        return out;
    }

    public boolean canAccessWorkspace(UserScope scope, String workspaceId) {
        if (scope == null || workspaceId == null || workspaceId.isBlank()) {
            return false;
        }
        if (scope.level() <= 1) {
            return true;
        }
        return workspaceIds(scope).contains(workspaceId);
    }

    public Set<String> workspaceIds(UserScope scope) {
        Set<String> out = new LinkedHashSet<>();
        if (scope == null) {
            return out;
        }
        for (Map<String, Object> project : scope.projects()) {
            String workspaceId = database.pickString(project, "workspaceId", "workspace_id");
            if (!workspaceId.isBlank()) {
                out.add(workspaceId);
            }
        }
        return out;
    }

    public boolean canAccessDevice(UserScope scope, String deviceSn) {
        if (scope == null || deviceSn == null || deviceSn.isBlank()) {
            return false;
        }
        if (scope.level() <= 1) {
            return true;
        }
        Optional<Map<String, Object>> device = database.firstBy("manage_device", "device_sn", deviceSn);
        return device
                .map(row -> canAccessWorkspace(scope, database.pickString(row, "workspace_id", "workspaceId")))
                .orElse(false);
    }

    private List<Map<String, Object>> projectsForUser(String username, String userId, String orgId, String workspaceId, int level) {
        if (level <= 1) {
            return projectsFor(orgId, workspaceId);
        }

        Set<String> projectIds = new LinkedHashSet<>();
        Set<String> sectionIds = new LinkedHashSet<>();
        loadSysScopes(username, projectIds, sectionIds);
        loadBizScopes(userId, projectIds, sectionIds);
        loadDefaultScopes(username, projectIds, sectionIds);
        if (projectIds.isEmpty() && sectionIds.isEmpty()) {
            projectIds.addAll(projectIdsForWorkspace(workspaceId));
        }

        Set<String> sectionFilter = level >= 3 ? sectionIds : null;
        return projectsFor(orgId, workspaceId, projectIds, sectionFilter);
    }

    private void loadSysScopes(String username, Set<String> projectIds, Set<String> sectionIds) {
        if (username == null || username.isBlank()
                || !database.tableExists("sys_user")
                || !database.tableExists("sys_user_scope")) {
            return;
        }
        List<Map<String, Object>> rows = database.query("""
                select s.*
                from sys_user u
                join sys_user_scope s on s.user_id = u.id
                where u.username = :username
                  and s.status = 'active'
                  and coalesce(s.can_view, 1) = 1
                """, Map.of("username", username));
        rows.forEach(row -> addScopeIds(row, projectIds, sectionIds));
    }

    private void loadBizScopes(String userId, Set<String> projectIds, Set<String> sectionIds) {
        if (userId == null || userId.isBlank() || !database.tableExists("biz_user_scope")) {
            return;
        }
        List<Map<String, Object>> rows = database.list("biz_user_scope", Map.of("user_id", userId, "status", 1), 100);
        rows.forEach(row -> addScopeIds(row, projectIds, sectionIds));
    }

    private void loadDefaultScopes(String username, Set<String> projectIds, Set<String> sectionIds) {
        if (username == null || username.isBlank() || !database.tableExists("sys_user")) {
            return;
        }
        database.firstBy("sys_user", "username", username).ifPresent(row -> {
            String projectId = database.pickString(row, "default_project_id", "defaultProjectId");
            String sectionId = database.pickString(row, "default_section_id", "defaultSectionId");
            if (!projectId.isBlank()) {
                projectIds.add(projectId);
            }
            if (!sectionId.isBlank()) {
                sectionIds.add(sectionId);
                String sectionProjectId = projectIdForSection(sectionId);
                if (!sectionProjectId.isBlank()) {
                    projectIds.add(sectionProjectId);
                }
            }
        });
    }

    private void addScopeIds(Map<String, Object> row, Set<String> projectIds, Set<String> sectionIds) {
        String projectId = database.pickString(row, "project_id", "projectId");
        String sectionId = database.pickString(row, "section_id", "sectionId");
        if (!projectId.isBlank()) {
            projectIds.add(projectId);
        }
        if (!sectionId.isBlank()) {
            sectionIds.add(sectionId);
            String sectionProjectId = projectIdForSection(sectionId);
            if (!sectionProjectId.isBlank()) {
                projectIds.add(sectionProjectId);
            }
        }
    }

    private Set<String> projectIdsForWorkspace(String workspaceId) {
        Set<String> out = new LinkedHashSet<>();
        if (workspaceId == null || workspaceId.isBlank() || !database.tableExists("biz_project")) {
            return out;
        }
        for (Map<String, Object> row : database.list("biz_project", Map.of("workspace_id", workspaceId), 20)) {
            String projectId = database.pickString(row, "project_id", "id");
            if (!projectId.isBlank()) {
                out.add(projectId);
            }
        }
        return out;
    }

    private String projectIdForSection(String sectionId) {
        if (sectionId == null || sectionId.isBlank() || !database.tableExists("biz_section")) {
            return "";
        }
        return database.firstBy("biz_section", "section_id", sectionId)
                .map(row -> database.pickString(row, "project_id", "projectId"))
                .orElse("");
    }

    private List<Map<String, Object>> projectsFor(String groupId, String workspaceId) {
        return projectsFor(groupId, workspaceId, null, null);
    }

    private List<Map<String, Object>> projectsFor(String groupId,
                                                  String workspaceId,
                                                  Set<String> allowedProjectIds,
                                                  Set<String> allowedSectionIds) {
        if (allowedProjectIds != null && allowedProjectIds.isEmpty()
                && (allowedSectionIds == null || allowedSectionIds.isEmpty())) {
            return List.of();
        }
        List<Map<String, Object>> rows = database.tableExists("biz_project")
                ? database.list("biz_project", Map.of(), 200)
                : List.of();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String rowGroupId = database.pickString(row, "group_id", "groupId");
            if (!rowGroupId.isBlank() && !rowGroupId.equals(groupId)) {
                continue;
            }
            String projectId = database.pickString(row, "project_id", "id");
            if (allowedProjectIds != null && !allowedProjectIds.contains(projectId)) {
                continue;
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", projectId);
            item.put("name", database.pickString(row, "project_name", "name"));
            item.put("type", "project");
            item.put("workspaceId", firstText(database.pickString(row, "workspace_id", "workspaceId"), workspaceId));
            List<Map<String, Object>> sections = sectionsFor(projectId, allowedSectionIds);
            if (allowedProjectIds == null && allowedSectionIds != null && sections.isEmpty()) {
                continue;
            }
            item.put("children", sections);
            out.add(item);
        }
        if (out.isEmpty() && allowedProjectIds == null && allowedSectionIds == null) {
            for (Map<String, Object> workspace : database.list("manage_workspace", Map.of(), 100)) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("id", database.pickString(workspace, "workspace_id", "workspaceId"));
                item.put("name", database.pickString(workspace, "workspace_name", "workspaceName", "name"));
                item.put("type", "project");
                item.put("workspaceId", database.pickString(workspace, "workspace_id", "workspaceId"));
                item.put("children", List.of());
                out.add(item);
            }
        }
        return out;
    }

    private List<Map<String, Object>> sectionsFor(String projectId) {
        return sectionsFor(projectId, null);
    }

    private List<Map<String, Object>> sectionsFor(String projectId, Set<String> allowedSectionIds) {
        if (!database.tableExists("biz_section")) {
            return List.of();
        }
        List<Map<String, Object>> rows = database.list("biz_section", Map.of("project_id", projectId), 200);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String sectionId = database.pickString(row, "section_id", "id");
            if (allowedSectionIds != null && !allowedSectionIds.contains(sectionId)) {
                continue;
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", sectionId);
            item.put("name", database.pickString(row, "section_name", "name"));
            item.put("type", "section");
            item.put("projectId", projectId);
            out.add(item);
        }
        return out;
    }

    private Map<String, Object> defaultUser() {
        Map<String, Object> user = new LinkedHashMap<>();
        user.put("user_id", properties.getDefaultUser().getUserId());
        user.put("username", properties.getDefaultUser().getUsername());
        user.put("user_type", properties.getDefaultUser().getUserType());
        user.put("workspace_id", properties.getDefaultUser().getWorkspaceId());
        user.put("org_id", properties.getDefaultUser().getOrgId());
        return user;
    }

    private String groupName(String groupId) {
        if (groupId == null || groupId.isBlank() || !database.tableExists("biz_group")) {
            return firstText(groupId, properties.getDefaultUser().getOrgId());
        }
        return database.firstBy("biz_group", "group_id", groupId)
                .map(row -> firstText(database.pickString(row, "group_name", "name"), groupId))
                .orElse(groupId);
    }

    private boolean canSeeUser(UserScope viewer, UserScope target) {
        if (viewer.level() <= 1) {
            return true;
        }
        if (viewer.username().equals(target.username())) {
            return true;
        }
        if (target.level() <= 1) {
            return false;
        }
        return intersects(viewer.projectIds(), target.projectIds())
                || intersects(viewer.sectionIds(), target.sectionIds());
    }

    private boolean intersects(Set<String> left, Set<String> right) {
        for (String value : left) {
            if (right.contains(value)) {
                return true;
            }
        }
        return false;
    }

    private int normalizeLevel(int value) {
        if (value <= 1) {
            return 1;
        }
        if (value == 2) {
            return 2;
        }
        return 3;
    }

    private String levelName(int level) {
        int normalized = normalizeLevel(level);
        if (normalized <= 1) {
            return "集团级管理员";
        }
        if (normalized == 2) {
            return "项目级管理员";
        }
        return "标段级管理员";
    }

    private String firstText(String... values) {
        for (String value : values) {
            if (value != null && !value.trim().isEmpty()) {
                return value.trim();
            }
        }
        return "";
    }
}
