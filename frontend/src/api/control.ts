import request from './request';

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface ControlCommandRecord {
  sn?: string;
  deviceSn?: string;
  service_identifier?: string;
  serviceIdentifier?: string;
  tid?: string;
  job_id?: string;
  jobId?: string;
  dry_run?: boolean;
  dryRun?: boolean;
  published?: boolean;
  payload?: unknown;
  result?: unknown;
  created_at?: number;
  createdAt?: number;
  [key: string]: unknown;
}

export interface PreflightResult {
  sn?: string;
  service_identifier?: string;
  serviceIdentifier?: string;
  ready?: boolean;
  passed?: boolean;
  items?: Record<string, unknown>[];
  checks?: Record<string, unknown>[];
  [key: string]: unknown;
}

export type ControlServiceIdentifier =
  | 'takeoff_to_point'
  | 'fly_to_point'
  | 'fly_to_point_stop'
  | 'fly_to_point_update'
  | 'return_home'
  | 'return_home_cancel'
  | 'flight_authority_grab'
  | 'payload_authority_grab'
  | 'payload_control'
  | string;

export const preflightControlCommand = (
  deviceSn: string,
  serviceIdentifier: ControlServiceIdentifier,
  payload: Record<string, unknown> = {}
) =>
  request.post(`/control/api/v1/devices/${deviceSn}/preflight/${serviceIdentifier}`, payload) as Promise<ApiResponse<PreflightResult>>;

export const previewControlCommand = (
  deviceSn: string,
  serviceIdentifier: ControlServiceIdentifier,
  payload: Record<string, unknown> = {}
) =>
  request.post(`/control/api/v1/devices/${deviceSn}/jobs/${serviceIdentifier}/preview`, payload) as Promise<
    ApiResponse<ControlCommandRecord>
  >;

export const sendControlCommand = (
  deviceSn: string,
  serviceIdentifier: ControlServiceIdentifier,
  payload: Record<string, unknown> = {}
) =>
  request.post(`/control/api/v1/devices/${deviceSn}/jobs/${serviceIdentifier}`, payload) as Promise<ApiResponse<ControlCommandRecord>>;

export const takeoffToPoint = (deviceSn: string, payload: Record<string, unknown>) =>
  request.post(`/control/api/v1/devices/${deviceSn}/jobs/takeoff-to-point`, payload) as Promise<ApiResponse<ControlCommandRecord>>;

export const flyToPoint = (deviceSn: string, payload: Record<string, unknown>) =>
  request.post(`/control/api/v1/devices/${deviceSn}/jobs/fly-to-point`, payload) as Promise<ApiResponse<ControlCommandRecord>>;

export const stopFlyToPoint = (deviceSn: string) =>
  request.delete(`/control/api/v1/devices/${deviceSn}/jobs/fly-to-point`) as Promise<ApiResponse<ControlCommandRecord>>;

export const updateFlyToPoint = (deviceSn: string, payload: Record<string, unknown>) =>
  request.post(`/control/api/v1/devices/${deviceSn}/jobs/fly-to-point-update`, payload) as Promise<ApiResponse<ControlCommandRecord>>;

export const grabFlightAuthority = (deviceSn: string) =>
  request.post(`/control/api/v1/devices/${deviceSn}/authority/flight`) as Promise<ApiResponse<ControlCommandRecord>>;

export const grabPayloadAuthority = (deviceSn: string, payload: Record<string, unknown> = {}) =>
  request.post(`/control/api/v1/devices/${deviceSn}/authority/payload`, payload) as Promise<ApiResponse<ControlCommandRecord>>;

export const sendPayloadControl = (deviceSn: string, payload: Record<string, unknown>) =>
  request.post(`/control/api/v1/devices/${deviceSn}/payload/commands`, payload) as Promise<ApiResponse<ControlCommandRecord>>;

export const returnHome = (deviceSn: string, payload: Record<string, unknown> = {}) =>
  sendControlCommand(deviceSn, 'return_home', payload);

export const cancelReturnHome = (deviceSn: string, payload: Record<string, unknown> = {}) =>
  sendControlCommand(deviceSn, 'return_home_cancel', payload);

export const takePhoto = (deviceSn: string, payload: Record<string, unknown> = {}) =>
  sendPayloadControl(deviceSn, { command: 'camera_photo_take', camera_photo_take: {}, ...payload });

export const startRecord = (deviceSn: string, payload: Record<string, unknown> = {}) =>
  sendPayloadControl(deviceSn, { command: 'camera_recording_start', camera_recording_start: {}, ...payload });

export const stopRecord = (deviceSn: string, payload: Record<string, unknown> = {}) =>
  sendPayloadControl(deviceSn, { command: 'camera_recording_stop', camera_recording_stop: {}, ...payload });

export const listControlRecords = () =>
  request.get('/control/api/v1/devices/publish/records') as Promise<ApiResponse<ControlCommandRecord[]>>;
