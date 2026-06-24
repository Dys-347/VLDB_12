import request from './request';
import { getLegacyWorkspaceId } from './legacy';

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface PageData<T> {
  list?: T[];
  records?: T[];
  total?: number;
  page?: number;
  pageSize?: number;
  page_size?: number;
  [key: string]: unknown;
}

export interface WaylineRecord {
  id?: string | number;
  file_id?: string;
  fileId?: string;
  wayline_id?: string;
  waylineId?: string;
  name?: string;
  wayline_name?: string;
  waylineName?: string;
  object_key?: string;
  objectKey?: string;
  url?: string;
  workspace_id?: string;
  workspaceId?: string;
  group_id?: string;
  groupId?: string;
  template_type?: number | string;
  templateType?: number | string;
  wayline_type?: number | string;
  waylineType?: number | string;
  device_model_key?: string;
  deviceModelKey?: string;
  payload_model_key?: string;
  payloadModelKey?: string;
  create_time?: string | number;
  createTime?: string | number;
  update_time?: string | number;
  updateTime?: string | number;
  status?: string;
  issue_available?: boolean;
  issueAvailable?: boolean;
  point_count?: number;
  pointCount?: number;
  points?: Record<string, unknown>[];
  payload?: Record<string, unknown>;
  file?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface WaylineMissionContext {
  workspace_id?: string;
  workspaceId?: string;
  devices?: Record<string, unknown>[];
  docks?: Record<string, unknown>[];
  waylines?: WaylineRecord[];
  jobs?: FlightTaskRecord[];
  topology?: Record<string, unknown>[];
  defaultDockSn?: string;
  defaultWaylineId?: string;
  requiredFlow?: string[];
  [key: string]: unknown;
}

export interface FlightTaskRecord {
  id?: string | number;
  job_id?: string;
  jobId?: string;
  name?: string;
  job_name?: string;
  jobName?: string;
  workspace_id?: string;
  workspaceId?: string;
  file_id?: string;
  fileId?: string;
  wayline_id?: string;
  waylineId?: string;
  dock_sn?: string;
  dockSn?: string;
  device_sn?: string;
  deviceSn?: string;
  status?: string | number;
  begin_time?: string | number;
  beginTime?: string | number;
  end_time?: string | number;
  endTime?: string | number;
  execute_time?: string | number;
  executeTime?: string | number;
  [key: string]: unknown;
}

export interface FlightTaskPayload {
  name?: string;
  job_name?: string;
  jobName?: string;
  job_id?: string;
  jobId?: string;
  flight_id?: string;
  flightId?: string;
  dock_sn?: string;
  dockSn?: string;
  file_id?: string;
  fileId?: string;
  wayline_id?: string;
  waylineId?: string;
  execute?: boolean;
  execute_time?: number;
  executeTime?: number;
  task_type?: number;
  taskType?: number;
  wayline_type?: number;
  waylineType?: number;
  rth_altitude?: number;
  rthAltitude?: number;
  out_of_control_action?: number;
  outOfControlAction?: number;
  exit_wayline_when_rc_lost?: number;
  exitWaylineWhenRcLost?: number;
  ready_conditions?: unknown;
  readyConditions?: unknown;
  executable_conditions?: unknown;
  executableConditions?: unknown;
  break_point?: unknown;
  breakPoint?: unknown;
  simulate_mission?: unknown;
  simulateMission?: unknown;
  [key: string]: unknown;
}

export const getWaylineMissionContext = (workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/wayline/api/v1/workspaces/${workspaceId}/mission-context`) as Promise<ApiResponse<WaylineMissionContext>>;

export const listWaylineFiles = (workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/wayline/api/v1/workspaces/${workspaceId}/waylines`) as Promise<ApiResponse<WaylineRecord[]>>;

export const listFlightTasks = (workspaceId = getLegacyWorkspaceId(), page = 1, pageSize = 50) =>
  request.get(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks`, {
    params: { page, page_size: pageSize },
  }) as Promise<ApiResponse<PageData<FlightTaskRecord>>>;

export const getFlightTask = (jobId: string, workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks/${jobId}`) as Promise<ApiResponse<FlightTaskRecord>>;

export const previewFlightTask = (payload: FlightTaskPayload, workspaceId = getLegacyWorkspaceId()) =>
  request.post(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks/preview`, payload) as Promise<
    ApiResponse<Record<string, unknown>>
  >;

export const createFlightTask = (payload: FlightTaskPayload, workspaceId = getLegacyWorkspaceId()) =>
  request.post(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks`, payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const executeFlightTask = (
  jobOrPayload: string | FlightTaskPayload,
  payloadOrWorkspace: FlightTaskPayload | string = {},
  maybeWorkspace = getLegacyWorkspaceId()
) => {
  const jobId = typeof jobOrPayload === 'string'
    ? jobOrPayload
    : String(jobOrPayload.job_id ?? jobOrPayload.jobId ?? jobOrPayload.flight_id ?? jobOrPayload.flightId ?? '');
  const payload = typeof jobOrPayload === 'string'
    ? (typeof payloadOrWorkspace === 'string' ? {} : payloadOrWorkspace)
    : jobOrPayload;
  const workspaceId = typeof payloadOrWorkspace === 'string' ? payloadOrWorkspace : maybeWorkspace;
  return request.post(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks/${jobId}/execute`, payload) as Promise<
    ApiResponse<Record<string, unknown>>
  >;
};

export const cancelFlightTasks = (jobIds: string[], workspaceId = getLegacyWorkspaceId()) =>
  request.delete(`/wayline/api/v1/workspaces/${workspaceId}/jobs`, {
    params: { job_id: jobIds.join(',') },
  }) as Promise<ApiResponse<Record<string, unknown>>>;

export const setFlightTaskMediaPriority = (jobId: string, workspaceId = getLegacyWorkspaceId()) =>
  request.post(`/wayline/api/v1/workspaces/${workspaceId}/jobs/${jobId}/media-highest`) as Promise<
    ApiResponse<Record<string, unknown>>
  >;

export const updateFlightTask = (jobId: string, payload: Partial<FlightTaskPayload>, workspaceId = getLegacyWorkspaceId()) =>
  request.put(`/wayline/api/v1/workspaces/${workspaceId}/jobs/${jobId}`, payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const listFlightTaskLogs = (jobId: string) =>
  request.get(`/wayline/api/v1/workspaces/${getLegacyWorkspaceId()}/flight-tasks/${jobId}/logs`) as Promise<
    ApiResponse<Record<string, unknown>[]>
  >;

export const addFlightTasks = (payload: FlightTaskPayload, workspaceId = getLegacyWorkspaceId()) =>
  request.post(`/wayline/api/v1/workspaces/${workspaceId}/add-tasks`, payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const createWaylineDraft = (payload: Record<string, unknown>, workspaceId = getLegacyWorkspaceId()) =>
  request.post(`/wayline/api/v1/workspaces/${workspaceId}/drafts`, payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const updateWaylineDraft = (waylineId: string, payload: Record<string, unknown>, workspaceId = getLegacyWorkspaceId()) =>
  request.put(`/wayline/api/v1/workspaces/${workspaceId}/drafts/${waylineId}`, payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const buildWaylineKmz = (waylineId: string, payload: Record<string, unknown> = {}, workspaceId = getLegacyWorkspaceId()) =>
  request.post(`/wayline/api/v1/workspaces/${workspaceId}/drafts/${waylineId}/build-kmz`, payload) as Promise<
    ApiResponse<Record<string, unknown>>
  >;
