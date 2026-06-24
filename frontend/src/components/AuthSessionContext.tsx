import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getUserInfo, login as loginRequest, type AuthScopePayload, type LoginParams } from '../api/auth';
import { MOCK_PERMISSIONS, getPermissionByCodes, type PermissionProject, type UserPermission } from '../core/permission';
import {
  AUTH_SESSION_INVALIDATED_EVENT,
  TOKEN_STORAGE_KEY,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from './authStorage';

interface AuthSessionContextValue {
  loading: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  token: string | null;
  permission: UserPermission;
  permissionCodes: string[];
  username: string;
  login: (params: LoginParams) => Promise<void>;
  logout: () => void;
}

export const DEFAULT_PERMISSION = MOCK_PERMISSIONS[2];
const LOCAL_DEV_TOKEN_PREFIX = 'local-dev-token:';
const LOCAL_DEV_USERNAME = 'admin';
const LOCAL_DEV_PASSWORD = 'change-me';

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

const toStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => String(item ?? '').trim()).filter(Boolean);
};

const toText = (value: unknown): string => String(value ?? '').trim();

const normalizeProjects = (value: unknown): PermissionProject[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item, index): PermissionProject | null => {
      if (!item || typeof item !== 'object') {
        return null;
      }
      const row = item as Record<string, unknown>;
      const projectId = toText(row.projectId ?? row.project_id ?? row.id ?? row.workspaceId ?? row.workspace_id);
      const sectionId = toText(row.sectionId ?? row.section_id ?? row.workspaceId ?? row.workspace_id ?? projectId);
      const name = toText(row.name ?? row.projectName ?? row.project_name ?? row.workspaceName ?? row.workspace_name) || `项目${index + 1}`;
      const section = toText(row.section ?? row.sectionName ?? row.section_name);

      if (!projectId && !name) {
        return null;
      }

      return {
        projectId: projectId || name,
        sectionId: sectionId || projectId || name,
        orgId: toText(row.orgId ?? row.org_id),
        name,
        section: section || undefined,
        mileage: toText(row.mileage) || undefined,
        province: toText(row.province) || undefined,
        city: toText(row.city) || undefined,
      } satisfies PermissionProject;
    })
    .filter((item): item is PermissionProject => Boolean(item));
};

const normalizeLevel = (value: unknown, fallback: UserPermission['level']): UserPermission['level'] => {
  const level = Number(value);
  return level >= 1 && level <= 3 ? (level as UserPermission['level']) : fallback;
};

const buildPermissionFromAuthPayload = (payload?: AuthScopePayload | null): UserPermission => {
  const codes = payload?.permissions || [];
  const base = getPermissionByCodes(codes);
  const remote = (payload?.permission || {}) as Record<string, unknown>;
  const projects = normalizeProjects(payload?.projects ?? remote.projects);

  const projectIds =
    toStringArray(payload?.projectIds ?? payload?.project_ids ?? payload?.accessibleProjects ?? remote.accessibleProjects)
      .concat(projects.map((project) => project.projectId))
      .filter((value, index, array) => value && array.indexOf(value) === index);

  const sectionIds =
    toStringArray(payload?.sectionIds ?? payload?.section_ids ?? payload?.accessibleSections ?? remote.accessibleSections)
      .concat(projects.map((project) => project.sectionId || project.projectId))
      .filter((value, index, array) => value && array.indexOf(value) === index);

  const firstProject = projects[0];
  const projectLabel =
    projects.length > 1 ? `${firstProject.name} 等 ${projects.length} 个项目` : firstProject?.name;
  const scopeLabel = firstProject?.section && firstProject.section !== firstProject.name ? firstProject.section : undefined;

  return {
    ...base,
    level: normalizeLevel(remote.level, base.level),
    levelName: toText(remote.levelName) || base.levelName,
    scopeLevel: (toText(remote.scopeLevel ?? remote.scope_level) || base.scopeLevel) as UserPermission['scopeLevel'],
    orgName: toText(payload?.orgName ?? payload?.org_name ?? remote.orgName) || projectLabel || base.orgName,
    dataScope: toText(payload?.dataScope ?? payload?.data_scope ?? remote.dataScope) || scopeLabel || base.dataScope,
    accessibleSections: sectionIds.length > 0 ? sectionIds : base.accessibleSections,
    accessibleProjects: projectIds.length > 0 ? projectIds : base.accessibleProjects,
    accessiblePiles: base.accessiblePiles,
    projects: projects.length > 0 ? projects : base.projects,
  };
};

export const AuthSessionProvider = ({ children }: { children: ReactNode }) => {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [permission, setPermission] = useState<UserPermission>(DEFAULT_PERMISSION);
  const [permissionCodes, setPermissionCodes] = useState<string[]>([]);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  const applyLoggedOutState = useCallback((options?: { emit?: boolean }) => {
    clearStoredToken({ emit: options?.emit });
    setToken(null);
    setPermission(DEFAULT_PERMISSION);
    setPermissionCodes([]);
    setUsername('');
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    if (import.meta.env.DEV && token.startsWith(LOCAL_DEV_TOKEN_PREFIX)) {
      setPermission(MOCK_PERMISSIONS[0]);
      setPermissionCodes([]);
      setUsername(token.slice(LOCAL_DEV_TOKEN_PREFIX.length) || LOCAL_DEV_USERNAME);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    getUserInfo()
      .then((res) => {
        if (cancelled) {
          return;
        }

        const codes = res.data.permissions || [];
        setPermissionCodes(codes);
        setPermission(buildPermissionFromAuthPayload(res.data));
        setUsername(res.data.username || '');
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        applyLoggedOutState({ emit: false });
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyLoggedOutState, token]);

  useEffect(() => {
    const handleSessionInvalidated = () => {
      applyLoggedOutState({ emit: false });
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== TOKEN_STORAGE_KEY) {
        return;
      }

      if (event.newValue) {
        setToken(event.newValue);
        setLoading(true);
        return;
      }

      applyLoggedOutState({ emit: false });
    };

    window.addEventListener(AUTH_SESSION_INVALIDATED_EVENT, handleSessionInvalidated);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(AUTH_SESSION_INVALIDATED_EVENT, handleSessionInvalidated);
      window.removeEventListener('storage', handleStorage);
    };
  }, [applyLoggedOutState]);

  const login = useCallback(async (params: LoginParams) => {
    setLoading(true);
    try {
      const res = await loginRequest(params);
      if (res.code !== 0 || !res.data) {
        throw new Error(res.message || '登录失败，请检查账号或密码');
      }
      const nextToken = res.data.token || res.data.access_token || '';
      if (!nextToken) {
        throw new Error('登录响应缺少 token');
      }
      const codes = res.data.permissions || [];
      setStoredToken(nextToken);
      setToken(nextToken);
      setPermissionCodes(codes);
      setPermission(buildPermissionFromAuthPayload(res.data));
      setUsername(res.data.username || '');
    } catch (error) {
      if (
        import.meta.env.DEV &&
        params.username === LOCAL_DEV_USERNAME &&
        params.password === LOCAL_DEV_PASSWORD
      ) {
        const devToken = `${LOCAL_DEV_TOKEN_PREFIX}${params.username}`;
        setStoredToken(devToken);
        setToken(devToken);
        setPermission(MOCK_PERMISSIONS[0]);
        setPermissionCodes([]);
        setUsername(params.username);
        setLoading(false);
        return;
      }
      setLoading(false);
      throw error;
    }
  }, []);

  const logout = useCallback(() => {
    applyLoggedOutState({ emit: false });
  }, [applyLoggedOutState]);

  const value = useMemo<AuthSessionContextValue>(
    () => ({
      loading,
      isAuthenticated: Boolean(token),
      isLoading: loading,
      token,
      permission,
      permissionCodes,
      username,
      login,
      logout,
    }),
    [loading, login, logout, permission, permissionCodes, token, username]
  );

  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
};

export const useAuthSession = (): AuthSessionContextValue => {
  const context = useContext(AuthSessionContext);
  if (!context) {
    throw new Error('useAuthSession must be used within an AuthSessionProvider');
  }
  return context;
};


