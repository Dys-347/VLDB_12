import request from './request';
import { getLegacyWorkspaceId } from './legacy';

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface MapCoordinate {
  longitude: number;
  latitude: number;
  altitude?: number;
}

export interface MapDeviceStatusRecord {
  device_sn?: string;
  deviceSn?: string;
  sn?: string;
  gateway_sn?: string;
  gatewaySn?: string;
  child_sn?: string;
  childSn?: string;
  nickname?: string;
  device_name?: string;
  deviceName?: string;
  online_status?: boolean | string | number;
  onlineStatus?: boolean | string | number;
  longitude?: number | string;
  latitude?: number | string;
  height?: number | string;
  altitude?: number | string;
  battery?: number | string;
  capacity_percent?: number | string;
  update_time?: string | number;
  updateTime?: string | number;
  [key: string]: unknown;
}

export interface MapElementGroup {
  id?: string;
  group_id?: string;
  groupId?: string;
  name?: string;
  group_name?: string;
  groupName?: string;
  workspace_id?: string;
  workspaceId?: string;
  elements?: MapElementRecord[];
  [key: string]: unknown;
}

export interface MapElementRecord {
  id?: string;
  element_id?: string;
  elementId?: string;
  group_id?: string;
  groupId?: string;
  name?: string;
  element_name?: string;
  elementName?: string;
  geometry?: unknown;
  coordinates?: unknown;
  resource?: unknown;
  [key: string]: unknown;
}

export interface FlightAreaRecord extends MapElementRecord {
  area_id?: string;
  areaId?: string;
  sync_status?: string;
  syncStatus?: string;
  [key: string]: unknown;
}

export interface FlightAreaPayload {
  id?: string;
  area_id?: string;
  areaId?: string;
  group_id?: string;
  groupId?: string;
  name?: string;
  geometry?: unknown;
  coordinates?: MapCoordinate[] | number[][];
  username?: string;
  [key: string]: unknown;
}

export const getMapContext = (workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/map/api/v1/workspaces/${workspaceId}/context`) as Promise<ApiResponse<Record<string, unknown>>>;

export const listMapDevices = (workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/map/api/v1/workspaces/${workspaceId}/device-status`) as Promise<ApiResponse<MapDeviceStatusRecord[]>>;

export const listMapElementGroups = (
  workspaceId = getLegacyWorkspaceId(),
  params?: { groupId?: string; isDistributed?: boolean }
) =>
  request.get(`/map/api/v1/workspaces/${workspaceId}/element-groups`, {
    params: {
      group_id: params?.groupId,
      is_distributed: params?.isDistributed,
    },
  }) as Promise<ApiResponse<MapElementGroup[]>>;

export const listMapElementPoints = (
  workspaceId = getLegacyWorkspaceId(),
  params?: { groupId?: string; isDistributed?: boolean }
) =>
  request.get(`/map/api/v1/workspaces/${workspaceId}/element-points`, {
    params: {
      group_id: params?.groupId,
      is_distributed: params?.isDistributed,
    },
  }) as Promise<ApiResponse<MapElementRecord[]>>;

export const listFlightAreas = (workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/map/api/v1/workspaces/${workspaceId}/flight-areas`) as Promise<ApiResponse<FlightAreaRecord[]>>;

export const createFlightArea = (payload: FlightAreaPayload, workspaceId = getLegacyWorkspaceId()) =>
  request.post(`/map/api/v1/workspaces/${workspaceId}/flight-area`, payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const updateFlightArea = (areaId: string, payload: FlightAreaPayload, workspaceId = getLegacyWorkspaceId()) =>
  request.put(`/map/api/v1/workspaces/${workspaceId}/flight-area/${areaId}`, payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const deleteFlightArea = (areaId: string, workspaceId = getLegacyWorkspaceId()) =>
  request.delete(`/map/api/v1/workspaces/${workspaceId}/flight-area/${areaId}`) as Promise<ApiResponse<Record<string, unknown>>>;

export const syncFlightAreasToDocks = (
  payload: { deviceSns?: string[]; device_sns?: string[]; dockSns?: string[]; dock_sns?: string[] },
  workspaceId = getLegacyWorkspaceId()
) =>
  request.post(`/map/api/v1/workspaces/${workspaceId}/flight-area/sync`, payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const deleteMapGroupElements = (groupId: string, workspaceId = getLegacyWorkspaceId()) =>
  request.delete(`/map/api/v1/workspaces/${workspaceId}/element-groups/${groupId}/elements`) as Promise<
    ApiResponse<Record<string, unknown>>
  >;
