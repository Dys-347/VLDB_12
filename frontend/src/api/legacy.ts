import request from './request';

export interface ApiEnvelope<T = unknown> {
  code?: number;
  message?: string;
  data?: T;
  result?: T;
}

export interface LegacyPage<T = any> {
  list?: T[];
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
  };
  total?: number;
}

export const DEFAULT_WORKSPACE_ID = 'e3dea0f5-37f2-4d79-ae58-490af3228070';

export function getLegacyWorkspaceId() {
  return (
    localStorage.getItem('workspace_id') ||
    localStorage.getItem('workspaceId') ||
    localStorage.getItem('maxv_workspace_id') ||
    DEFAULT_WORKSPACE_ID
  );
}

function unwrap<T>(payload: ApiEnvelope<T> | T): T {
  const envelope = payload as ApiEnvelope<T>;
  if (envelope && typeof envelope === 'object' && typeof envelope.code === 'number') {
    if (envelope.code !== 0) {
      throw new Error(envelope.message || 'legacy api returned an error');
    }
    return (envelope.data ?? envelope.result) as T;
  }
  return payload as T;
}

export async function legacyGet<T>(url: string, params?: Record<string, unknown>) {
  return unwrap<T>(await request.get(url, { params }));
}

export async function legacyPost<T>(url: string, data?: unknown, params?: Record<string, unknown>) {
  return unwrap<T>(await request.post(url, data, { params }));
}

export async function legacyPut<T>(url: string, data?: unknown, params?: Record<string, unknown>) {
  return unwrap<T>(await request.put(url, data, { params }));
}

export async function legacyDelete<T>(url: string, params?: Record<string, unknown>) {
  return unwrap<T>(await request.delete(url, { params }));
}

export async function legacyDeleteBody<T>(url: string, data?: unknown) {
  return unwrap<T>(await request.delete(url, { data }));
}

export function login(username: string, password: string, flag = 1) {
  return legacyPost<any>('/manage/api/v1/login', { username, password, flag });
}

export function getCurrentUser() {
  return legacyGet<any>('/manage/api/v1/users/current');
}

export function getWorkspaces() {
  return legacyGet<any[]>('/manage/api/v1/workspaces');
}

export function getDevices(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any[]>(`/manage/api/v1/devices/${workspaceId}/devices`);
}

export function getDeviceTopology(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any>(`/manage/api/v1/devices/${workspaceId}/topology`);
}

export function getDeviceHms(workspaceId = getLegacyWorkspaceId(), page = 1, pageSize = 50) {
  return legacyGet<LegacyPage>(`/manage/api/v1/devices/${workspaceId}/devices/hms`, { page, page_size: pageSize });
}

export function getMapContext(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any>(`/map/api/v1/workspaces/${workspaceId}/context`);
}

export function getMapDeviceStatus(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any[]>(`/map/api/v1/workspaces/${workspaceId}/device-status`);
}

export function getMapFlightAreas(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any[]>(`/map/api/v1/workspaces/${workspaceId}/flight-areas`);
}

export function getMapElementGroups(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any[]>(`/map/api/v1/workspaces/${workspaceId}/element-groups`);
}

export function createMapGroupElement(workspaceId: string, groupId: string, body: unknown) {
  return legacyPost<any>(`/map/api/v1/workspaces/${workspaceId}/element-groups/${groupId}/elements`, body);
}

export function deleteMapElement(workspaceId: string, elementId: string) {
  return legacyDelete<any>(`/map/api/v1/workspaces/${workspaceId}/elements/${elementId}`);
}

export function getWaylineContext(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any>(`/wayline/api/v1/workspaces/${workspaceId}/mission-context`);
}

export function getWaylines(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any>(`/wayline/api/v1/workspaces/${workspaceId}/waylines`);
}

export function getWaylineJobs(workspaceId = getLegacyWorkspaceId(), page = 1, pageSize = 50) {
  return legacyGet<LegacyPage>(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks`, { page, page_size: pageSize });
}

export function getWaylineJobInfo(workspaceId: string, jobId: string) {
  return legacyGet<any>(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks/${jobId}`);
}

export function cancelWaylineJobs(workspaceId: string, jobIds: string[]) {
  return legacyDelete<any>(`/wayline/api/v1/workspaces/${workspaceId}/jobs`, { job_id: jobIds.join(',') });
}

export function setWaylineMediaHighestPriority(workspaceId: string, jobId: string) {
  return legacyPost<any>(`/wayline/api/v1/workspaces/${workspaceId}/jobs/${jobId}/media-highest`);
}

export function previewFlightTask(workspaceId: string, body: unknown) {
  return legacyPost<any>(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks/preview`, body);
}

export function createFlightTask(workspaceId: string, body: unknown) {
  return legacyPost<any>(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks`, body);
}

export function executeFlightTask(workspaceId: string, body: unknown) {
  const jobId = String((body as any)?.job_id ?? (body as any)?.jobId ?? (body as any)?.flight_id ?? (body as any)?.flightId ?? '').trim();
  return legacyPost<any>(`/wayline/api/v1/workspaces/${workspaceId}/flight-tasks/${jobId}/execute`, body);
}

export function createWaylineDraft(name: string, body: unknown) {
  return legacyPost<any>('/sys/api/v1/common/createWayline', body, { name });
}

export function buildWaylineKmz(waylineId: string, body: unknown) {
  return legacyPost<any>('/sys/api/v1/common/buildKmz', body, { waylineId });
}

export function updateWaylineDraft(waylineId: string, body: unknown) {
  return legacyPost<any>('/sys/api/v1/common/updateWayline', body, { waylineId });
}

export function uploadWaylineFile(workspaceId: string, file: FormData) {
  return legacyPost<any>(`/wayline/api/v1/workspaces/${workspaceId}/waylines/file/upload`, file);
}

export function getKmzContent(workspaceId: string, waylineId: string) {
  return legacyGet<any>('/sys/api/v1/common/getKmzContent', { workspaceId, waylineId });
}

export function getFileKmz(workspaceId: string, waylineId: string) {
  return legacyGet<any>('/sys/api/v1/common/getFileKmz', { workspaceId, waylineId });
}

export function uploadCommonFile(file: FormData) {
  return legacyPost<any>('/sys/api/v1/common/uploadFile', file);
}

export function getDwWaylineFiles(params: Record<string, unknown> = {}, page = 1, pageSize = 50) {
  return legacyGet<LegacyPage>('/dw/api/v1/waylineFile', { ...params, page, page_size: pageSize });
}

export function getDwWayline(params: Record<string, unknown> = {}) {
  return legacyGet<any>('/dw/api/v1/waylineFile/getDWWayline', params);
}

export function getDwWaylinePoints(params: Record<string, unknown> = {}) {
  return legacyGet<any>('/dw/api/v1/waylineFile/getWaylinePointDTOList', params);
}

export function generateDwWayline(params: Record<string, unknown> = {}, type?: string) {
  return legacyGet<any>('/dw/api/v1/waylineFile/generateWayline', type ? { ...params, type } : params);
}

export function generateDbWayline(params: Record<string, unknown> = {}) {
  return legacyGet<any>('/dw/api/v1/waylineFile/generateDBWayline', params);
}

export function generateAppJob(params: Record<string, unknown> = {}) {
  return legacyGet<any>('/dw/api/v1/waylineFile/generateAppJob', params);
}

export function importDwKmzFile(file: File, fields: Record<string, unknown> = {}, range = 15) {
  const form = new FormData();
  form.append('file', file);
  form.append('range', String(range));
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      form.append(key, String(value));
    }
  });
  return legacyPost<any>('/dw/api/v1/importWayline/importDWKmzFile', form);
}

export function sendControl(deviceSn: string, command: string, body: Record<string, unknown> = {}) {
  return legacyPost<any>(`/control/api/v1/devices/${deviceSn}/jobs/${command}`, body);
}

export function grabFlightAuthority(deviceSn: string) {
  return legacyPost<any>(`/control/api/v1/devices/${deviceSn}/authority/flight`);
}

export function grabPayloadAuthority(deviceSn: string, body: Record<string, unknown> = {}) {
  return legacyPost<any>(`/control/api/v1/devices/${deviceSn}/authority/payload`, body);
}

export function sendPayloadCommand(deviceSn: string, body: Record<string, unknown>) {
  return legacyPost<any>(`/control/api/v1/devices/${deviceSn}/payload/commands`, body);
}

export function drcConnect(workspaceId: string, body: Record<string, unknown>) {
  return legacyPost<any>(`/control/api/v1/workspaces/${workspaceId}/drc/connect`, body);
}

export function drcEnter(workspaceId: string, body: Record<string, unknown>) {
  return legacyPost<any>(`/control/api/v1/workspaces/${workspaceId}/drc/enter`, body);
}

export function drcExit(workspaceId: string, body: Record<string, unknown>) {
  return legacyPost<any>(`/control/api/v1/workspaces/${workspaceId}/drc/exit`, body);
}

export function getControlRecords() {
  return legacyGet<any[]>('/control/api/v1/devices/publish/records');
}

export function getLiveCapacity(workspaceId = getLegacyWorkspaceId()) {
  return legacyGet<any[]>('/manage/api/v1/live/capacity', { workspace_id: workspaceId });
}

export function startLiveStream(body: Record<string, unknown>) {
  return legacyPost<any>('/manage/api/v1/live/streams/start', body);
}

export function stopLiveStream(body: Record<string, unknown>) {
  return legacyPost<any>('/manage/api/v1/live/streams/stop', body);
}

export function startLiveDevice(workspaceId: string, deviceSn: string, urlType = 0, quality = 2) {
  return legacyGet<any>(`/manage/api/v1/live/${workspaceId}/streams/start/${deviceSn}`, { urlType, quality });
}

export function refreshLiveDevice(workspaceId: string, deviceSn: string, urlType = 0, quality = 2) {
  return legacyGet<any>(`/manage/api/v1/live/${workspaceId}/streams/refresh/${deviceSn}`, { urlType, quality });
}

