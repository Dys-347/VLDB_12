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

export interface MediaFileRecord {
  id?: string | number;
  file_id?: string;
  fileId?: string;
  media_id?: string;
  mediaId?: string;
  workspace_id?: string;
  workspaceId?: string;
  job_id?: string;
  jobId?: string;
  device_sn?: string;
  deviceSn?: string;
  name?: string;
  file_name?: string;
  fileName?: string;
  object_key?: string;
  objectKey?: string;
  url?: string;
  object_url?: string;
  objectUrl?: string;
  media_type?: string;
  mediaType?: string;
  file_type?: string;
  fileType?: string;
  create_time?: string | number;
  createTime?: string | number;
  update_time?: string | number;
  updateTime?: string | number;
  [key: string]: unknown;
}

export interface ModelFileRecord extends MediaFileRecord {
  model_id?: string;
  modelId?: string;
  model_name?: string;
  modelName?: string;
  [key: string]: unknown;
}

export interface ModelJobRecord {
  id?: string | number;
  job_id?: string;
  jobId?: string;
  workspace_id?: string;
  workspaceId?: string;
  name?: string;
  status?: string | number;
  file_id?: string;
  fileId?: string;
  [key: string]: unknown;
}

export const listMediaFiles = (workspaceId = getLegacyWorkspaceId(), page = 1, pageSize = 50) =>
  request.get(`/media/api/v1/files/${workspaceId}/files`, {
    params: { page, page_size: pageSize },
  }) as Promise<ApiResponse<PageData<MediaFileRecord>>>;

export const listMediaFilesByJob = (jobId: string, page = 1, pageSize = 50) =>
  request.get(`/media/api/v1/files/job/${jobId}/files`, {
    params: { page, page_size: pageSize },
  }) as Promise<ApiResponse<PageData<MediaFileRecord>>>;

export const listWorkspaceJobMediaFiles = (workspaceId = getLegacyWorkspaceId(), jobId?: string, page = 1, pageSize = 50) =>
  request.get(`/media/api/v1/files/${workspaceId}/job/files`, {
    params: { job_id: jobId, page, page_size: pageSize },
  }) as Promise<ApiResponse<PageData<MediaFileRecord>>>;

export const listMapMediaFiles = () =>
  request.get('/media/api/v1/files/map/files') as Promise<ApiResponse<MediaFileRecord[]>>;

export const getMediaFile = (fileId: string, workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/media/api/v1/files/${workspaceId}/file/${fileId}`) as Promise<ApiResponse<MediaFileRecord>>;

export const getMediaFileUrl = (fileId: string, workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/media/api/v1/files/${workspaceId}/file/${fileId}/url`) as Promise<ApiResponse<Record<string, unknown>>>;

export const addMediaFile = (payload: Partial<MediaFileRecord>) =>
  request.post('/media/api/v1/files/add', payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const updateMediaFile = (payload: Partial<MediaFileRecord>) =>
  request.put('/media/api/v1/files/update', payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const deleteMediaFile = (payload: Partial<MediaFileRecord>) =>
  request.delete('/media/api/v1/files/delete', { data: payload }) as Promise<ApiResponse<Record<string, unknown>>>;

export const addMediaAnalyse = (payload: Record<string, unknown>) =>
  request.post('/media/api/v1/files/analyse/add', payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const saveRecordingMedia = (payload: Partial<MediaFileRecord>) =>
  request.post('/media/api/v1/files/recording', payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const saveDpImageMedia = (payload: Partial<MediaFileRecord>) =>
  request.post('/media/api/v1/files/dp/image/save', payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const listModelFiles = (workspaceId = getLegacyWorkspaceId()) =>
  request.get(`/media/api/v1/model/${workspaceId}/files`) as Promise<ApiResponse<ModelFileRecord[]>>;

export const listModelJobs = (params: Record<string, unknown> = {}) =>
  request.get('/media/api/v1/model/job', { params }) as Promise<ApiResponse<PageData<ModelJobRecord>>>;

export const createModelJob = (payload: Partial<ModelJobRecord>) =>
  request.post('/media/api/v1/model/job', payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const updateModelJob = (payload: Partial<ModelJobRecord>) =>
  request.put('/media/api/v1/model/job', payload) as Promise<ApiResponse<Record<string, unknown>>>;

export const deleteModelJob = (payload: Partial<ModelJobRecord>) =>
  request.delete('/media/api/v1/model/job', { data: payload }) as Promise<ApiResponse<Record<string, unknown>>>;
