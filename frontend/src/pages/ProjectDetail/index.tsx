import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BrainCircuit,
  Camera,
  CheckCircle2,
  ChevronRight,
  FileText,
  Layers3,
  MapPin,
  Plane,
  RadioTower,
  Route,
  Send,
  ShieldAlert,
  Video,
} from 'lucide-react';
import Layout from '@/components/Layout';
import {
  listAiResults,
  listBusinessIssues,
  listBusinessMedia,
  listBusinessProjects,
  listBusinessReports,
  type AiResult,
  type BusinessIssue,
  type BusinessMedia,
  type BusinessProject,
  type BusinessReport,
  type RiskLevel,
} from '@/api/business';

interface DroneEntry {
  id: string;
  deviceId: string;
  name: string;
  dock: string;
  status: '作业中' | '在线' | '离线';
  battery: number;
  task: string;
}

const FALLBACK_PROJECTS: BusinessProject[] = [
  {
    projectId: 'wuhuang',
    province: '湖北',
    city: '武汉',
    name: '武黄改扩建项目',
    section: 'LM-01 标',
    mileage: 'K4+200 - K9+600',
    progress: 86,
    riskLevel: 'MEDIUM',
    droneCount: 2,
    issueCount: 8,
    highRiskCount: 1,
    closedRate: 76,
  },
  {
    projectId: 'mayangbei',
    province: '湖北',
    city: '黄冈',
    name: '麻阳北高速项目',
    section: 'TJ-02 标',
    mileage: 'K10+800 - K12+300',
    progress: 78,
    riskLevel: 'HIGH',
    droneCount: 3,
    issueCount: 14,
    highRiskCount: 4,
    closedRate: 67,
  },
];

const riskMeta: Record<RiskLevel, { label: string; tone: string; dot: string }> = {
  HIGH: { label: '重点风险', tone: 'border-red-danger/35 bg-red-danger/10 text-red-danger', dot: 'bg-red-danger' },
  MEDIUM: { label: '持续跟踪', tone: 'border-amber-alert/35 bg-amber-alert/10 text-amber-alert', dot: 'bg-amber-alert' },
  LOW: { label: '正常推进', tone: 'border-teal-primary/35 bg-teal-primary/10 text-teal-primary', dot: 'bg-teal-primary' },
};

const deviceIds = ['dock3-aircraft-01', 'dock3-aircraft-02'];

const buildDrones = (project: BusinessProject): DroneEntry[] =>
  Array.from({ length: Math.max(1, project.droneCount) }, (_, index) => {
    const isWorking = index === 0 && project.riskLevel !== 'LOW';
    const isOffline = index > 2 && index % 4 === 0;
    return {
      id: `${project.projectId}-drone-${index + 1}`,
      deviceId: deviceIds[index % deviceIds.length],
      name: `${project.name}-${index + 1}号无人机`,
      dock: `${project.section} ${index + 1}号机场`,
      status: isOffline ? '离线' : isWorking ? '作业中' : '在线',
      battery: isOffline ? 0 : Math.max(42, 91 - index * 9),
      task: isWorking ? `${project.mileage} 巡检执行中` : '待命',
    };
  });

const statusClass = (status: DroneEntry['status']) => {
  if (status === '作业中') return 'border-cyan-info/30 bg-cyan-info/10 text-cyan-info';
  if (status === '在线') return 'border-teal-primary/30 bg-teal-primary/10 text-teal-primary';
  return 'border-red-danger/30 bg-red-danger/10 text-red-danger';
};

const formatTime = (value?: number) => {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

export const ProjectDetail: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedProjectId = searchParams.get('projectId');
  const [projects, setProjects] = useState<BusinessProject[]>(FALLBACK_PROJECTS);
  const [aiResults, setAiResults] = useState<AiResult[]>([]);
  const [issues, setIssues] = useState<BusinessIssue[]>([]);
  const [media, setMedia] = useState<BusinessMedia[]>([]);
  const [reports, setReports] = useState<BusinessReport[]>([]);
  const [selectedWorkPoint, setSelectedWorkPoint] = useState('主线巡检');
  const [dataSource, setDataSource] = useState<'backend' | 'fallback'>('fallback');

  useEffect(() => {
    let cancelled = false;
    listBusinessProjects()
      .then((result) => {
        if (cancelled) return;
        if (result.data.length > 0) {
          setProjects(result.data);
          setDataSource('backend');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setProjects(FALLBACK_PROJECTS);
        setDataSource('fallback');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const project = useMemo(() => {
    return projects.find((item) => item.projectId === requestedProjectId) ?? projects[0];
  }, [projects, requestedProjectId]);

  useEffect(() => {
    if (!project) return;
    if (requestedProjectId === project.projectId) return;
    const next = new URLSearchParams(searchParams);
    next.set('projectId', project.projectId);
    setSearchParams(next, { replace: true });
  }, [project, requestedProjectId, searchParams, setSearchParams]);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    Promise.all([
      listAiResults(project.projectId),
      listBusinessIssues(project.projectId),
      listBusinessMedia(project.projectId),
      listBusinessReports(project.projectId),
    ])
      .then(([aiResult, issueResult, mediaResult, reportResult]) => {
        if (cancelled) return;
        setAiResults(aiResult.data);
        setIssues(issueResult.data);
        setMedia(mediaResult.data);
        setReports(reportResult.data);
      })
      .catch(() => {
        if (cancelled) return;
        setAiResults([]);
        setIssues([]);
        setMedia([]);
        setReports([]);
      });
    return () => {
      cancelled = true;
    };
  }, [project]);

  if (!project) {
    return (
      <Layout>
        <div className="flex h-[calc(100dvh-44px)] items-center justify-center bg-bg-primary text-text-secondary">
          暂无可访问项目
        </div>
      </Layout>
    );
  }

  const drones = buildDrones(project);
  const onlineDrones = drones.filter((item) => item.status !== '离线');
  const workingDrones = drones.filter((item) => item.status === '作业中');
  const projectQuery = `projectId=${project.projectId}`;
  const firstDrone = onlineDrones[0] ?? drones[0];
  const workPoints = [
    { name: '主线巡检', desc: project.mileage, risk: project.highRiskCount },
    { name: '边坡/桥隧', desc: `${project.section} 重点工点`, risk: Math.max(0, project.highRiskCount - 1) },
    { name: '拌合站/料场', desc: '材料堆放与车辆通行', risk: project.riskLevel === 'HIGH' ? 2 : 1 },
  ];
  const latestReport = reports[0];
  const latestMedia = media.slice(0, 4);
  const openIssues = issues.filter((item) => item.status !== 'CLOSED');

  return (
    <Layout>
      <div className="min-h-[calc(100dvh-44px)] overflow-y-auto bg-bg-primary text-text-primary">
        <div className="mx-auto max-w-[1800px] p-3">
          <header className="mb-3 rounded-lg border border-border-default bg-bg-panel p-3">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  <Link to={`/?${projectQuery}`} className="inline-flex items-center gap-1 rounded-md border border-border-default bg-bg-surface px-2 py-1 text-text-secondary hover:bg-bg-hover hover:text-text-primary">
                    <ArrowLeft className="h-3.5 w-3.5" />
                    返回态势感知
                  </Link>
                  <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 ${riskMeta[project.riskLevel].tone}`}>
                    <span className={`h-2 w-2 rounded-full ${riskMeta[project.riskLevel].dot}`} />
                    {riskMeta[project.riskLevel].label}
                  </span>
                  <span className="text-text-muted">数据源：{dataSource === 'backend' ? 'Java 后端' : '演示数据'}</span>
                </div>
                <h1 className="truncate text-xl font-semibold text-text-primary">{project.name}</h1>
                <div className="mt-1 text-xs text-text-secondary">
                  {project.province}{project.city} · {project.section} · {project.mileage}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <div className="rounded-lg border border-border-default bg-bg-surface/60 p-2">
                  <div className="text-[10px] text-text-muted">进度</div>
                  <div className="mt-1 font-hud text-lg text-text-primary">{project.progress}%</div>
                </div>
                <div className="rounded-lg border border-teal-primary/25 bg-teal-primary/10 p-2">
                  <div className="text-[10px] text-text-muted">无人机在线</div>
                  <div className="mt-1 font-hud text-lg text-teal-primary">{onlineDrones.length}/{drones.length}</div>
                </div>
                <div className="rounded-lg border border-cyan-info/25 bg-cyan-info/10 p-2">
                  <div className="text-[10px] text-text-muted">作业中</div>
                  <div className="mt-1 font-hud text-lg text-cyan-info">{workingDrones.length}</div>
                </div>
                <div className="rounded-lg border border-amber-alert/25 bg-amber-alert/10 p-2">
                  <div className="text-[10px] text-text-muted">AI结果</div>
                  <div className="mt-1 font-hud text-lg text-amber-alert">{aiResults.length || project.issueCount}</div>
                </div>
                <div className="rounded-lg border border-red-danger/25 bg-red-danger/10 p-2">
                  <div className="text-[10px] text-text-muted">待处理问题</div>
                  <div className="mt-1 font-hud text-lg text-red-danger">{openIssues.length || project.highRiskCount}</div>
                </div>
              </div>
            </div>
          </header>

          <main className="grid grid-cols-1 gap-3 xl:grid-cols-[280px_minmax(0,1fr)_390px]">
            <aside className="rounded-lg border border-border-default bg-bg-panel p-3">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-text-primary">项目层级</div>
                  <div className="mt-0.5 text-[10px] text-text-muted">先选项目，再选标段/工点</div>
                </div>
                <Layers3 className="h-4 w-4 text-teal-primary" />
              </div>

              <select
                value={project.projectId}
                onChange={(event) => {
                  const next = new URLSearchParams(searchParams);
                  next.set('projectId', event.target.value);
                  setSearchParams(next);
                }}
                className="mb-3 h-9 w-full rounded-md border border-border-default bg-bg-surface px-2 text-xs text-text-primary focus:border-teal-primary focus:outline-none"
              >
                {projects.map((item) => (
                  <option key={item.projectId} value={item.projectId}>
                    {item.province} / {item.city} / {item.name}
                  </option>
                ))}
              </select>

              <div className="mb-3 rounded-lg border border-border-default bg-bg-surface/50 p-2.5">
                <div className="text-[10px] text-text-muted">当前标段</div>
                <div className="mt-1 text-sm font-medium text-text-primary">{project.section}</div>
                <div className="mt-1 text-[11px] text-text-secondary">{project.mileage}</div>
              </div>

              <div className="space-y-2">
                {workPoints.map((point) => (
                  <button
                    key={point.name}
                    type="button"
                    onClick={() => setSelectedWorkPoint(point.name)}
                    className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                      selectedWorkPoint === point.name
                        ? 'border-teal-primary/40 bg-teal-primary/10'
                        : 'border-border-default bg-bg-surface/50 hover:bg-bg-hover'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-text-primary">{point.name}</span>
                      <span className={point.risk > 0 ? 'font-hud text-xs text-red-danger' : 'font-hud text-xs text-teal-primary'}>
                        {point.risk}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-text-muted">{point.desc}</div>
                  </button>
                ))}
              </div>
            </aside>

            <section className="space-y-3">
              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-text-primary">当前工点工作流</div>
                    <div className="mt-0.5 text-[10px] text-text-muted">{selectedWorkPoint} · 采集、分析、闭环、报告</div>
                  </div>
                  <MapPin className="h-4 w-4 text-teal-primary" />
                </div>

                <div className="grid grid-cols-1 gap-2 lg:grid-cols-4">
                  <Link to={`/plans?${projectQuery}&action=create&workPoint=${encodeURIComponent(selectedWorkPoint)}`} className="rounded-lg border border-border-default bg-bg-surface/55 p-3 hover:border-teal-primary/35 hover:bg-teal-primary/10">
                    <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md bg-teal-primary/12 text-teal-primary">
                      <Send className="h-4 w-4" />
                    </div>
                    <div className="text-sm font-medium text-text-primary">采集任务</div>
                    <div className="mt-1 text-[11px] leading-5 text-text-secondary">新建巡检任务，绑定标段、工点、无人机和航线。</div>
                  </Link>
                  <Link to={`/monitor?${projectQuery}`} className="rounded-lg border border-cyan-info/25 bg-cyan-info/10 p-3 hover:bg-cyan-info/15">
                    <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md bg-cyan-info/12 text-cyan-info">
                      <Video className="h-4 w-4" />
                    </div>
                    <div className="text-sm font-medium text-text-primary">实时监控 / YOLO</div>
                    <div className="mt-1 text-[11px] leading-5 text-text-secondary">进入无人机视角，启动实时识别并复核结果。</div>
                  </Link>
                  <Link to={`/media?${projectQuery}`} className="rounded-lg border border-border-default bg-bg-surface/55 p-3 hover:border-amber-alert/35 hover:bg-amber-alert/10">
                    <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md bg-amber-alert/12 text-amber-alert">
                      <Camera className="h-4 w-4" />
                    </div>
                    <div className="text-sm font-medium text-text-primary">数据资产</div>
                    <div className="mt-1 text-[11px] leading-5 text-text-secondary">查看图片、视频、AI证据和历史数据归档。</div>
                  </Link>
                  <Link to={`/reports?${projectQuery}&action=generate`} className="rounded-lg border border-border-default bg-bg-surface/55 p-3 hover:border-purple-400/35 hover:bg-purple-400/10">
                    <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md bg-purple-400/12 text-purple-300">
                      <BrainCircuit className="h-4 w-4" />
                    </div>
                    <div className="text-sm font-medium text-text-primary">大模型报告</div>
                    <div className="mt-1 text-[11px] leading-5 text-text-secondary">按模板汇总任务、视频、YOLO结果和整改记录。</div>
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                      <ShieldAlert className="h-4 w-4 text-red-danger" />
                      风险与问题
                    </div>
                    <Link to={`/media?${projectQuery}&eventType=annotated`} className="text-[10px] text-teal-primary hover:underline">
                      进入整改
                    </Link>
                  </div>
                  <div className="space-y-2">
                    {(openIssues.length > 0 ? openIssues.slice(0, 4) : [
                      { issueId: 'demo-1', title: `${selectedWorkPoint} 高风险问题待确认`, location: project.mileage, owner: '项目总监', overdueDays: project.highRiskCount, status: 'OPEN' },
                      { issueId: 'demo-2', title: 'AI 证据待专业监理复核', location: project.section, owner: '专业监理', overdueDays: 0, status: 'REVIEW' },
                    ] as Partial<BusinessIssue>[]).map((issue) => (
                      <Link
                        key={issue.issueId}
                        to={`/media?${projectQuery}&eventType=annotated`}
                        className="flex items-center justify-between gap-3 rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 hover:bg-bg-hover"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-text-primary">{issue.title}</div>
                          <div className="mt-0.5 truncate text-[10px] text-text-muted">{issue.location} · {issue.owner}</div>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                      <BarChart3 className="h-4 w-4 text-amber-alert" />
                      数据与报告
                    </div>
                    <Link to={`/reports?${projectQuery}`} className="text-[10px] text-teal-primary hover:underline">
                      报告资料
                    </Link>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                      <div className="text-[10px] text-text-muted">媒体数据</div>
                      <div className="mt-1 font-hud text-lg text-text-primary">{media.length}</div>
                    </div>
                    <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                      <div className="text-[10px] text-text-muted">报告</div>
                      <div className="mt-1 font-hud text-lg text-cyan-info">{reports.length}</div>
                    </div>
                    <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                      <div className="text-[10px] text-text-muted">闭环率</div>
                      <div className="mt-1 font-hud text-lg text-teal-primary">{project.closedRate}%</div>
                    </div>
                  </div>
                  <div className="mt-3 rounded-md border border-border-default bg-bg-surface/50 px-3 py-2">
                    <div className="text-xs font-medium text-text-primary">{latestReport?.title ?? '暂无最新报告'}</div>
                    <div className="mt-1 text-[10px] text-text-muted">
                      {latestReport ? `${latestReport.type} · ${formatTime(latestReport.createdAt)}` : '可从大模型报告入口生成初稿'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <FileText className="h-4 w-4 text-cyan-info" />
                    最近采集数据
                  </div>
                  <Link to={`/media?${projectQuery}`} className="text-[10px] text-teal-primary hover:underline">
                    全部数据
                  </Link>
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
                  {(latestMedia.length > 0 ? latestMedia : [
                    { mediaId: 'media-demo-1', mediaType: 'VIDEO', location: project.mileage, taskName: '无人机巡检视频', aiSummary: '待识别', createdAt: Date.now() },
                    { mediaId: 'media-demo-2', mediaType: 'PHOTO', location: project.section, taskName: '现场取证照片', aiSummary: 'AI结果待复核', createdAt: Date.now() - 3600000 },
                  ] as Partial<BusinessMedia>[]).map((item) => (
                    <Link
                      key={item.mediaId}
                      to={`/media?${projectQuery}`}
                      className="rounded-md border border-border-default bg-bg-surface/50 p-2 hover:bg-bg-hover"
                    >
                      <div className="mb-2 flex aspect-video items-center justify-center rounded bg-bg-primary text-text-muted">
                        {item.mediaType === 'VIDEO' ? <Video className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
                      </div>
                      <div className="truncate text-[11px] font-medium text-text-primary">{item.taskName}</div>
                      <div className="mt-0.5 truncate text-[10px] text-text-muted">{item.location} · {item.aiSummary}</div>
                    </Link>
                  ))}
                </div>
              </div>
            </section>

            <aside className="space-y-3">
              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-text-primary">无人机部署</div>
                    <div className="mt-0.5 text-[10px] text-text-muted">选择具体设备后进入视频或飞控</div>
                  </div>
                  <Plane className="h-4 w-4 text-teal-primary" />
                </div>
                <div className="mb-3 grid grid-cols-3 gap-2">
                  <div className="rounded-md border border-border-default bg-bg-surface/55 p-2 text-center">
                    <div className="font-hud text-lg text-text-primary">{drones.length}</div>
                    <div className="text-[9px] text-text-muted">部署</div>
                  </div>
                  <div className="rounded-md border border-teal-primary/25 bg-teal-primary/10 p-2 text-center">
                    <div className="font-hud text-lg text-teal-primary">{onlineDrones.length}</div>
                    <div className="text-[9px] text-text-muted">在线</div>
                  </div>
                  <div className="rounded-md border border-cyan-info/25 bg-cyan-info/10 p-2 text-center">
                    <div className="font-hud text-lg text-cyan-info">{workingDrones.length}</div>
                    <div className="text-[9px] text-text-muted">作业</div>
                  </div>
                </div>

                <div className="space-y-2">
                  {drones.slice(0, 6).map((drone) => (
                    <div key={drone.id} className="rounded-lg border border-border-default bg-bg-surface/50 p-2.5">
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-text-primary">{drone.name}</div>
                          <div className="mt-0.5 truncate text-[10px] text-text-muted">{drone.dock}</div>
                        </div>
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] ${statusClass(drone.status)}`}>
                          {drone.status}
                        </span>
                      </div>
                      <div className="mb-2 flex items-center justify-between text-[10px] text-text-secondary">
                        <span>电量 {drone.battery}%</span>
                        <span className="truncate">{drone.task}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <Link to={`/video?${projectQuery}&deviceId=${drone.deviceId}`} className="flex h-7 items-center justify-center gap-1 rounded border border-cyan-info/25 bg-cyan-info/10 text-[10px] text-cyan-info hover:bg-cyan-info/15">
                          <Video className="h-3 w-3" />
                          视频
                        </Link>
                        <Link to={`/flight?${projectQuery}&deviceId=${drone.deviceId}&mode=control`} className="flex h-7 items-center justify-center gap-1 rounded border border-teal-primary/25 bg-teal-primary/10 text-[10px] text-teal-primary hover:bg-teal-primary/15">
                          <RadioTower className="h-3 w-3" />
                          飞控
                        </Link>
                        <Link to={`/device?${projectQuery}&deviceId=${drone.id}`} className="flex h-7 items-center justify-center gap-1 rounded border border-border-default bg-bg-panel text-[10px] text-text-secondary hover:bg-bg-hover hover:text-text-primary">
                          <Plane className="h-3 w-3" />
                          台账
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-text-primary">
                  <Route className="h-4 w-4 text-teal-primary" />
                  下一步动作
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <Link to={`/mission?${projectQuery}`} className="flex items-center justify-between rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 text-xs text-text-primary hover:bg-bg-hover">
                    维护 DJI/WPML 航线
                    <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
                  </Link>
                  <Link to={`/metering?${projectQuery}`} className="flex items-center justify-between rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 text-xs text-text-primary hover:bg-bg-hover">
                    新建三维测量任务
                    <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
                  </Link>
                  <Link to={`/reports?${projectQuery}&action=generate`} className="flex items-center justify-between rounded-md border border-purple-400/25 bg-purple-400/10 px-3 py-2 text-xs text-purple-200 hover:bg-purple-400/15">
                    大模型分析并生成报告
                    <ChevronRight className="h-3.5 w-3.5 text-purple-200" />
                  </Link>
                </div>
              </div>
            </aside>
          </main>
        </div>
      </div>
    </Layout>
  );
};
