package com.maxv.wrj.auth;

import com.maxv.wrj.config.WrjProperties;
import com.maxv.wrj.db.DatabaseService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
public class AuthService {
    private final WrjProperties properties;
    private final DatabaseService database;
    private final ScopeService scopeService;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public AuthService(WrjProperties properties, DatabaseService database, ScopeService scopeService, JwtService jwtService) {
        this.properties = properties;
        this.database = database;
        this.scopeService = scopeService;
        this.jwtService = jwtService;
    }

    public Optional<Map<String, Object>> login(String username, String password) {
        Optional<Map<String, Object>> user = database.firstBy("manage_user", "username", username);
        if (user.isPresent() && passwordMatches(password, database.pickString(user.get(), "password", "password_hash", "passwordHash"))) {
            return Optional.of(tokenResponse(scopeService.scopeForUser(user.get())));
        }
        if (user.isEmpty()) {
            user = database.firstBy("sys_user", "username", username);
            if (user.isPresent() && passwordMatches(password, database.pickString(user.get(), "password_hash", "password", "passwordHash"))) {
                return Optional.of(tokenResponse(scopeService.scopeForUser(user.get())));
            }
        }
        if (user.isEmpty() && defaultLogin(username, password)) {
            return Optional.of(tokenResponse(scopeService.scopeForUsername(username)));
        }
        return Optional.empty();
    }

    public Map<String, Object> infoFromToken(String authorization, String xAuthToken) {
        String token = firstText(jwtService.stripBearer(authorization), jwtService.stripBearer(xAuthToken));
        String username = jwtService.parse(token)
                .map(payload -> String.valueOf(payload.getOrDefault("username", "")))
                .orElse(properties.getDefaultUser().getUsername());
        UserScope scope = scopeService.scopeForUsername(username);
        Map<String, Object> data = baseUserResponse(scope);
        data.put("projects", scope.projects());
        data.put("projectIds", new ArrayList<>(scope.projectIds()));
        data.put("sectionIds", new ArrayList<>(scope.sectionIds()));
        return data;
    }

    private Map<String, Object> tokenResponse(UserScope scope) {
        Map<String, Object> data = baseUserResponse(scope);
        String token = jwtService.issue(scope);
        data.put("token", token);
        data.put("access_token", token);
        return data;
    }

    private Map<String, Object> baseUserResponse(UserScope scope) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("userId", scope.userId());
        data.put("user_id", scope.userId());
        data.put("username", scope.username());
        data.put("workspaceId", scope.workspaceId());
        data.put("workspace_id", scope.workspaceId());
        data.put("orgId", scope.orgId());
        data.put("org_id", scope.orgId());
        data.put("permission", permission(scope));
        data.put("permissions", permissionCodes(scope));
        return data;
    }

    private Map<String, Object> permission(UserScope scope) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("level", scope.level());
        data.put("levelName", levelName(scope.level()));
        data.put("scopeLevel", scopeLevel(scope.level()));
        data.put("scope_level", scopeLevel(scope.level()));
        data.put("orgName", scope.orgId());
        data.put("dataScope", dataScopeName(scope.level()));
        data.put("accessibleSections", new ArrayList<>(scope.sectionIds()));
        data.put("accessibleProjects", new ArrayList<>(scope.projectIds()));
        return data;
    }

    private List<String> permissionCodes(UserScope scope) {
        if (database.tableExists("sys_user")
                && database.tableExists("sys_user_role")
                && database.tableExists("sys_role_permission")) {
            List<Map<String, Object>> rows = database.query("""
                    select distinct rp.permission_code
                    from sys_user u
                    join sys_user_role ur on ur.user_id = u.id
                    join sys_role_permission rp on rp.role_code = ur.role_code
                    where u.username = :username
                    order by rp.permission_code
                    """, Map.of("username", scope.username()));
            List<String> scoped = new ArrayList<>();
            for (Map<String, Object> row : rows) {
                String code = database.pickString(row, "permission_code", "permissionCode");
                if (!code.isBlank()) {
                    scoped.add(code);
                }
            }
            if (!scoped.isEmpty()) {
                return scoped;
            }
        }

        List<String> codes = new ArrayList<>();
        codes.add("user:list");
        codes.add("project:view");
        codes.add("device:view");
        codes.add("media:view");
        codes.add("flight:view");
        if (scope.level() <= 3) {
            codes.add("user:update");
        }
        if (scope.level() <= 2) {
            codes.add("user:add");
        }
        if (scope.level() <= 1) {
            codes.add("user:delete");
        }
        return codes;
    }

    private boolean passwordMatches(String rawPassword, String storedPassword) {
        if (rawPassword == null || storedPassword == null || storedPassword.isBlank()) {
            return false;
        }
        String normalized = storedPassword.trim();
        String lower = normalized.toLowerCase(Locale.ROOT);
        if (lower.startsWith("{bcrypt}")) {
            normalized = normalized.substring(normalized.indexOf('}') + 1);
        }
        if (normalized.startsWith("$2a$") || normalized.startsWith("$2b$") || normalized.startsWith("$2y$")) {
            return passwordEncoder.matches(rawPassword, normalized);
        }
        return normalized.equals(rawPassword);
    }

    private boolean defaultLogin(String username, String password) {
        return properties.getDefaultUser().isEnabled()
                && properties.getDefaultUser().getUsername().equals(username)
                && properties.getDefaultUser().getPassword().equals(password);
    }

    private String levelName(int level) {
        if (level <= 1) {
            return "集团级管理员";
        }
        if (level == 2) {
            return "项目级管理员";
        }
        return "标段级管理员";
    }

    private String scopeLevel(int level) {
        if (level <= 1) {
            return "GROUP";
        }
        if (level == 2) {
            return "PROJECT";
        }
        return "SECTION";
    }

    private String dataScopeName(int level) {
        if (level <= 1) {
            return "集团内全部项目、标段、设备、地图和资源";
        }
        if (level == 2) {
            return "授权项目内全部标段、设备、地图和资源";
        }
        return "授权标段内设备、地图、航线和资源";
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
