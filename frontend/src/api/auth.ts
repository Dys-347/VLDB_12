import request from './request';
import type { PermissionProject, UserPermission } from '../core/permission';

export interface LoginParams {
  username: string;
  password: string;
}

export interface AuthScopePayload {
  permissions?: string[];
  permission?: Partial<UserPermission>;
  projects?: PermissionProject[];
  projectIds?: string[];
  project_ids?: string[];
  sectionIds?: string[];
  section_ids?: string[];
  accessibleProjects?: string[];
  accessibleSections?: string[];
  orgName?: string;
  org_name?: string;
  dataScope?: string;
  data_scope?: string;
  scopeLevel?: UserPermission['scopeLevel'];
  scope_level?: UserPermission['scopeLevel'];
}

export interface LoginResult extends AuthScopePayload {
  token: string;
  access_token?: string;
  userId: number;
  user_id?: number;
  username: string;
}

export interface UserInfo extends AuthScopePayload {
  userId: number;
  user_id?: number;
  username: string;
}

export const login = (params: LoginParams) =>
  request.post('/auth/login', params) as Promise<{ code: number; message: string; data: LoginResult }>;

export const register = (params: LoginParams) =>
  request.post('/auth/register', params) as Promise<{ code: number; message: string; data: null }>;

export const getUserInfo = () =>
  request.get('/auth/info') as Promise<{ code: number; message: string; data: UserInfo }>;
