import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Battery,
  BrainCircuit,
  Camera,
  CheckCircle2,
  ChevronRight,
  X,
  Clock,
  FileText,
  MapPin,
  Plane,
  RadioTower,
  Route,
  Send,
  ShieldAlert,
  Video,
  Wifi,
} from "lucide-react";
import Layout from "@/components/Layout";
import {
  listAiResults,
  listBusinessIssues,
  listBusinessProjects,
  type AiResult,
  type BusinessIssue,
  type BusinessProject,
  type RiskLevel,
} from "@/api/business";

interface MonitorDrone {
  id: string;
  deviceId: string;
  name: string;
  dock: string;
  workPoint: string;
  status: "IN_FLIGHT" | "READY" | "CHARGING" | "OFFLINE" | "WARNING";
  battery: number;
  altitude: number;
  speed: number;
  stream: boolean;
  mission: string;
  x: number;
  y: number;
}

const FALLBACK_PROJECTS: BusinessProject[] = [
  {
    projectId: "wuhuang",
    province: "湖北",
    city: "武汉",
    name: "武黄改扩建项目",
    section: "WH-01标",
    mileage: "K20+000-K36+200",
    progress: 64,
    riskLevel: "MEDIUM",
    droneCount: 2,
    issueCount: 11,
    highRiskCount: 2,
    closedRate: 81,
  },
  {
    projectId: "mayangbei",
    province: "湖北",
    city: "黄冈",
    name: "麻阳北高速项目",
    section: "TJ-02标",
    mileage: "K10+200-K20+500",
    progress: 78,
    riskLevel: "HIGH",
    droneCount: 3,
    issueCount: 18,
    highRiskCount: 5,
    closedRate: 72,
  },
];

const riskMeta: Record<RiskLevel, { label: string; className: string; dot: string }> = {
  HIGH: { label: "重点风险", className: "border-red-danger/35 bg-red-danger/10 text-red-danger", dot: "bg-red-danger" },
  MEDIUM: { label: "持续跟踪", className: "border-amber-alert/35 bg-amber-alert/10 text-amber-alert", dot: "bg-amber-alert" },
  LOW: { label: "正常推进", className: "border-teal-primary/35 bg-teal-primary/10 text-teal-primary", dot: "bg-teal-primary" },
};

const statusMeta: Record<MonitorDrone["status"], { label: string; className: string; dot: string }> = {
  IN_FLIGHT: { label: "飞行中", className: "border-cyan-info/35 bg-cyan-info/10 text-cyan-info", dot: "bg-cyan-info" },
  READY: { label: "待命", className: "border-teal-primary/35 bg-teal-primary/10 text-teal-primary", dot: "bg-teal-primary" },
  CHARGING: { label: "充电", className: "border-amber-alert/35 bg-amber-alert/10 text-amber-alert", dot: "bg-amber-alert" },
  WARNING: { label: "告警", className: "border-red-danger/35 bg-red-danger/10 text-red-danger", dot: "bg-red-danger" },
  OFFLINE: { label: "离线", className: "border-border-default bg-bg-surface text-text-muted", dot: "bg-text-muted" },
};

const buildDrones = (project: BusinessProject): MonitorDrone[] => {
  const count = Math.max(1, project.droneCount);
  return Array.from({ length: count }, (_, index) => {
    const status: MonitorDrone["status"] =
      index === 0 && project.riskLevel !== "LOW"
        ? "IN_FLIGHT"
        : index > 2 && index % 3 === 0
          ? "OFFLINE"
          : index === 1
            ? "READY"
            : "CHARGING";
    return {
      id: `${project.projectId}-drone-${index + 1}`,
      deviceId: index % 2 === 0 ? "dock3-aircraft-01" : "dock3-aircraft-02",
      name: `${project.name}-${index + 1}号无人机`,
      dock: `${project.section} ${index + 1}号机场`,
      workPoint: index === 0 ? project.mileage : index === 1 ? "拌合站/料场" : "桥隧/边坡",
      status,
      battery: status === "OFFLINE" ? 0 : Math.max(42, 88 - index * 12),
      altitude: status === "IN_FLIGHT" ? 80 + index * 12 : 0,
      speed: status === "IN_FLIGHT" ? 6 + index : 0,
      stream: status === "IN_FLIGHT" || status === "READY",
      mission: status === "IN_FLIGHT" ? "巡检任务执行中" : status === "READY" ? "可下发任务" : status === "CHARGING" ? "充电待机" : "离线",
      x: 18 + ((index * 23) % 68),
      y: 24 + ((index * 17) % 54),
    };
  });
};

const formatPercent = (value: number) => `${Math.round(value)}%`;

const projectMapCenters: Record<string, [number, number]> = {
  mayangbei: [115.05, 30.18],
  wuhuang: [114.45, 30.48],
  edong: [114.87, 30.38],
  jingyi: [112.25, 30.35],
};

function ProjectOperationMap({ project }: { project: BusinessProject }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const center = projectMapCenters[project.projectId] ?? [114.35, 30.55];

  useEffect(() => {
    if (!mapRef.current || !(window as any).AMap || mapInstance.current) return;

    const AMap = (window as any).AMap;
    mapInstance.current = new AMap.Map(mapRef.current, {
      zoom: 12,
      center,
      viewMode: "2D",
      mapStyle: "amap://styles/dark",
    });

    try {
      mapInstance.current.add([
        new AMap.Scale(),
        new AMap.ToolBar({ position: "RB" }),
      ]);
    } catch {
      // The real map remains usable even if optional controls fail to load.
    }

    return () => {
      try {
        mapInstance.current?.destroy();
      } catch {
        // Ignore SDK destroy failures.
      }
      mapInstance.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapInstance.current) return;
    mapInstance.current.setZoomAndCenter(12, center);
  }, [center]);

  if (!(window as any).AMap) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-bg-primary">
        <div className="rounded-lg border border-border-default bg-bg-panel/95 px-4 py-3 text-center">
          <div className="text-sm font-medium text-text-primary">高德地图 API 未加载</div>
          <div className="mt-1 text-xs text-text-muted">请检查网络或地图 Key 后刷新页面</div>
        </div>
      </div>
    );
  }

  return <div ref={mapRef} className="absolute inset-0" />;
}

export default function Monitor() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedProjectId = searchParams.get("projectId");
  const requestedDeviceId = searchParams.get("deviceId") || searchParams.get("droneId");
  const [projects, setProjects] = useState<BusinessProject[]>(FALLBACK_PROJECTS);
  const [aiResults, setAiResults] = useState<AiResult[]>([]);
  const [issues, setIssues] = useState<BusinessIssue[]>([]);
  const [selectedDroneId, setSelectedDroneId] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<"backend" | "fallback">("fallback");
  const [showDroneModal, setShowDroneModal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listBusinessProjects()
      .then((result) => {
        if (cancelled) return;
        if (result.data.length > 0) {
          setProjects(result.data);
          setDataSource("backend");
        }
      })
      .catch(() => {
        if (cancelled) return;
        setProjects(FALLBACK_PROJECTS);
        setDataSource("fallback");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const project = useMemo(
    () => projects.find((item) => item.projectId === requestedProjectId) ?? projects[0],
    [projects, requestedProjectId]
  );

  useEffect(() => {
    if (!project) return;
    if (requestedProjectId === project.projectId) return;
    const next = new URLSearchParams(searchParams);
    next.set("projectId", project.projectId);
    setSearchParams(next, { replace: true });
  }, [project, requestedProjectId, searchParams, setSearchParams]);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    Promise.all([listAiResults(project.projectId), listBusinessIssues(project.projectId)])
      .then(([aiResult, issueResult]) => {
        if (cancelled) return;
        setAiResults(aiResult.data);
        setIssues(issueResult.data);
      })
      .catch(() => {
        if (cancelled) return;
        setAiResults([]);
        setIssues([]);
      });
    return () => {
      cancelled = true;
    };
  }, [project]);

  const drones = useMemo(() => (project ? buildDrones(project) : []), [project]);

  useEffect(() => {
    if (drones.length === 0) return;
    if (requestedDeviceId) {
      const matched = drones.find((drone) => drone.deviceId === requestedDeviceId || drone.id === requestedDeviceId);
      setSelectedDroneId(matched?.id ?? drones[0].id);
      return;
    }
    setSelectedDroneId((current) => (current && drones.some((drone) => drone.id === current) ? current : drones[0].id));
  }, [drones, requestedDeviceId]);

  if (!project) {
    return (
      <Layout>
        <div className="flex h-[calc(100dvh-44px)] items-center justify-center bg-bg-primary text-text-secondary">
          暂无可监控项目
        </div>
      </Layout>
    );
  }

  const selectedDrone = drones.find((drone) => drone.id === selectedDroneId) ?? drones[0];
  const projectQuery = `projectId=${project.projectId}`;
  const onlineDrones = drones.filter((drone) => drone.status !== "OFFLINE");
  const flyingDrones = drones.filter((drone) => drone.status === "IN_FLIGHT");
  const openIssues = issues.filter((issue) => issue.status !== "CLOSED");
  const highRiskAi = aiResults.filter((item) => item.riskLevel === "HIGH");
  const monitorRows = [
    { label: "在线无人机", value: `${onlineDrones.length}/${drones.length}`, desc: "机场/无人机在线情况" },
    { label: "飞行中", value: flyingDrones.length, desc: "当前正在执行巡检" },
    { label: "YOLO结果", value: aiResults.length || project.issueCount, desc: "实时识别与历史识别" },
    { label: "待处理问题", value: openIssues.length || project.highRiskCount, desc: "需复核或整改" },
  ];

  return (
    <Layout>
      <div className="min-h-[calc(100dvh-44px)] overflow-y-auto bg-bg-primary text-text-primary">
        <div className="mx-auto max-w-[1800px] p-3">
          <header className="mb-3 rounded-lg border border-border-default bg-bg-panel p-3">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/project?${projectQuery}`}
                    className="inline-flex items-center gap-1 rounded-md border border-border-default bg-bg-surface px-2 py-1 text-xs text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    返回项目
                  </Link>
                  <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${riskMeta[project.riskLevel].className}`}>
                    <span className={`h-2 w-2 rounded-full ${riskMeta[project.riskLevel].dot}`} />
                    {riskMeta[project.riskLevel].label}
                  </span>
                  <span className="text-xs text-text-muted">数据源：{dataSource === "backend" ? "Java 后端" : "演示数据"}</span>
                </div>
                <h1 className="truncate text-xl font-semibold text-text-primary">项目监控 · {project.name}</h1>
                <div className="mt-1 text-xs text-text-secondary">
                  {project.province}{project.city} · {project.section} · {project.mileage}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {monitorRows.map((row) => (
                  <div key={row.label} className="rounded-lg border border-border-default bg-bg-surface/60 p-2.5">
                    <div className="text-[10px] text-text-muted">{row.label}</div>
                    <div className="mt-1 font-hud text-xl text-text-primary">{row.value}</div>
                    <div className="mt-1 text-[9px] text-text-muted">{row.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </header>

          <main className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_390px]">
            <section className="space-y-3">
              <div className="relative min-h-[520px] overflow-hidden rounded-lg border border-border-default bg-bg-panel">
                <ProjectOperationMap project={project} />
                <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-bg-primary/15 via-transparent to-bg-primary/35" />

                <div className="absolute left-4 top-4 z-10 rounded-lg border border-border-default bg-bg-panel/92 p-3 backdrop-blur">
                  <div className="mb-2 flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                        <MapPin className="h-4 w-4 text-teal-primary" />
                        项目无人机部署图
                      </div>
                      <div className="mt-1 text-[10px] text-text-muted">地图只显示点位；全量设备从部署总控进入</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDroneModal(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-teal-primary/30 bg-teal-primary/10 px-2.5 text-[10px] font-medium text-teal-primary hover:bg-teal-primary/15"
                    >
                      <Plane className="h-3.5 w-3.5" />
                      部署总控
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div className="rounded-md border border-border-default bg-bg-primary/60 px-2 py-1.5">
                      <div className="text-[9px] text-text-muted">部署</div>
                      <div className="font-hud text-sm text-text-primary">{drones.length}</div>
                    </div>
                    <div className="rounded-md border border-teal-primary/25 bg-teal-primary/10 px-2 py-1.5">
                      <div className="text-[9px] text-text-muted">在线</div>
                      <div className="font-hud text-sm text-teal-primary">{onlineDrones.length}</div>
                    </div>
                    <div className="rounded-md border border-cyan-info/25 bg-cyan-info/10 px-2 py-1.5">
                      <div className="text-[9px] text-text-muted">飞行</div>
                      <div className="font-hud text-sm text-cyan-info">{flyingDrones.length}</div>
                    </div>
                    <div className="rounded-md border border-amber-alert/25 bg-amber-alert/10 px-2 py-1.5">
                      <div className="text-[9px] text-text-muted">视频</div>
                      <div className="font-hud text-sm text-amber-alert">{drones.filter((drone) => drone.stream).length}</div>
                    </div>
                  </div>
                </div>

                <div className="absolute right-4 top-4 z-10 flex flex-wrap gap-2 rounded-lg border border-border-default bg-bg-panel/92 px-3 py-2 backdrop-blur">
                  {Object.entries(statusMeta).map(([status, meta]) => (
                    <div key={status} className="flex items-center gap-1.5 text-[10px] text-text-secondary">
                      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                      {meta.label}
                    </div>
                  ))}
                </div>

                <div className="absolute left-[10%] right-[10%] top-[52%] z-0 h-1 -rotate-6 rounded-full bg-teal-primary/25 shadow-[0_0_32px_rgba(0,201,167,.22)]" />
                <div className="absolute left-[18%] right-[18%] top-[48%] z-0 h-px -rotate-6 border-t border-dashed border-teal-primary/45" />
                <div className="absolute left-[20%] top-[44%] z-0 rounded-md border border-border-default bg-bg-surface/65 px-2 py-1 text-[10px] text-text-muted">
                  {project.mileage}
                </div>

                {drones.map((drone) => {
                  const selected = selectedDrone?.id === drone.id;
                  const meta = statusMeta[drone.status];
                  return (
                    <button
                      key={drone.id}
                      type="button"
                      onClick={() => setSelectedDroneId(drone.id)}
                      className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
                      style={{ left: `${drone.x}%`, top: `${drone.y}%` }}
                    >
                      <span className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 bg-bg-primary shadow-lg ${selected ? "border-teal-primary shadow-teal-primary/30" : "border-white/70"}`}>
                        {drone.status !== "OFFLINE" && (
                          <span className={`absolute inset-0 rounded-full ${meta.dot} opacity-25 animate-ping`} />
                        )}
                        <Plane className={`relative h-4 w-4 ${selected ? "text-teal-primary" : "text-white"}`} />
                      </span>
                      <span className={`rounded border px-2 py-0.5 text-[10px] shadow-lg ${selected ? "border-teal-primary/40 bg-teal-primary/10 text-teal-primary" : "border-border-default bg-bg-panel/90 text-text-secondary"}`}>
                        {drone.name.split("-").pop()}
                      </span>
                    </button>
                  );
                })}

                <div className="absolute bottom-4 left-4 right-4 z-10 grid grid-cols-1 gap-2 lg:grid-cols-3">
                  <div className="rounded-lg border border-border-default bg-bg-panel/92 p-3 backdrop-blur">
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-text-primary">
                      <Video className="h-4 w-4 text-cyan-info" />
                      当前监控
                    </div>
                    <div className="text-[11px] leading-5 text-text-secondary">
                      项目监控优先展示部署和运行态势；点击具体无人机后进入视频和飞控。
                    </div>
                  </div>
                  <div className="rounded-lg border border-border-default bg-bg-panel/92 p-3 backdrop-blur">
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-text-primary">
                      <BrainCircuit className="h-4 w-4 text-amber-alert" />
                      YOLO实时分析
                    </div>
                    <div className="text-[11px] leading-5 text-text-secondary">
                      在线视频流启动识别后，结果进入 AI 证据复核和整改闭环。
                    </div>
                  </div>
                  <div className="rounded-lg border border-border-default bg-bg-panel/92 p-3 backdrop-blur">
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-text-primary">
                      <ShieldAlert className="h-4 w-4 text-red-danger" />
                      风险处理
                    </div>
                    <div className="text-[11px] leading-5 text-text-secondary">
                      高风险 {highRiskAi.length || project.highRiskCount} 项，待处理问题 {openIssues.length || project.highRiskCount} 项。
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
                <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                      <Plane className="h-4 w-4 text-teal-primary" />
                      无人机部署总控
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDroneModal(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-teal-primary/30 bg-teal-primary/10 px-3 text-[10px] font-medium text-teal-primary hover:bg-teal-primary/15"
                    >
                      查看全部无人机
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => setShowDroneModal(true)}
                      className="rounded-lg border border-border-default bg-bg-surface/55 p-3 text-left hover:border-teal-primary/35 hover:bg-teal-primary/10"
                    >
                      <div className="text-[10px] text-text-muted">部署总数</div>
                      <div className="mt-2 font-hud text-2xl text-text-primary">{drones.length}</div>
                      <div className="mt-1 text-[10px] text-text-muted">点击查看全量清单</div>
                    </button>
                    <div className="rounded-lg border border-teal-primary/25 bg-teal-primary/10 p-3">
                      <div className="text-[10px] text-text-muted">在线设备</div>
                      <div className="mt-2 font-hud text-2xl text-teal-primary">{onlineDrones.length}</div>
                      <div className="mt-1 text-[10px] text-text-muted">可执行任务</div>
                    </div>
                    <div className="rounded-lg border border-cyan-info/25 bg-cyan-info/10 p-3">
                      <div className="text-[10px] text-text-muted">飞行中</div>
                      <div className="mt-2 font-hud text-2xl text-cyan-info">{flyingDrones.length}</div>
                      <div className="mt-1 text-[10px] text-text-muted">正在执行巡检</div>
                    </div>
                    <div className="rounded-lg border border-amber-alert/25 bg-amber-alert/10 p-3">
                      <div className="text-[10px] text-text-muted">视频在线</div>
                      <div className="mt-2 font-hud text-2xl text-amber-alert">{drones.filter((drone) => drone.stream).length}</div>
                      <div className="mt-1 text-[10px] text-text-muted">可进入视频页</div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
                    <Link
                      to={`/video?${projectQuery}&deviceId=${selectedDrone.deviceId}`}
                      className="flex h-10 items-center justify-between rounded-md border border-cyan-info/30 bg-cyan-info/10 px-3 text-xs font-medium text-cyan-info hover:bg-cyan-info/15"
                    >
                      查看当前视频
                      <Video className="h-4 w-4" />
                    </Link>
                    <Link
                      to={`/flight?${projectQuery}&deviceId=${selectedDrone.deviceId}&mode=control`}
                      className="flex h-10 items-center justify-between rounded-md border border-teal-primary/30 bg-teal-primary/10 px-3 text-xs font-medium text-teal-primary hover:bg-teal-primary/15"
                    >
                      控制当前无人机
                      <RadioTower className="h-4 w-4" />
                    </Link>
                    <Link
                      to={`/device?${projectQuery}&deviceId=${selectedDrone.id}`}
                      className="flex h-10 items-center justify-between rounded-md border border-border-default bg-bg-surface px-3 text-xs text-text-primary hover:bg-bg-hover"
                    >
                      当前设备台账
                      <Plane className="h-4 w-4 text-cyan-info" />
                    </Link>
                  </div>
                </div>

                <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <AlertTriangle className="h-4 w-4 text-amber-alert" />
                    AI 与待办
                  </div>
                  <div className="space-y-2">
                    {(aiResults.length > 0 ? aiResults.slice(0, 4) : [
                      { aiId: "demo-ai-1", type: "人员未佩戴安全帽", riskLevel: "HIGH", confidence: 0.92, reviewStatus: "待复核" },
                      { aiId: "demo-ai-2", type: "机械进入警戒区", riskLevel: "MEDIUM", confidence: 0.87, reviewStatus: "待确认" },
                    ] as Partial<AiResult>[]).map((item) => (
                      <Link
                        key={item.aiId}
                        to={`/media?${projectQuery}&eventType=annotated`}
                        className="flex items-center justify-between gap-3 rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 hover:bg-bg-hover"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-text-primary">{item.type}</div>
                          <div className="mt-0.5 text-[10px] text-text-muted">
                            置信度 {Math.round((item.confidence ?? 0.86) * 100)}% · {item.reviewStatus}
                          </div>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <aside className="space-y-3">
              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] text-text-muted">选中无人机</div>
                    <h2 className="mt-1 truncate text-base font-semibold text-text-primary">{selectedDrone?.name}</h2>
                    <div className="mt-1 truncate text-xs text-text-secondary">{selectedDrone?.dock}</div>
                  </div>
                  {selectedDrone && (
                    <span className={`shrink-0 rounded border px-2 py-1 text-[10px] ${statusMeta[selectedDrone.status].className}`}>
                      {statusMeta[selectedDrone.status].label}
                    </span>
                  )}
                </div>

                {selectedDrone && (
                  <>
                    <div className="mb-3 grid grid-cols-2 gap-2">
                      <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] text-text-muted">
                          <Battery className="h-3 w-3" />
                          电量
                        </div>
                        <div className="font-hud text-lg text-text-primary">{formatPercent(selectedDrone.battery)}</div>
                      </div>
                      <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] text-text-muted">
                          <Wifi className="h-3 w-3" />
                          视频流
                        </div>
                        <div className={selectedDrone.stream ? "font-hud text-lg text-cyan-info" : "font-hud text-lg text-text-muted"}>
                          {selectedDrone.stream ? "在线" : "无"}
                        </div>
                      </div>
                      <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] text-text-muted">
                          <Plane className="h-3 w-3" />
                          高度
                        </div>
                        <div className="font-hud text-lg text-text-primary">{selectedDrone.altitude}m</div>
                      </div>
                      <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] text-text-muted">
                          <Clock className="h-3 w-3" />
                          速度
                        </div>
                        <div className="font-hud text-lg text-text-primary">{selectedDrone.speed}m/s</div>
                      </div>
                    </div>

                    <div className="mb-3 rounded-md border border-border-default bg-bg-surface/55 px-3 py-2">
                      <div className="text-[10px] text-text-muted">当前工点/任务</div>
                      <div className="mt-1 text-xs font-medium text-text-primary">{selectedDrone.workPoint}</div>
                      <div className="mt-1 text-[11px] text-text-secondary">{selectedDrone.mission}</div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        to={`/flight?${projectQuery}&deviceId=${selectedDrone.deviceId}&mode=control`}
                        className="flex h-10 items-center justify-between rounded-md border border-teal-primary/30 bg-teal-primary/10 px-3 text-xs font-medium text-teal-primary hover:bg-teal-primary/15"
                      >
                        进入飞控
                        <RadioTower className="h-4 w-4" />
                      </Link>
                      <Link
                        to={`/video?${projectQuery}&deviceId=${selectedDrone.deviceId}`}
                        className="flex h-10 items-center justify-between rounded-md border border-cyan-info/30 bg-cyan-info/10 px-3 text-xs font-medium text-cyan-info hover:bg-cyan-info/15"
                      >
                        查看视频
                        <Video className="h-4 w-4" />
                      </Link>
                      <Link
                        to={`/plans?${projectQuery}&action=create&deviceId=${selectedDrone.deviceId}`}
                        className="flex h-10 items-center justify-between rounded-md border border-border-default bg-bg-surface px-3 text-xs font-medium text-text-primary hover:bg-bg-hover"
                      >
                        下发任务
                        <Send className="h-4 w-4 text-amber-alert" />
                      </Link>
                      <Link
                        to={`/device?${projectQuery}&deviceId=${selectedDrone.id}`}
                        className="flex h-10 items-center justify-between rounded-md border border-border-default bg-bg-surface px-3 text-xs font-medium text-text-primary hover:bg-bg-hover"
                      >
                        设备台账
                        <Plane className="h-4 w-4 text-cyan-info" />
                      </Link>
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-text-primary">
                  <CheckCircle2 className="h-4 w-4 text-teal-primary" />
                  项目操作
                </div>
                <div className="space-y-2">
                  <Link to={`/mission?${projectQuery}`} className="flex items-center justify-between rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 text-xs text-text-primary hover:bg-bg-hover">
                    航线/WPML
                    <Route className="h-4 w-4 text-teal-primary" />
                  </Link>
                  <Link to={`/media?${projectQuery}&eventType=annotated`} className="flex items-center justify-between rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 text-xs text-text-primary hover:bg-bg-hover">
                    AI证据复核
                    <Camera className="h-4 w-4 text-amber-alert" />
                  </Link>
                  <Link to={`/reports?${projectQuery}&action=generate`} className="flex items-center justify-between rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 text-xs text-text-primary hover:bg-bg-hover">
                    大模型报告
                    <FileText className="h-4 w-4 text-purple-300" />
                  </Link>
                </div>
              </div>
            </aside>
          </main>
          {showDroneModal && (
            <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
              <div className="flex max-h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-border-default bg-bg-panel shadow-2xl">
                <div className="flex items-center justify-between gap-4 border-b border-border-default px-4 py-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                      <Plane className="h-4 w-4 text-teal-primary" />
                      无人机部署总控
                    </div>
                    <div className="mt-1 text-xs text-text-muted">
                      {project.name} · 共 {drones.length} 台，在线 {onlineDrones.length} 台，飞行 {flyingDrones.length} 台
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDroneModal(false)}
                    className="rounded-md border border-border-default bg-bg-surface p-2 text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-[1.35fr_.65fr_.65fr_.65fr_.85fr_240px] border-b border-border-default bg-bg-secondary px-4 py-2 text-[10px] font-medium text-text-muted">
                  <div>无人机</div>
                  <div>状态</div>
                  <div>电量</div>
                  <div>视频</div>
                  <div>工点/任务</div>
                  <div>操作</div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {drones.map((drone) => {
                    const selected = selectedDrone?.id === drone.id;
                    return (
                      <div
                        key={drone.id}
                        className={`grid grid-cols-[1.35fr_.65fr_.65fr_.65fr_.85fr_240px] items-center gap-2 border-b border-border-default/60 px-4 py-2 text-[11px] ${
                          selected ? "bg-teal-primary/10" : "hover:bg-bg-hover"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDroneId(drone.id);
                            setShowDroneModal(false);
                          }}
                          className="min-w-0 text-left"
                        >
                          <div className="truncate font-medium text-text-primary">{drone.name}</div>
                          <div className="mt-0.5 truncate text-[10px] text-text-muted">{drone.dock}</div>
                        </button>
                        <div>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] ${statusMeta[drone.status].className}`}>
                            {statusMeta[drone.status].label}
                          </span>
                        </div>
                        <div className="font-hud text-text-primary">{drone.battery}%</div>
                        <div className={drone.stream ? "text-cyan-info" : "text-text-muted"}>{drone.stream ? "在线" : "无"}</div>
                        <div className="min-w-0">
                          <div className="truncate text-text-primary">{drone.workPoint}</div>
                          <div className="mt-0.5 truncate text-[10px] text-text-muted">{drone.mission}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/video?${projectQuery}&deviceId=${drone.deviceId}`}
                            className="inline-flex h-7 items-center gap-1 rounded border border-cyan-info/25 bg-cyan-info/10 px-2 text-[10px] text-cyan-info hover:bg-cyan-info/15"
                          >
                            <Video className="h-3 w-3" />
                            视频
                          </Link>
                          <Link
                            to={`/flight?${projectQuery}&deviceId=${drone.deviceId}&mode=control`}
                            className="inline-flex h-7 items-center gap-1 rounded border border-teal-primary/25 bg-teal-primary/10 px-2 text-[10px] text-teal-primary hover:bg-teal-primary/15"
                          >
                            <RadioTower className="h-3 w-3" />
                            飞控
                          </Link>
                          <Link
                            to={`/device?${projectQuery}&deviceId=${drone.id}`}
                            className="inline-flex h-7 items-center gap-1 rounded border border-border-default bg-bg-surface px-2 text-[10px] text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                          >
                            台账
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
