import type { PermissionLevel, UserPermission } from './types';

export interface FeatureAccess {
  path: string;
  label: string;
}

const ACCESSIBLE_ROUTES_BY_LEVEL: Record<PermissionLevel, string[]> = {
  1: ['/', '/project', '/mission', '/plans', '/monitor', '/flight', '/video', '/media', '/reports', '/metering', '/device', '/permission', '/logs'],
  2: ['/', '/project', '/mission', '/plans', '/monitor', '/flight', '/video', '/media', '/reports', '/metering', '/device', '/logs'],
  3: ['/', '/project', '/mission', '/plans', '/monitor', '/media', '/reports', '/metering', '/device', '/logs'],
};

const normalizePath = (path: string) => {
  if (!path || path === '/') {
    return '/';
  }
  return path.endsWith('/') ? path.slice(0, -1) : path;
};

export const getAccessibleRoutes = (permission: UserPermission): string[] =>
  ACCESSIBLE_ROUTES_BY_LEVEL[permission.level] ?? ACCESSIBLE_ROUTES_BY_LEVEL[3];

export const canAccessRoute = (path: string, permission: UserPermission): boolean =>
  getAccessibleRoutes(permission).includes(normalizePath(path));

export const getDefaultRouteForPermission = (permission: UserPermission): string =>
  getAccessibleRoutes(permission)[0] || '/';
