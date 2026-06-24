import request from './request';

export type RiskLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface BusinessProject {
  projectId: string;
  province: string;
  city: string;
  name: string;
  section: string;
  mileage: string;
  progress: number;
  riskLevel: RiskLevel;
  droneCount: number;
  issueCount: number;
  highRiskCount: number;
  closedRate: number;
}

export interface DashboardSummary {
  projectCount: number;
  aiResultCount: number;
  openIssueCount: number;
  pendingReportCount: number;
  avgClosedRate: number;
  riskProjects: BusinessProject[];
  largeModelSummary: string;
}

export interface BusinessMedia {
  mediaId: string;
  projectId: string;
  projectName: string;
  mediaType: 'PHOTO' | 'VIDEO' | 'PANORAMA';
  location: string;
  taskName: string;
  annotated: boolean;
  aiSummary: string;
  createdAt: number;
}

export interface AiResult {
  aiId: string;
  mediaId: string;
  projectId: string;
  category: string;
  type: string;
  riskLevel: RiskLevel;
  confidence: number;
  reviewStatus: string;
  createdAt: number;
}

export interface BusinessIssue {
  issueId: string;
  projectId: string;
  title: string;
  riskLevel: RiskLevel;
  status: string;
  owner: string;
  location: string;
  overdueDays: number;
  createdAt: number;
  updatedAt?: number;
}

export interface BusinessReport {
  reportId: string;
  projectId: string;
  title: string;
  type: string;
  status: string;
  issueCount: number;
  highRiskCount: number;
  aiResultCount?: number;
  summary?: string;
  createdAt: number;
}

export interface BusinessResponse<T> {
  code: number;
  message: string;
  data: T;
}

export const listBusinessProjects = () =>
  request.get('/business/projects') as Promise<BusinessResponse<BusinessProject[]>>;

export const getBusinessProject = (projectId: string) =>
  request.get(`/business/projects/${projectId}`) as Promise<BusinessResponse<BusinessProject>>;

export const getDashboardSummary = () =>
  request.get('/business/dashboard/summary') as Promise<BusinessResponse<DashboardSummary>>;

export const listBusinessMedia = (projectId?: string) =>
  request.get('/business/media', { params: projectId ? { projectId } : undefined }) as Promise<BusinessResponse<BusinessMedia[]>>;

export const listAiResults = (projectId?: string) =>
  request.get('/business/ai-results', { params: projectId ? { projectId } : undefined }) as Promise<BusinessResponse<AiResult[]>>;

export const confirmAiResult = (aiId: string) =>
  request.post(`/business/ai-results/${aiId}/confirm`) as Promise<BusinessResponse<AiResult>>;

export const listBusinessIssues = (projectId?: string) =>
  request.get('/business/issues', { params: projectId ? { projectId } : undefined }) as Promise<BusinessResponse<BusinessIssue[]>>;

export const createBusinessIssue = (payload: Partial<BusinessIssue>) =>
  request.post('/business/issues', payload) as Promise<BusinessResponse<BusinessIssue>>;

export const updateBusinessIssueStatus = (issueId: string, status: string) =>
  request.post(`/business/issues/${issueId}/status`, { status }) as Promise<BusinessResponse<BusinessIssue>>;

export const listBusinessReports = (projectId?: string) =>
  request.get('/business/reports', { params: projectId ? { projectId } : undefined }) as Promise<BusinessResponse<BusinessReport[]>>;

export const generateBusinessReport = (projectId: string) =>
  request.post('/business/reports/generate', { projectId }) as Promise<BusinessResponse<BusinessReport>>;
