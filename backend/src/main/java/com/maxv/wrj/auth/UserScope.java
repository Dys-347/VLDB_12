package com.maxv.wrj.auth;

import java.util.List;
import java.util.Map;
import java.util.Set;

public record UserScope(
        String userId,
        String username,
        int userType,
        String workspaceId,
        String orgId,
        int level,
        Set<String> projectIds,
        Set<String> sectionIds,
        List<Map<String, Object>> projects
) {
}
