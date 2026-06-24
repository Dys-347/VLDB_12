import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { useSearchParams } from 'react-router';
import { ChevronRight, MapPin } from 'lucide-react';
import Layout from '@/components/Layout';
import CesiumMap, { type CesiumMapPoint } from '@/components/CesiumMap';
import { useAuthSession } from '@/components/AuthSessionContext';
import {
  getDashboardSummary,
  listBusinessProjects,
  type BusinessProject,
  type DashboardSummary,
  type RiskLevel,
} from '@/api/business';

type ProjectStatus = 'high' | 'watch' | 'normal';
type DroneStatus = 'online' | 'busy' | 'offline';

interface DroneUnit {
  id: string;
  name: string;
  model: string;
  status: DroneStatus;
  dock: string;
  battery: number;
  stream: boolean;
  task: string;
}

interface ProjectPoint {
  id: string;
  name: string;
  province: string;
  city: string;
  section: string;
  mileage: string;
  progress: number;
  inspectRate: number;
  issues: number;
  highRisk: number;
  reports: number;
  closedRate: number;
  status: ProjectStatus;
  lng: number;
  lat: number;
  summary: string;
  risks: string[];
  drones: DroneUnit[];
}

const FALLBACK_PROJECTS: ProjectPoint[] = [
  {
    id: 'mayangbei',
    name: '麻阳北高速项目',
    province: '湖北',
    city: '黄冈',
    section: 'TJ-02 标',
    mileage: 'K10+800 - K12+300',
    progress: 78,
    inspectRate: 84,
    issues: 14,
    highRisk: 4,
    reports: 2,
    closedRate: 67,
    status: 'high',
    lng: 114.88,
    lat: 30.45,
    summary: '高风险集中在边坡施工区，临边防护、材料堆放和人员穿戴问题需要总监办优先复查。',
    risks: ['临边防护不足', '材料堆放不规范', '人员穿戴识别异常'],
    drones: [
      { id: 'may-d01', name: '麻阳北 1 号机', model: 'Matrice 4D', status: 'busy', dock: 'TJ-02 边坡机巢', battery: 68, stream: true, task: 'K11+200 边坡安全巡检' },
      { id: 'may-d02', name: '麻阳北 2 号机', model: 'Matrice 4D', status: 'online', dock: 'TJ-02 拌合站机巢', battery: 92, stream: true, task: '待命' },
      { id: 'may-d03', name: '麻阳北 3 号机', model: 'Mavic 3E', status: 'offline', dock: 'TJ-02 移动作业箱', battery: 0, stream: false, task: '检修' },
    ],
  },
  {
    id: 'wuhuang',
    name: '武黄改扩建项目',
    province: '湖北',
    city: '武汉',
    section: 'LM-01 标',
    mileage: 'K4+200 - K9+600',
    progress: 86,
    inspectRate: 91,
    issues: 8,
    highRisk: 1,
    reports: 1,
    closedRate: 76,
    status: 'watch',
    lng: 114.38,
    lat: 30.58,
    summary: '总体推进正常，拌合站车辆进出和材料堆场秩序需要安全监理持续关注。',
    risks: ['车辆进出频次异常', '材料堆场秩序待复查'],
    drones: [
      { id: 'wh-d01', name: '武黄 1 号机', model: 'Matrice 4D', status: 'online', dock: 'LM-01 路面机巢', battery: 84, stream: true, task: '待命' },
      { id: 'wh-d02', name: '武黄 2 号机', model: 'Mavic 3E', status: 'busy', dock: '拌合站移动箱', battery: 57, stream: true, task: '材料堆场复核' },
    ],
  },
  {
    id: 'edong',
    name: '鄂东桥隧巡检项目',
    province: '湖北',
    city: '鄂州',
    section: 'QL-03 标',
    mileage: 'K22+140 桥下作业区',
    progress: 69,
    inspectRate: 73,
    issues: 9,
    highRisk: 2,
    reports: 1,
    closedRate: 58,
    status: 'watch',
    lng: 114.89,
    lat: 30.39,
    summary: '桥下作业区 AI 识别结果较多，需专业监理完成复核后进入整改闭环。',
    risks: ['桥下作业区防护不足', '机械作业区人员靠近'],
    drones: [
      { id: 'ed-d01', name: '鄂东 1 号机', model: 'Matrice 4D', status: 'busy', dock: 'QL-03 桥隧机巢', battery: 61, stream: true, task: '桥下作业区巡检' },
      { id: 'ed-d02', name: '鄂东 2 号机', model: 'Mavic 3T', status: 'online', dock: 'QL-03 备用机巢', battery: 88, stream: false, task: '待命' },
    ],
  },
  {
    id: 'hane',
    name: '汉鄂高速养护项目',
    province: '湖北',
    city: '武汉',
    section: 'YH-01 标',
    mileage: 'K0+000 - K18+500',
    progress: 91,
    inspectRate: 95,
    issues: 5,
    highRisk: 0,
    reports: 1,
    closedRate: 88,
    status: 'normal',
    lng: 114.46,
    lat: 30.52,
    summary: '巡检覆盖稳定，问题闭环率较高，本周可作为正常项目持续跟踪。',
    risks: ['局部标线磨损待复核'],
    drones: [
      { id: 'he-d01', name: '汉鄂 1 号机', model: 'Matrice 4D', status: 'online', dock: 'YH-01 养护机巢', battery: 96, stream: true, task: '待命' },
    ],
  },
  {
    id: 'jingyi',
    name: '荆宜高速监理项目',
    province: '湖北',
    city: '荆州',
    section: 'JL-04 标',
    mileage: 'K42+000 - K58+200',
    progress: 64,
    inspectRate: 70,
    issues: 11,
    highRisk: 3,
    reports: 0,
    closedRate: 52,
    status: 'high',
    lng: 112.24,
    lat: 30.34,
    summary: '进度和整改闭环均偏低，建议领导关注项目负责人后续处理安排。',
    risks: ['整改超期', '进度偏差', '报告未形成'],
    drones: [
      { id: 'jy-d01', name: '荆宜 1 号机', model: 'Matrice 4D', status: 'busy', dock: 'JL-04 总监办机巢', battery: 49, stream: true, task: 'K49+800 进度核查' },
      { id: 'jy-d02', name: '荆宜 2 号机', model: 'Mavic 3E', status: 'online', dock: 'JL-04 移动作业箱', battery: 77, stream: false, task: '待命' },
    ],
  },
  {
    id: 'yichang',
    name: '宜昌山区通道项目',
    province: '湖北',
    city: '宜昌',
    section: 'SD-01 标',
    mileage: 'K3+400 - K16+900',
    progress: 72,
    inspectRate: 79,
    issues: 7,
    highRisk: 1,
    reports: 1,
    closedRate: 69,
    status: 'watch',
    lng: 111.29,
    lat: 30.70,
    summary: '山区桥隧比例高，雨后边坡和隧道洞口需要增加无人机复巡频次。',
    risks: ['雨后边坡复巡', '隧道洞口排水复核'],
    drones: [
      { id: 'yc-d01', name: '宜昌 1 号机', model: 'Matrice 4D', status: 'online', dock: 'SD-01 山区机巢', battery: 81, stream: true, task: '待命' },
      { id: 'yc-d02', name: '宜昌 2 号机', model: 'Mavic 3T', status: 'offline', dock: '隧道洞口移动箱', battery: 0, stream: false, task: '维护' },
    ],
  },
];

const fallbackById = FALLBACK_PROJECTS.reduce<Record<string, ProjectPoint>>((acc, project) => {
  acc[project.id] = project;
  return acc;
}, {});

const defaultCoords: Record<string, { lng: number; lat: number }> = {
  mayangbei: { lng: 114.88, lat: 30.45 },
  wuhuang: { lng: 114.38, lat: 30.58 },
  edong: { lng: 114.89, lat: 30.39 },
  jingyi: { lng: 112.24, lat: 30.34 },
};

const riskToStatus = (level: RiskLevel): ProjectStatus => {
  if (level === 'HIGH') return 'high';
  if (level === 'MEDIUM') return 'watch';
  return 'normal';
};

const riskLabel = (level: RiskLevel) => {
  if (level === 'HIGH') return '重点风险项目';
  if (level === 'MEDIUM') return '持续跟踪项目';
  return '正常推进项目';
};

const buildDrones = (project: BusinessProject): DroneUnit[] => {
  const fallback = fallbackById[project.projectId]?.drones;
  if (fallback?.length === project.droneCount) return fallback;

  return Array.from({ length: project.droneCount }, (_, index) => ({
    id: `${project.projectId}-d${index + 1}`,
    name: `${project.name} ${index + 1}号机`,
    model: index % 3 === 2 ? 'Mavic 3E' : 'Matrice 4D',
    status: index === 0 && project.riskLevel !== 'LOW' ? 'busy' : 'online',
    dock: `${project.section} 设备点`,
    battery: Math.max(45, 92 - index * 11),
    stream: index < 2,
    task: index === 0 ? `${project.mileage} 巡检待命` : '待命',
  }));
};

const businessProjectToPoint = (project: BusinessProject): ProjectPoint => {
  const fallback = fallbackById[project.projectId];
  const coord = defaultCoords[project.projectId] ?? fallback ?? { lng: 112 + Math.random() * 8, lat: 28 + Math.random() * 5 };

  return {
    id: project.projectId,
    name: project.name,
    province: project.province,
    city: project.city,
    section: project.section,
    mileage: project.mileage,
    progress: project.progress,
    inspectRate: Math.min(99, Math.max(project.progress, project.progress + 6)),
    issues: project.issueCount,
    highRisk: project.highRiskCount,
    reports: fallback?.reports ?? Math.max(1, Math.ceil(project.issueCount / 8)),
    closedRate: project.closedRate,
    status: riskToStatus(project.riskLevel),
    lng: coord.lng,
    lat: coord.lat,
    summary:
      fallback?.summary ??
      `${project.name}当前为${riskLabel(project.riskLevel)}，进度${project.progress}%，未闭环问题${project.issueCount}项，高风险${project.highRiskCount}项。`,
    risks:
      fallback?.risks ??
      [
        `${project.section} ${project.mileage} 现场巡检复核`,
        project.highRiskCount > 0 ? `高风险问题${project.highRiskCount}项待处理` : '保持常规巡检频次',
      ],
    drones: buildDrones(project),
  };
};

const statusMeta: Record<ProjectStatus, { label: string; dot: string; ring: string; panel: string; text: string }> = {
  high: {
    label: '重点关注',
    dot: 'bg-red-danger',
    ring: 'ring-red-danger/35',
    panel: 'border-red-danger/35 bg-red-danger/10',
    text: 'text-red-danger',
  },
  watch: {
    label: '持续跟踪',
    dot: 'bg-amber-alert',
    ring: 'ring-amber-alert/35',
    panel: 'border-amber-alert/35 bg-amber-alert/10',
    text: 'text-amber-alert',
  },
  normal: {
    label: '正常推进',
    dot: 'bg-teal-primary',
    ring: 'ring-teal-primary/35',
    panel: 'border-teal-primary/35 bg-teal-primary/10',
    text: 'text-teal-primary',
  },
};

const SELECTED_PROJECT_STORAGE_KEY = 'wrj:selectedProjectId';

function readStoredProjectId() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(SELECTED_PROJECT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredProjectId(projectId: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (projectId) {
      window.localStorage.setItem(SELECTED_PROJECT_STORAGE_KEY, projectId);
    } else {
      window.localStorage.removeItem(SELECTED_PROJECT_STORAGE_KEY);
    }
  } catch {
    // 浏览器禁用本地存储时，只保留当前页面状态。
  }
}

function allowedProjectIds(permissionProjects?: string[]) {
  return new Set((permissionProjects ?? []).map((item) => String(item ?? '').trim()).filter(Boolean));
}

function filterProjectsByScope(projects: ProjectPoint[], allowedIds: Set<string>) {
  if (allowedIds.size === 0) {
    return projects;
  }
  return projects.filter((project) => allowedIds.has(project.id));
}

function CesiumProjectMap({
  projects,
  selected,
  onSelect,
}: {
  projects: ProjectPoint[];
  selected: ProjectPoint;
  onSelect: (projectId: string) => void;
}) {
  const points = useMemo<CesiumMapPoint[]>(() => {
    return projects.map((project) => ({
      id: project.id,
      name: project.name,
      longitude: project.lng,
      latitude: project.lat,
      height: 0,
      color: project.status === 'high' ? '#FF3B30' : project.status === 'watch' ? '#FFB800' : '#00C9A7',
      raw: project,
    }));
  }, [projects]);

  const focus = { longitude: selected.lng, latitude: selected.lat, height: 360000 };

  return (
    <div className="relative h-full min-h-[560px] w-full">
      <CesiumMap
        className="h-full min-h-[560px] w-full"
        points={points}
        focus={focus}
        recenterKey={selected.id}
        onEntityClick={(payload) => {
          const project = payload as ProjectPoint | null;
          if (project?.id) onSelect(project.id);
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(0,201,167,0.05),rgba(8,10,14,0.36)_68%)]" />
      <div className="pointer-events-none absolute bottom-4 left-4 rounded-md border border-border-default bg-bg-panel/82 px-3 py-2 text-[10px] text-text-secondary backdrop-blur">
        Cesium 卫星底图 · 项目点选联动 · 航线/飞控共用地图内核
      </div>
    </div>
  );
}
function ProjectLayerCard({
  projects,
  selectedId,
  onSelect,
}: {
  projects: ProjectPoint[];
  selectedId: string | null;
  onSelect: (projectId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeProvince, setActiveProvince] = useState<string | null>(null);
  const groups = useMemo(() => {
    return projects.reduce<Record<string, Record<string, ProjectPoint[]>>>((acc, project) => {
      if (!acc[project.province]) acc[project.province] = {};
      acc[project.province][project.city] = acc[project.province][project.city]
        ? [...acc[project.province][project.city], project]
        : [project];
      return acc;
    }, {});
  }, [projects]);
  const highRiskCount = projects.reduce((sum, project) => sum + project.highRisk, 0);
  const selectedProject = projects.find((project) => project.id === selectedId) ?? null;
  const provinceEntries = Object.entries(groups);
  const visibleCities = activeProvince ? groups[activeProvince] ?? {} : {};

  return (
    <div className="absolute left-4 top-4 z-30 w-[320px] max-w-[calc(100%-2rem)] rounded-lg border border-white/55 bg-white/72 shadow-2xl shadow-black/20 backdrop-blur-md">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-teal-primary" />
            <span className="text-sm font-semibold text-slate-950">{selectedProject?.name ?? projects[0]?.name ?? "项目"}</span>
          </div>
          <div className="mt-1 truncate text-[11px] text-slate-700">
            {selectedProject ? `${selectedProject.province}${selectedProject.city} · ${selectedProject.section}` : `${provinceEntries.length} 个省 · ${projects.length} 个项目`} · 高风险 {highRiskCount} 项
            {selectedProject ? ` · 当前 ${selectedProject.province}${selectedProject.city}` : ''}
          </div>
        </div>
        <ChevronRight className={`h-4 w-4 shrink-0 text-slate-700 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>

      {open && (
        <div className="max-h-[390px] overflow-y-auto border-t border-slate-900/10 px-3 pb-3 pt-2">
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {provinceEntries.map(([province, provinceCities]) => {
              const provinceProjects = Object.values(provinceCities).flat();
              const provinceHighRisk = provinceProjects.reduce((sum, project) => sum + project.highRisk, 0);
              return (
                <button
                  key={province}
                  type="button"
                  onClick={() => setActiveProvince(province)}
                  className={`shrink-0 rounded-md border px-2.5 py-1.5 text-xs ${
                    activeProvince === province
                      ? 'border-teal-primary/40 bg-teal-primary/12 text-teal-700'
                      : 'border-slate-900/10 bg-white/70 text-slate-700 hover:bg-white/85 hover:text-slate-950'
                  }`}
                >
                  {province}
                  <span className="ml-1 text-[10px] text-slate-700">{provinceProjects.length}</span>
                  {provinceHighRisk > 0 && <span className="ml-1 text-[10px] text-red-danger">{provinceHighRisk}</span>}
                </button>
              );
            })}
          </div>

          {activeProvince ? (
            <div className="space-y-2">
              {Object.entries(visibleCities).map(([city, cityProjects]) => (
                <div key={city} className="rounded-md border border-slate-900/10 bg-white/55">
                  <div className="flex items-center justify-between border-b border-slate-900/10 px-2.5 py-1.5">
                    <span className="text-[11px] font-medium text-slate-950">{city}</span>
                    <span className="text-[10px] text-slate-700">{cityProjects.length} 个项目</span>
                  </div>
                  <div className="p-1.5">
                    {cityProjects.map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => {
                          onSelect(project.id);
                          setOpen(false);
                        }}
                        className={`mb-1 flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left last:mb-0 ${
                          project.id === selectedId
                            ? 'bg-teal-primary/12 text-slate-950 ring-1 ring-teal-primary/35'
                            : 'text-slate-800 hover:bg-white/75 hover:text-slate-950'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium">{project.name}</div>
                          <div className="mt-0.5 truncate text-[10px] text-slate-700">{project.section} · {project.mileage}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${statusMeta[project.status].dot}`} />
                          <span className="font-hud text-xs text-red-danger">{project.highRisk}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-slate-900/10 bg-white/55 px-3 py-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="font-hud text-base text-slate-950">{projects.length}</div>
                  <div className="text-[9px] text-slate-700">项目</div>
                </div>
                <div>
                  <div className="font-hud text-base text-amber-alert">{projects.reduce((sum, project) => sum + project.issues, 0)}</div>
                  <div className="text-[9px] text-slate-700">AI问题</div>
                </div>
                <div>
                  <div className="font-hud text-base text-red-danger">{highRiskCount}</div>
                  <div className="text-[9px] text-slate-700">高风险</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type TimeRange = 'week' | 'month' | 'half' | 'year';

const RANGE_OPTIONS: Array<{ value: TimeRange; label: string; points: number }> = [
  { value: 'week', label: '本周', points: 7 },
  { value: 'month', label: '本月', points: 10 },
  { value: 'half', label: '半年', points: 6 },
  { value: 'year', label: '一年', points: 12 },
];

function EChart({ option, className }: { option: EChartsOption; className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    chartRef.current = echarts.init(containerRef.current, undefined, { renderer: 'canvas' });
    const resize = () => chartRef.current?.resize();
    const observer = new ResizeObserver(resize);
    observer.observe(containerRef.current);
    window.addEventListener('resize', resize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, true);
  }, [option]);

  return <div ref={containerRef} className={className} />;
}

function buildDateLabels(range: TimeRange) {
  if (range === 'week') return ['24', '25', '26', '27', '28', '29', '30'];
  if (range === 'month') return ['1', '4', '7', '10', '13', '16', '19', '22', '25', '28'];
  if (range === 'half') return ['1月', '2月', '3月', '4月', '5月', '6月'];
  return ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
}

function chartCardTitle(title: string, subtitle: string) {
  return (
    <div className="mb-2 flex items-start justify-between gap-2">
      <div>
        <div className="text-xs font-semibold text-text-primary">{title}</div>
        <div className="mt-0.5 text-[10px] text-text-muted">{subtitle}</div>
      </div>
    </div>
  );
}

function SituationChartPanel({
  projects,
  selected,
}: {
  projects: ProjectPoint[];
  selected: ProjectPoint;
}) {
  const [range, setRange] = useState<TimeRange>('month');
  const rangeMeta = RANGE_OPTIONS.find((option) => option.value === range) ?? RANGE_OPTIONS[1];
  const scopeProjects = [selected];
  const labels = buildDateLabels(range);
  const scopeName = selected.name;
  const totalDrones = Math.max(1, scopeProjects.reduce((sum, project) => sum + project.drones.length, 0));
  const onlineDrones = scopeProjects.reduce(
    (sum, project) => sum + project.drones.filter((drone) => drone.status !== 'offline').length,
    0
  );
  const offlineDrones = Math.max(0, totalDrones - onlineDrones);
  const avgInspectRate = Math.round(
    scopeProjects.reduce((sum, project) => sum + project.inspectRate, 0) / Math.max(1, scopeProjects.length)
  );

  const plannedTasks = labels.map((_, index) => {
    const base = scopeProjects.reduce((sum, project) => sum + Math.max(1, Math.ceil(project.progress / 18)), 0);
    return Math.max(1, Math.round(base * (0.75 + ((index % 4) + 1) * 0.16)));
  });
  const manualTasks = labels.map((_, index) => {
    const base = scopeProjects.reduce((sum, project) => sum + Math.max(1, Math.ceil(project.drones.length / 2)), 0);
    return Math.max(0, Math.round(base * (0.55 + (index % 3) * 0.2)));
  });
  const aiClues = labels.map((_, index) => {
    const base = selected.highRisk + 1;
    return Math.max(0, Math.round(base * (0.55 + ((index + 1) % 5) * 0.18)));
  });
  const events = labels.map((_, index) => {
    const base = selected.issues + 2;
    return Math.max(1, Math.round(base * (0.62 + (index % 4) * 0.14)));
  });
  const dockProjects = scopeProjects;
  const dockNames = dockProjects.map((project) => project.name.replace('项目', ''));
  const dockOnline = dockProjects.map((project) => project.drones.filter((drone) => drone.status !== 'offline').length);
  const dockOffline = dockProjects.map((project) => project.drones.filter((drone) => drone.status === 'offline').length);
  const covered = Math.min(100, Math.max(0, avgInspectRate));

  const axisLabel = { color: '#8b9bb4', fontSize: 10 };
  const axisLine = { lineStyle: { color: 'rgba(148, 163, 184, 0.28)' } };
  const splitLine = { lineStyle: { color: 'rgba(148, 163, 184, 0.12)' } };

  const flightOption: EChartsOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0, textStyle: { color: '#9aa8bb', fontSize: 10 }, itemWidth: 8, itemHeight: 8 },
    grid: { top: 32, right: 8, bottom: 22, left: 28 },
    xAxis: { type: 'category', data: labels, axisLabel, axisLine, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel, axisLine: { show: false }, splitLine },
    series: [
      {
        name: '计划任务',
        type: 'bar',
        barWidth: 8,
        data: plannedTasks,
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#00d2ff' },
            { offset: 1, color: '#2274ff' },
          ]),
        },
      },
      {
        name: '手飞任务',
        type: 'bar',
        barWidth: 8,
        data: manualTasks,
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#ffd166' },
            { offset: 1, color: '#ff8a00' },
          ]),
        },
      },
    ],
  };

  const eventOption: EChartsOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0, textStyle: { color: '#9aa8bb', fontSize: 10 }, itemWidth: 14, itemHeight: 8 },
    grid: { top: 32, right: 8, bottom: 22, left: 28 },
    xAxis: { type: 'category', data: labels, axisLabel, axisLine, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel, axisLine: { show: false }, splitLine },
    series: [
      {
        name: 'AI线索',
        type: 'line',
        smooth: true,
        symbolSize: 5,
        data: aiClues,
        lineStyle: { color: '#00d2ff', width: 2 },
        itemStyle: { color: '#00d2ff' },
        areaStyle: { color: 'rgba(0, 210, 255, 0.12)' },
      },
      {
        name: '巡检事件',
        type: 'line',
        smooth: true,
        symbolSize: 5,
        data: events,
        lineStyle: { color: '#ffb800', width: 2 },
        itemStyle: { color: '#ffb800' },
        areaStyle: { color: 'rgba(255, 184, 0, 0.10)' },
      },
    ],
  };

  const dockOption: EChartsOption = {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { top: 0, right: 0, textStyle: { color: '#9aa8bb', fontSize: 10 }, itemWidth: 8, itemHeight: 8 },
    grid: { top: 30, right: 12, bottom: 12, left: 68 },
    xAxis: { type: 'value', axisLabel, axisLine: { show: false }, splitLine },
    yAxis: { type: 'category', data: dockNames, axisLabel: { ...axisLabel, width: 58, overflow: 'truncate' }, axisLine, axisTick: { show: false } },
    series: [
      { name: '在线机场', type: 'bar', stack: 'dock', data: dockOnline, itemStyle: { color: '#00c9a7', borderRadius: [0, 4, 4, 0] } },
      { name: '离线机场', type: 'bar', stack: 'dock', data: dockOffline, itemStyle: { color: '#ff4d4f', borderRadius: [0, 4, 4, 0] } },
    ],
  };

  const coverageOption: EChartsOption = {
    backgroundColor: 'transparent',
    title: {
      text: `${covered}%`,
      subtext: '覆盖率',
      left: 'center',
      top: '37%',
      textStyle: { color: '#e8f1ff', fontSize: 22, fontFamily: 'DIN Alternate, sans-serif' },
      subtextStyle: { color: '#8b9bb4', fontSize: 10 },
    },
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie',
        radius: ['62%', '82%'],
        center: ['50%', '52%'],
        avoidLabelOverlap: true,
        label: { show: false },
        data: [
          { value: covered, name: '已覆盖', itemStyle: { color: '#00c9a7' } },
          { value: 100 - covered, name: '未覆盖', itemStyle: { color: 'rgba(148, 163, 184, 0.18)' } },
        ],
      },
    ],
  };

  return (
    <>
      <div className="rounded-lg border border-border-default bg-bg-panel/88 p-3 shadow-xl shadow-black/20 backdrop-blur">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] text-text-muted">态势图表</div>
            <div className="mt-1 truncate text-sm font-semibold text-text-primary">{scopeName}</div>
            <div className="mt-1 text-[10px] text-text-muted">
              在线机场 {onlineDrones} · 离线机场 {offlineDrones} · 待报告 {selected.reports}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setRange(option.value)}
              className={`h-7 rounded-md border text-[10px] transition-colors ${
                range === option.value
                  ? 'border-teal-primary/40 bg-teal-primary/12 text-teal-primary'
                  : 'border-border-default bg-bg-surface/55 text-text-secondary hover:bg-bg-hover hover:text-text-primary'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-border-default bg-bg-panel/88 p-3 shadow-xl shadow-black/20 backdrop-blur">
        {chartCardTitle('飞行总览', '计划任务 vs 手飞任务')}
        <EChart option={flightOption} className="h-[178px] w-full" />
      </div>

      <div className="rounded-lg border border-border-default bg-bg-panel/88 p-3 shadow-xl shadow-black/20 backdrop-blur">
        {chartCardTitle('巡检事件', 'AI线索与巡检事件趋势')}
        <EChart option={eventOption} className="h-[178px] w-full" />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <div className="rounded-lg border border-border-default bg-bg-panel/88 p-3 shadow-xl shadow-black/20 backdrop-blur">
          {chartCardTitle('机场在线', '在线/离线机场分布')}
          <EChart option={dockOption} className="h-[158px] w-full" />
        </div>
        <div className="rounded-lg border border-border-default bg-bg-panel/88 p-3 shadow-xl shadow-black/20 backdrop-blur">
          {chartCardTitle('覆盖面积', '按巡检覆盖率折算')}
          <EChart option={coverageOption} className="h-[158px] w-full" />
        </div>
      </div>
    </>
  );
}
export const SituationAwareness: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { permission } = useAuthSession();
  const projectIdFromUrl = searchParams.get('projectId');
  const [selectedId, setSelectedId] = useState<string | null>(() => projectIdFromUrl ?? readStoredProjectId());
  const allowedIds = useMemo(() => allowedProjectIds(permission.accessibleProjects), [permission.accessibleProjects]);
  const scopedFallbackProjects = useMemo(() => filterProjectsByScope(FALLBACK_PROJECTS, allowedIds), [allowedIds]);
  const fallbackProjectPoints = useMemo(
    () => (allowedIds.size > 0 ? scopedFallbackProjects : FALLBACK_PROJECTS),
    [allowedIds, scopedFallbackProjects],
  );
  const [projectPoints, setProjectPoints] = useState<ProjectPoint[]>(fallbackProjectPoints);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [dataSource, setDataSource] = useState<'backend' | 'fallback'>('fallback');
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const selected = projectPoints.find((project) => project.id === selectedId) ?? projectPoints[0];

  const handleProjectSelect = useCallback((projectId: string) => {
    if (allowedIds.size > 0 && !allowedIds.has(projectId)) {
      return;
    }
    setSelectedId(projectId);
    writeStoredProjectId(projectId);
    const nextParams = new URLSearchParams(window.location.search);
    nextParams.set('projectId', projectId);
    setSearchParams(nextParams, { replace: true });
  }, [allowedIds, setSearchParams]);


  useEffect(() => {
    let cancelled = false;
    Promise.all([listBusinessProjects(), getDashboardSummary()])
      .then(([projectsResult, summaryResult]) => {
        if (cancelled) return;
        const nextProjects = filterProjectsByScope(projectsResult.data.map(businessProjectToPoint), allowedIds);
        if (nextProjects.length > 0) {
          setProjectPoints(nextProjects);
          setSummary(summaryResult.data);
          setDataSource('backend');
        } else {
          setProjectPoints(fallbackProjectPoints);
          setSummary(null);
          setDataSource('fallback');
        }
        setProjectsLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setProjectPoints(fallbackProjectPoints);
        setSummary(null);
        setDataSource('fallback');
        setProjectsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [allowedIds, fallbackProjectPoints]);

  useEffect(() => {
    if (projectIdFromUrl && allowedIds.size > 0 && !allowedIds.has(projectIdFromUrl)) {
      const fallbackProjectId = projectPoints[0]?.id ?? null;
      setSelectedId(fallbackProjectId);
      writeStoredProjectId(fallbackProjectId);
      const nextParams = new URLSearchParams(searchParams);
      if (fallbackProjectId) {
        nextParams.set('projectId', fallbackProjectId);
      } else {
        nextParams.delete('projectId');
      }
      setSearchParams(nextParams, { replace: true });
      return;
    }
    if (projectIdFromUrl && projectIdFromUrl !== selectedId && projectPoints.some((project) => project.id === projectIdFromUrl)) {
      setSelectedId(projectIdFromUrl);
      writeStoredProjectId(projectIdFromUrl);
    }
  }, [allowedIds, projectIdFromUrl, projectPoints, searchParams, selectedId, setSearchParams]);

  useEffect(() => {
    if (projectIdFromUrl || selectedId) return;
    const storedProjectId = readStoredProjectId();
    if (storedProjectId
      && projectPoints.some((project) => project.id === storedProjectId)
      && (allowedIds.size === 0 || allowedIds.has(storedProjectId))) {
      setSelectedId(storedProjectId);
      return;
    }
    if (projectPoints[0]) {
      setSelectedId(projectPoints[0].id);
      writeStoredProjectId(projectPoints[0].id);
    }
  }, [allowedIds, projectIdFromUrl, projectPoints, selectedId]);

  useEffect(() => {
    if (!projectsLoaded) return;
    if (!selectedId) {
      if (projectPoints[0]) {
        setSelectedId(projectPoints[0].id);
        writeStoredProjectId(projectPoints[0].id);
      }
      return;
    }
    if (projectPoints.some((project) => project.id === selectedId)) return;
    const fallbackProjectId = projectPoints[0]?.id ?? null;
    setSelectedId(fallbackProjectId);
    writeStoredProjectId(fallbackProjectId);
    if (projectIdFromUrl === selectedId) {
      const nextParams = new URLSearchParams(searchParams);
      if (fallbackProjectId) {
        nextParams.set('projectId', fallbackProjectId);
      } else {
        nextParams.delete('projectId');
      }
      setSearchParams(nextParams, { replace: true });
    }
  }, [projectIdFromUrl, projectPoints, projectsLoaded, searchParams, selectedId, setSearchParams]);


  return (
    <Layout>
      <div className="h-[calc(100dvh-44px)] overflow-y-auto overscroll-contain bg-bg-primary text-text-primary">
        <div className="mx-auto flex min-h-full max-w-[1800px] flex-col p-3">
          <header className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-[11px] text-teal-primary">
                <MapPin className="h-4 w-4" />
                全国项目巡检与监理业务平台
              </div>
              <h1 className="mt-1 text-xl font-semibold text-text-primary">项目数智巡检态势感知</h1>
            </div>
          </header>

          <main className="grid flex-1 grid-cols-1 gap-3 xl:grid-cols-[1fr_380px]">
            <section className="relative min-h-[560px] overflow-hidden rounded-lg border border-border-default bg-bg-panel">
              <ProjectLayerCard projects={projectPoints} selectedId={selectedId} onSelect={handleProjectSelect} />

              <div className="absolute right-4 top-4 z-20 flex gap-2 rounded-lg border border-border-default bg-bg-panel/90 px-3 py-2 backdrop-blur">
                {(['high', 'watch', 'normal'] as ProjectStatus[]).map((status) => (
                  <div key={status} className="flex items-center gap-1.5 text-[10px] text-text-secondary">
                    <span className={`h-2 w-2 rounded-full ${statusMeta[status].dot}`} />
                    {statusMeta[status].label}
                  </div>
                ))}
              </div>

              <CesiumProjectMap projects={projectPoints} selected={selected} onSelect={handleProjectSelect} />
            </section>

            <aside className="grid content-start gap-3 rounded-lg border border-border-default bg-bg-panel/55 p-3 backdrop-blur">
              <SituationChartPanel
                projects={projectPoints}
                selected={selected}
              />
            </aside>
          </main>
          <div className="mt-2 text-right text-[10px] text-text-muted">
            数据源：{dataSource === 'backend' ? 'Java 后端 /business' : '本地演示数据'}
          </div>
        </div>
      </div>
    </Layout>
  );
};
