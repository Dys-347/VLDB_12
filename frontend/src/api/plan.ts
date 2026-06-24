import {
  addFlightTasks,
  cancelFlightTasks,
  createFlightTask,
  executeFlightTask,
  getFlightTask,
  listFlightTaskLogs,
  listFlightTasks,
  previewFlightTask,
  updateFlightTask,
  type FlightTaskPayload,
  type FlightTaskRecord,
  type PageData,
} from './wayline';

export type FlightPlanRecord = FlightTaskRecord;
export type FlightPlanPayload = FlightTaskPayload;
export type FlightPlanPage = PageData<FlightPlanRecord>;

export interface FlightPlanScheduleQuery {
  page?: number;
  pageSize?: number;
  workspaceId?: string;
  deviceSn?: string;
  status?: string;
  startTime?: string | number;
  endTime?: string | number;
}

export const listFlightPlans = (query: FlightPlanScheduleQuery = {}) =>
  listFlightTasks(query.workspaceId, query.page ?? 1, query.pageSize ?? 50);

export const getFlightPlan = (planId: string, workspaceId?: string) =>
  getFlightTask(planId, workspaceId);

export const previewFlightPlan = (payload: FlightPlanPayload, workspaceId?: string) =>
  previewFlightTask(payload, workspaceId);

export const createFlightPlan = (payload: FlightPlanPayload, workspaceId?: string) =>
  createFlightTask(payload, workspaceId);

export const executeFlightPlan = (payload: FlightPlanPayload, workspaceId?: string) =>
  executeFlightTask(payload, workspaceId);

export const createAndExecuteFlightPlan = (payload: FlightPlanPayload, workspaceId?: string) =>
  createFlightTask({ ...payload, execute: true }, workspaceId);

export const cancelFlightPlans = (planIds: string[], workspaceId?: string) =>
  cancelFlightTasks(planIds, workspaceId);

export const updateFlightPlan = (planId: string, payload: Partial<FlightPlanPayload>, workspaceId?: string) =>
  updateFlightTask(planId, payload, workspaceId);

export const listFlightPlanLogs = (planId: string) =>
  listFlightTaskLogs(planId);

export const appendFlightPlanTasks = (payload: FlightPlanPayload, workspaceId?: string) =>
  addFlightTasks(payload, workspaceId);
