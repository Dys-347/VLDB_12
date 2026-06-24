import request from './request';
import {
  getDevices,
  getLegacyWorkspaceId,
  getMapDeviceStatus,
  grabFlightAuthority,
  sendControl,
  startLiveDevice,
} from './legacy';

export interface FlightDevice {
  deviceId: string;
  dockId: string;
  aircraftSn: string;
  displayName: string;
  status: 'IDLE' | 'READY' | 'IN_FLIGHT' | 'RETURNING' | 'CHARGING' | 'OFFLINE' | 'WARNING';
  batteryPercent: number;
  currentMissionId: string | null;
}

export interface FlightDeviceStatus {
  deviceId: string;
  status: FlightDevice['status'];
  batteryPercent: number;
  latitude: number;
  longitude: number;
  altitudeMeters: number;
  speedMetersPerSecond: number;
  windLevel: number;
  heading: number;
  gpsSignal: number;
  videoTransmission: number;
  remainingFlightTime: number;
  activeMissionId: string | null;
  telemetryTimestamp: number;
}

export interface DeviceCommandRequest {
  commandType:
    | 'TAKEOFF'
    | 'LAND'
    | 'RETURN_HOME'
    | 'EMERGENCY_LAND'
    | 'PAUSE_MISSION'
    | 'RESUME_MISSION'
    | 'CANCEL_MISSION'
    | 'START_LIVE'
    | 'STOP_LIVE'
    | 'GIMBAL_RESET'
    | 'GIMBAL_UP'
    | 'GIMBAL_DOWN'
    | 'GIMBAL_LEFT'
    | 'GIMBAL_RIGHT'
    | 'ZOOM_IN'
    | 'ZOOM_OUT'
    | 'MOVE_FORWARD'
    | 'MOVE_BACKWARD'
    | 'MOVE_LEFT'
    | 'MOVE_RIGHT'
    | 'MOVE_UP'
    | 'MOVE_DOWN'
    | 'ROTATE_CW'
    | 'ROTATE_CCW';
  operator: string;
  missionId?: string;
  reason?: string;
}

export interface CommandAck {
  commandId: string;
  deviceId: string;
  commandType: string;
  acceptedBy: string;
  status: string;
  acceptedAt: number;
}

export interface WaylineSummary {
  waylineId: string;
  name: string;
  source: string;
  waypointCount: number;
  updatedAt: number;
}

export interface SaveWaylineRequest {
  waylineId?: string;
  name: string;
  source: string;
  waypointCount: number;
}

export interface FlightMission {
  missionId: string;
  planId: string;
  waylineId: string;
  deviceId: string;
  status: 'DRAFT' | 'DISPATCHED' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
  triggerSource: string | null;
  triggeredBy: string;
  createdAt: number;
  updatedAt: number | null;
}

export interface CreateMissionRequest {
  planId: string;
  waylineId: string;
  deviceId: string;
  triggeredBy: string;
  triggerSource?: string;
}

export interface LiveStreamSession {
  sessionId: string;
  deviceId: string;
  protocol: string;
  playbackUrl: string;
  expiresAt: number;
}

export interface FlightEvent {
  eventId: string;
  deviceId: string;
  level: string;
  eventType: string;
  message: string;
  createdAt: number;
}

const legacyCommandMap: Partial<Record<DeviceCommandRequest['commandType'], string>> = {
  TAKEOFF: 'takeoff_to_point',
  LAND: 'fly_to_point_stop',
  RETURN_HOME: 'return_home',
  EMERGENCY_LAND: 'fly_to_point_stop',
  PAUSE_MISSION: 'fly_to_point_stop',
  RESUME_MISSION: 'fly_to_point_update',
  CANCEL_MISSION: 'return_home_cancel',
  MOVE_FORWARD: 'fly_to_point_update',
  MOVE_BACKWARD: 'fly_to_point_update',
  MOVE_LEFT: 'fly_to_point_update',
  MOVE_RIGHT: 'fly_to_point_update',
  MOVE_UP: 'fly_to_point_update',
  MOVE_DOWN: 'fly_to_point_update',
  ROTATE_CW: 'fly_to_point_update',
  ROTATE_CCW: 'fly_to_point_update',
};

const legacyPayloadCommandMap: Partial<Record<DeviceCommandRequest['commandType'], string>> = {
  GIMBAL_RESET: 'gimbal_reset',
  GIMBAL_UP: 'gimbal_up',
  GIMBAL_DOWN: 'gimbal_down',
  GIMBAL_LEFT: 'gimbal_left',
  GIMBAL_RIGHT: 'gimbal_right',
  ZOOM_IN: 'zoom_in',
  ZOOM_OUT: 'zoom_out',
};

function unwrapEnvelope<T>(payload: any): { code: number; message: string; data: T } {
  if (payload && typeof payload === 'object' && typeof payload.code === 'number' && 'data' in payload) {
    return payload as { code: number; message: string; data: T };
  }
  return { code: 0, message: 'ok', data: payload as T };
}

function pickNumber(value: any, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function pickFirst(source: any, keys: string[], fallback = '') {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && value !== '') return String(value);
  }
  return fallback;
}

function statusFromLegacy(item: any): FlightDevice['status'] {
  const raw = String(item?.status ?? item?.device_status ?? item?.online_status ?? item?.mode ?? '').toLowerCase();
  if (raw.includes('offline') || raw === '0' || raw === 'false') return 'OFFLINE';
  if (raw.includes('warning') || raw.includes('error') || raw.includes('alarm')) return 'WARNING';
  if (raw.includes('flight') || raw.includes('flying')) return 'IN_FLIGHT';
  if (raw.includes('return')) return 'RETURNING';
  if (raw.includes('charge')) return 'CHARGING';
  return item?.online === false ? 'OFFLINE' : 'READY';
}

function flattenDeviceList(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.list)) return payload.list;
  if (Array.isArray(payload?.devices)) return payload.devices;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

function toFlightDevice(item: any): FlightDevice {
  const deviceSn = pickFirst(item, ['device_sn', 'deviceSn', 'sn', 'dock_sn', 'dockSn', 'gateway_sn'], 'unknown-device');
  const aircraftSn = pickFirst(item, ['child_sn', 'childSn', 'aircraft_sn', 'aircraftSn', 'drone_sn', 'droneSn'], deviceSn);
  const dockId = pickFirst(item, ['dock_id', 'dockId', 'parent_sn', 'parentSn'], deviceSn);
  return {
    deviceId: deviceSn,
    dockId,
    aircraftSn,
    displayName: pickFirst(item, ['nickname', 'device_name', 'deviceName', 'name'], aircraftSn || deviceSn),
    status: statusFromLegacy(item),
    batteryPercent: pickNumber(item?.battery_percent ?? item?.capacity_percent ?? item?.battery, 0),
    currentMissionId: item?.job_id ?? item?.jobId ?? item?.currentMissionId ?? null,
  };
}

function toFlightStatus(deviceId: string, item: any): FlightDeviceStatus {
  return {
    deviceId,
    status: statusFromLegacy(item),
    batteryPercent: pickNumber(item?.battery_percent ?? item?.capacity_percent ?? item?.battery ?? item?.capacity, 0),
    latitude: pickNumber(item?.latitude ?? item?.lat ?? item?.drone_latitude ?? item?.droneLat, 30.59396),
    longitude: pickNumber(item?.longitude ?? item?.lng ?? item?.lon ?? item?.drone_longitude ?? item?.droneLng, 114.38508),
    altitudeMeters: pickNumber(item?.height ?? item?.altitude ?? item?.elevation ?? item?.drone_altitude, 80),
    speedMetersPerSecond: pickNumber(item?.speed ?? item?.horizontal_speed ?? item?.velocity, 0),
    windLevel: pickNumber(item?.wind_level ?? item?.windLevel, 0),
    heading: pickNumber(item?.heading ?? item?.attitude_head ?? item?.yaw, 0),
    gpsSignal: pickNumber(item?.gps_signal ?? item?.gpsSignal ?? item?.position_state?.gps_number, 0),
    videoTransmission: pickNumber(item?.link_signal_quality ?? item?.videoTransmission, 0),
    remainingFlightTime: pickNumber(item?.remain_flight_time ?? item?.remainingFlightTime, 0),
    activeMissionId: item?.job_id ?? item?.jobId ?? item?.activeMissionId ?? null,
    telemetryTimestamp: pickNumber(item?.timestamp ?? item?.update_time ?? item?.updatedAt, Date.now()),
  };
}

function commandPayload(commandType: DeviceCommandRequest['commandType']) {
  return {
    longitude: 114.38508,
    latitude: 30.59396,
    height: commandType === 'MOVE_UP' ? 95 : commandType === 'MOVE_DOWN' ? 65 : 80,
    security_takeoff_height: 80,
    rth_altitude: 100,
  };
}

async function legacyListFlightDevices() {
  const devices = await getDevices(getLegacyWorkspaceId());
  const mapped = flattenDeviceList(devices).map(toFlightDevice).filter((device) => device.deviceId !== 'unknown-device');
  return { code: 0, message: 'legacy', data: mapped };
}

async function legacyGetFlightDeviceStatus(deviceId: string) {
  const statuses = await getMapDeviceStatus(getLegacyWorkspaceId());
  const rows = flattenDeviceList(statuses);
  const row = rows.find((item) => {
    const sn = pickFirst(item, ['device_sn', 'deviceSn', 'sn', 'child_sn', 'childSn'], '');
    return sn === deviceId;
  }) ?? rows[0] ?? {};
  return { code: 0, message: 'legacy', data: toFlightStatus(deviceId, row) };
}

async function legacySendFlightCommand(deviceId: string, payload: DeviceCommandRequest) {
  const command = legacyCommandMap[payload.commandType];
  const payloadCommand = legacyPayloadCommandMap[payload.commandType];
  let result: any;
  if (payload.commandType === 'TAKEOFF') {
    await grabFlightAuthority(deviceId);
  }
  if (command) {
    result = await sendControl(deviceId, command, commandPayload(payload.commandType));
  } else if (payloadCommand) {
    result = await sendControl(deviceId, payloadCommand, { payload_index: 0 });
  } else {
    throw new Error(`Legacy command mapping is missing: ${payload.commandType}`);
  }
  return {
    code: 0,
    message: 'legacy',
    data: {
      commandId: String(result?.tid ?? result?.job_id ?? Date.now()),
      deviceId,
      commandType: command ?? payloadCommand ?? payload.commandType,
      acceptedBy: payload.operator,
      status: String(result?.status ?? result?.outcome?.status ?? 'submitted'),
      acceptedAt: Date.now(),
    } satisfies CommandAck,
  };
}

async function legacyOpenLiveStream(deviceId: string) {
  const workspaceId = getLegacyWorkspaceId();
  const result = await startLiveDevice(workspaceId, deviceId, 0, 2);
  const url = String(result?.url ?? result?.playbackUrl ?? result?.flv ?? result?.rtmp ?? result?.webrtc ?? '');
  return {
    code: 0,
    message: 'legacy',
    data: {
      sessionId: String(result?.sessionId ?? result?.id ?? Date.now()),
      deviceId,
      protocol: url.includes('.flv') ? 'FLV' : url.startsWith('rtmp') ? 'RTMP' : 'HTTP',
      playbackUrl: url,
      expiresAt: Date.now() + 30 * 60 * 1000,
    } satisfies LiveStreamSession,
  };
}

async function withLegacyFallback<T>(legacyCall: () => Promise<T>, fallbackCall: () => Promise<T>) {
  if (import.meta.env.VITE_FLIGHT_API_MODE === 'fc') return fallbackCall();
  try {
    return await legacyCall();
  } catch (error) {
    if (import.meta.env.VITE_FLIGHT_API_MODE === 'legacy') throw error;
    return fallbackCall();
  }
}

export const listFlightDevices = () =>
  withLegacyFallback(
    legacyListFlightDevices,
    () => request.get('/fc/devices') as Promise<{ code: number; message: string; data: FlightDevice[] }>
  );

export const getFlightDeviceStatus = (deviceId: string) =>
  withLegacyFallback(
    () => legacyGetFlightDeviceStatus(deviceId),
    () => request.get(`/fc/devices/${deviceId}/status`) as Promise<{ code: number; message: string; data: FlightDeviceStatus }>
  );

export const sendFlightCommand = (deviceId: string, payload: DeviceCommandRequest) =>
  withLegacyFallback(
    () => legacySendFlightCommand(deviceId, payload),
    () => request.post(`/fc/devices/${deviceId}/commands`, payload) as Promise<{ code: number; message: string; data: CommandAck }>
  );

export const listWaylines = () =>
  request.get('/fc/waylines') as Promise<{ code: number; message: string; data: WaylineSummary[] }>;

export const saveWayline = (payload: SaveWaylineRequest) =>
  request.post('/fc/waylines', payload) as Promise<{ code: number; message: string; data: WaylineSummary }>;

export const createMission = (payload: CreateMissionRequest) =>
  request.post('/fc/missions', payload) as Promise<{ code: number; message: string; data: FlightMission }>;

export const getMission = (missionId: string) =>
  request.get(`/fc/missions/${missionId}`) as Promise<{ code: number; message: string; data: FlightMission }>;

export const pauseMission = (missionId: string) =>
  request.post(`/fc/missions/${missionId}/pause`) as Promise<{ code: number; message: string; data: FlightMission }>;

export const resumeMission = (missionId: string) =>
  request.post(`/fc/missions/${missionId}/resume`) as Promise<{ code: number; message: string; data: FlightMission }>;

export const cancelMission = (missionId: string) =>
  request.post(`/fc/missions/${missionId}/cancel`) as Promise<{ code: number; message: string; data: FlightMission }>;

export const openLiveStream = (deviceId: string) =>
  withLegacyFallback(
    () => legacyOpenLiveStream(deviceId),
    () => request.get(`/fc/live/streams/${deviceId}`) as Promise<{ code: number; message: string; data: LiveStreamSession }>
  );

export const listRecentFlightEvents = () =>
  request.get('/fc/events/recent') as Promise<{ code: number; message: string; data: FlightEvent[] }>;