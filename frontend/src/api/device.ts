import request from './request';
import { getLegacyWorkspaceId } from './legacy';

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface ManagedDeviceRecord {
  id?: string | number;
  device_id?: string | number;
  deviceId?: string | number;
  device_sn?: string;
  deviceSn?: string;
  sn?: string;
  gateway_sn?: string;
  gatewaySn?: string;
  child_sn?: string;
  childSn?: string;
  drone_sn?: string;
  droneSn?: string;
  nickname?: string;
  device_name?: string;
  deviceName?: string;
  name?: string;
  model?: string;
  device_model?: string;
  deviceModel?: string;
  workspace_id?: string;
  workspaceId?: string;
  workspace_name?: string;
  workspaceName?: string;
  project_name?: string;
  projectName?: string;
  department?: string;
  org_name?: string;
  online_status?: boolean | string | number;
  onlineStatus?: boolean | string | number;
  firmware_version?: string;
  firmwareVersion?: string;
  latest_firmware?: string;
  latestFirmware?: string;
  bound_time?: string;
  boundTime?: string;
  login_time?: string;
  loginTime?: string;
  update_time?: string;
  updateTime?: string;
  longitude?: number | string;
  latitude?: number | string;
  battery?: number | string;
  capacity_percent?: number | string;
  temperature?: number | string;
  [key: string]: unknown;
}

export interface DeviceLiveInfo {
  workspaceId: string;
  workspace_id?: string;
  gatewaySn: string;
  gateway_sn?: string;
  droneSn: string;
  drone_sn?: string;
  videoId: string;
  video_id?: string;
  urlType: number;
  url_type?: number;
  videoQuality: number;
  video_quality?: number;
  streamName: string;
  stream_name?: string;
  playUrl: string;
  play_url?: string;
  pushUrl?: string;
  push_url?: string;
  rtmpUrl?: string;
  rtmp_url?: string;
  flvUrl?: string;
  flv_url?: string;
  whipUrl?: string;
  whip_url?: string;
  whepUrl?: string;
  whep_url?: string;
  dryRun?: boolean;
  dry_run?: boolean;
  published?: boolean;
  publishEnabled?: boolean;
  publish_enabled?: boolean;
  agoraAppId?: string;
  agora_app_id?: string;
  agoraChannel?: string;
  agora_channel?: string;
  agoraToken?: string;
  agora_token?: string;
  agoraUid?: number | string;
  agora_uid?: number | string;
  command?: {
    dryRun?: boolean;
    published?: boolean;
    accepted?: boolean;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface DeviceLiveCapabilityRecord extends ManagedDeviceRecord {
  live_capacity?: unknown;
  liveCapacity?: unknown;
  live_status_available?: boolean;
  liveStatusAvailable?: boolean;
  live_status_raw?: string;
  liveStatusRaw?: string;
}

export interface DeviceOnboardingInfo {
  workspace_id?: string;
  workspaceId?: string;
  workspace_name?: string;
  workspaceName?: string;
  organization_id?: string;
  organizationId?: string;
  org_id?: string;
  orgId?: string;
  bind_code?: string;
  bindCode?: string;
  device_binding_code?: string;
  deviceBindingCode?: string;
  binding_code?: string;
  bindingCode?: string;
  platform_name?: string;
  platformName?: string;
  mqtt_gateway_address?: string;
  mqttGatewayAddress?: string;
  mqtt_gateway_display?: string;
  mqttGatewayDisplay?: string;
  mqtt_host?: string;
  mqttHost?: string;
  mqtt_port?: number | string;
  mqttPort?: number | string;
  mqtt_protocol?: string;
  mqttProtocol?: string;
  mqtt_tls?: boolean;
  mqttTls?: boolean;
  mqtt_anonymous?: boolean;
  mqttAnonymous?: boolean;
  mqtt_username?: string;
  mqttUsername?: string;
  mqtt_password?: string;
  mqttPassword?: string;
  mqtt_password_required?: boolean;
  mqttPasswordRequired?: boolean;
  mqtt_ready?: boolean;
  mqttReady?: boolean;
  note?: string;
  [key: string]: unknown;
}

export const listManagedDevices = (workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/manage/api/v1/devices/${workspaceId}/devices`) as Promise<ApiResponse<ManagedDeviceRecord[]>>;

export const getManagedDeviceDetail = (deviceSn: string, workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/manage/api/v1/devices/${workspaceId}/devices/${deviceSn}`) as Promise<ApiResponse<ManagedDeviceRecord>>;

export const getDeviceOnboarding = (workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/manage/api/v1/devices/${workspaceId}/onboarding`) as Promise<ApiResponse<DeviceOnboardingInfo>>;

export const listDeviceLiveCapacity = (workspaceId = getLegacyWorkspaceId()) =>
  request.get('/manage/api/v1/live/capacity', { params: { workspace_id: workspaceId } }) as Promise<
    ApiResponse<DeviceLiveCapabilityRecord[]>
  >;

export const startDeviceLive = (
  deviceSn: string,
  workspaceId = getLegacyWorkspaceId(),
  params?: { urlType?: number; quality?: number }
) =>
  request.get(`/manage/api/v1/live/${workspaceId}/streams/start/${deviceSn}`, {
    params: {
      urlType: params?.urlType ?? 0,
      quality: params?.quality ?? 2,
    },
  }) as Promise<ApiResponse<DeviceLiveInfo>>;

export const refreshDeviceLive = (
  deviceSn: string,
  workspaceId = getLegacyWorkspaceId(),
  params?: { urlType?: number; quality?: number }
) =>
  request.get(`/manage/api/v1/live/${workspaceId}/streams/refresh/${deviceSn}`, {
    params: {
      urlType: params?.urlType ?? 0,
      quality: params?.quality ?? 2,
    },
  }) as Promise<ApiResponse<DeviceLiveInfo>>;

export const stopDeviceLive = (deviceSn: string) =>
  request.get(`/manage/api/v1/live/streams/clean/${deviceSn}`) as Promise<ApiResponse<DeviceLiveInfo>>;
