import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  Activity,
  AlertTriangle,
  Box,
  ChevronRight,
  CircleDot,
  Crosshair,
  Database,
  Eye,
  Layers,
  LocateFixed,
  MapPin,
  Plane,
  Radio,
  RefreshCw,
  Route,
  Ruler,
  Search,
  ShieldCheck,
  UploadCloud,
  Video,
} from 'lucide-react';
import Layout from '@/components/Layout';
import CesiumMap, { type CesiumMapPoint } from '@/components/CesiumMap';
import { cn } from '@/lib/utils';
import { useAuthSession } from '@/components/AuthSessionContext';
import {
  getLegacyWorkspaceId,
  getMapContext,
  getMapDeviceStatus,
  getMapElementGroups,
  getMapFlightAreas,
} from '@/api/legacy';

type LayerId = 'project' | 'section' | 'wayline' | 'flightArea' | 'device' | 'media' | 'model';
type DeviceStatus = 'online' | 'busy' | 'offline';
type AreaStatus = 'synced' | 'pending' | 'disabled';

interface WorkPoint {
  id: string;
  name: string;
  type: string;
  mileage: string;
  desc: string;
  lng: number;
  lat: number;
  risk: number;
  media: number;
  modelReady: boolean;
}

interface MapDevice {
  id: string;
  name: string;
  sn: string;
  dock: string;
  status: DeviceStatus;
  battery: number;
  lng: number;
  lat: number;
  flightAreaStatus: string;
}

interface FlightAreaItem {
  id: string;
  name: string;
  type: string;
  status: AreaStatus;
  desc: string;
  coordinates: number[][][];
}

interface MapProject {
  id: string;
  name: string;
  section: string;
  mileage: string;
  workspaceId: string;
  center: { lng: number; lat: number; height: number };
  progress: number;
  closedRate: number;
  workPoints: WorkPoint[];
  devices: MapDevice[];
  route: CesiumMapPoint[];
  flightAreas: FlightAreaItem[];
}

const layerOptions: Array<{ id: LayerId; label: string; desc: string }> = [
  { id: 'project', label: '项目范围', desc: '项目中心、标段范围' },
  { id: 'section', label: '工点标绘', desc: '点位、桩号、KML 标记' },
  { id: 'wayline', label: '航线', desc: '巡检路线和航点' },
  { id: 'flightArea', label: '飞行安全区', desc: '禁飞/限飞/作业区' },
  { id: 'device', label: '机场与无人机', desc: '在线状态和飞控入口' },
  { id: 'media', label: '媒体/AI 点', desc: '图片、视频、识别结果' },
  { id: 'model', label: '三维模型索引', desc: '只显示索引，不自动加载模型' },
];

const fallbackGroups = [
  {
    id: 'g-section',
    name: '区域',
    elements: [
      {
        id: 'section-border',
        name: 'TJ-02 标段边界',
        resource: {
          content: {
            geometry: {
              coordinates: [
                [114.864, 30.438],
                [114.902, 30.444],
                [114.896, 30.466],
                [114.858, 30.459],
                [114.864, 30.438],
              ],
            },
          },
        },
      },
    ],
  },
  {
    id: 'g-wayline',
    name: '航线',
    elements: [
      {
        id: 'route-main',
        name: 'K10-K12 巡检航线',
        resource: {
          content: {
            geometry: {
              coordinates: [
                [114.871, 30.447],
                [114.878, 30.451],
                [114.886, 30.456],
                [114.895, 30.461],
              ],
            },
          },
        },
      },
    ],
  },
];

const projects: MapProject[] = [
  {
    id: 'mayangbei',
    name: '麻阳北高速项目',
    section: 'TJ-02 标',
    mileage: 'K10+800 - K12+300',
    workspaceId: getLegacyWorkspaceId(),
    center: { lng: 114.88, lat: 30.45, height: 2600 },
    progress: 78,
    closedRate: 67,
    workPoints: [
      {
        id: 'wp-slope',
        name: 'K11+200 边坡',
        type: '边坡施工区',
        mileage: 'K11+120 - K11+320',
        desc: '临边防护、坡面排水、材料堆放复核',
        lng: 114.878,
        lat: 30.451,
        risk: 4,
        media: 36,
        modelReady: true,
      },
      {
        id: 'wp-mixing',
        name: 'TJ-02 拌合站',
        type: '施工驻地',
        mileage: 'K10+960',
        desc: '车辆出入、人员穿戴、堆场覆盖',
        lng: 114.887,
        lat: 30.459,
        risk: 2,
        media: 21,
        modelReady: false,
      },
      {
        id: 'wp-bridge',
        name: 'K12+020 小桥',
        type: '桥涵工点',
        mileage: 'K11+980 - K12+080',
        desc: '桥下作业面、围挡和临水防护',
        lng: 114.895,
        lat: 30.462,
        risk: 1,
        media: 18,
        modelReady: true,
      },
    ],
    devices: [
      {
        id: 'dock-01',
        name: '麻阳北 1 号机场',
        sn: '7CTXN3E00B085G',
        dock: 'TJ-02 边坡机巢',
        status: 'busy',
        battery: 73,
        lng: 114.875,
        lat: 30.449,
        flightAreaStatus: '已同步',
      },
      {
        id: 'dock-02',
        name: '麻阳北 2 号机场',
        sn: '7CTDLCE00AHS94',
        dock: 'TJ-02 拌合站机巢',
        status: 'online',
        battery: 91,
        lng: 114.889,
        lat: 30.457,
        flightAreaStatus: '待同步',
      },
    ],
    route: [
      { id: 'r1', name: '起飞点', longitude: 114.875, latitude: 30.449, height: 120 },
      { id: 'r2', name: 'K11+200', longitude: 114.878, latitude: 30.451, height: 160 },
      { id: 'r3', name: '拌合站', longitude: 114.887, latitude: 30.459, height: 150 },
      { id: 'r4', name: '小桥', longitude: 114.895, latitude: 30.462, height: 150 },
    ],
    flightAreas: [
      {
        id: 'fa-work',
        name: 'TJ-02 作业飞行区',
        type: '作业区',
        status: 'synced',
        desc: '允许无人机自动任务运行的主作业范围',
        coordinates: [
          [
            [114.866, 30.441],
            [114.902, 30.447],
            [114.898, 30.466],
            [114.861, 30.459],
            [114.866, 30.441],
          ],
        ],
      },
      {
        id: 'fa-limit',
        name: '临水限高区',
        type: '限飞区',
        status: 'pending',
        desc: '桥下临水作业，限制高度和自动任务速度',
        coordinates: [
          [
            [114.89, 30.457],
            [114.9, 30.459],
            [114.897, 30.466],
            [114.887, 30.464],
            [114.89, 30.457],
          ],
        ],
      },
    ],
  },
  {
    id: 'wuhuang',
    name: '武黄改扩建项目',
    section: 'LM-01 标',
    mileage: 'K4+200 - K9+600',
    workspaceId: getLegacyWorkspaceId(),
    center: { lng: 114.38, lat: 30.58, height: 3000 },
    progress: 86,
    closedRate: 76,
    workPoints: [
      {
        id: 'wp-road',
        name: 'K6+300 路面',
        type: '路面施工区',
        mileage: 'K6+100 - K6+500',
        desc: '摊铺质量、车辆组织和临时导改',
        lng: 114.38,
        lat: 30.58,
        risk: 1,
        media: 19,
        modelReady: false,
      },
    ],
    devices: [
      {
        id: 'wh-dock-01',
        name: '武黄 1 号机场',
        sn: 'WH-MOCK-001',
        dock: 'LM-01 路面机巢',
        status: 'online',
        battery: 84,
        lng: 114.381,
        lat: 30.581,
        flightAreaStatus: '已同步',
      },
    ],
    route: [
      { id: 'wr1', name: '起飞点', longitude: 114.381, latitude: 30.581, height: 120 },
      { id: 'wr2', name: '路面段', longitude: 114.389, latitude: 30.586, height: 150 },
    ],
    flightAreas: [],
  },
];

const initialLayers: Record<LayerId, boolean> = {
  project: true,
  section: true,
  wayline: true,
  flightArea: true,
  device: true,
  media: true,
  model: true,
};

function settledValue<T>(result: PromiseSettledResult<T>, fallback: T): T {
  return result.status === 'fulfilled' ? result.value : fallback;
}

function statusTone(status: DeviceStatus) {
  if (status === 'busy') return 'border-amber-alert/35 bg-amber-alert/10 text-amber-alert';
  if (status === 'online') return 'border-teal-primary/35 bg-teal-primary/10 text-teal-primary';
  return 'border-red-danger/35 bg-red-danger/10 text-red-danger';
}

function areaTone(status: AreaStatus) {
  if (status === 'synced') return 'border-teal-primary/35 bg-teal-primary/10 text-teal-primary';
  if (status === 'pending') return 'border-amber-alert/35 bg-amber-alert/10 text-amber-alert';
  return 'border-border-default bg-bg-surface text-text-muted';
}

function pickLegacyGroups(context: any, groups: any[]) {
  const candidates = [
    context?.elementGroups,
    context?.groups,
    context?.mapGroups,
    context?.data?.elementGroups,
    context?.data?.groups,
    groups,
  ];
  return candidates.find((item) => Array.isArray(item)) ?? [];
}

function pickLegacyFlightAreas(context: any, areas: any[]) {
  const candidates = [
    context?.flightAreas,
    context?.flightAreaList,
    context?.data?.flightAreas,
    areas,
  ];
  return candidates.find((item) => Array.isArray(item)) ?? [];
}

function LayerToggle({
  checked,
  label,
  desc,
  onChange,
}: {
  checked: boolean;
  label: string;
  desc: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={cn(
        'flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
        checked ? 'border-teal-primary/35 bg-teal-primary/10' : 'border-border-default bg-bg-surface/50 hover:bg-bg-hover'
      )}
    >
      <span
        className={cn(
          'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
          checked ? 'border-teal-primary bg-teal-primary text-bg-primary' : 'border-border-default'
        )}
      >
        {checked && <span className="h-1.5 w-1.5 rounded-full bg-bg-primary" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-text-primary">{label}</span>
        <span className="mt-0.5 block truncate text-[10px] text-text-muted">{desc}</span>
      </span>
    </button>
  );
}

function Panel({
  title,
  icon,
  children,
  action,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border-default bg-bg-panel p-3">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {icon && <span className="text-teal-primary">{icon}</span>}
          <div className="truncate text-xs font-semibold text-text-primary">{title}</div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export const MapWorkspace: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { permission } = useAuthSession();
  const workspaceId = getLegacyWorkspaceId();
  const defaultProjectId = searchParams.get('projectId') || permission.projects?.[0]?.projectId || 'mayangbei';
  const [selectedProjectId, setSelectedProjectId] = useState(
    projects.some((project) => project.id === defaultProjectId) ? defaultProjectId : projects[0].id
  );
  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? projects[0];
  const [selectedPointId, setSelectedPointId] = useState(selectedProject.workPoints[0]?.id ?? '');
  const selectedPoint = selectedProject.workPoints.find((point) => point.id === selectedPointId) ?? selectedProject.workPoints[0];
  const [layers, setLayers] = useState(initialLayers);
  const [legacyContext, setLegacyContext] = useState<any>(null);
  const [legacyGroups, setLegacyGroups] = useState<any[]>([]);
  const [legacyFlightAreas, setLegacyFlightAreas] = useState<any[]>([]);
  const [legacyDevices, setLegacyDevices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<'backend' | 'fallback'>('fallback');
  const [recenterKey, setRecenterKey] = useState(0);

  useEffect(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('projectId', selectedProjectId);
      return next;
    }, { replace: true });
  }, [selectedProjectId, setSearchParams]);

  useEffect(() => {
    setSelectedPointId(selectedProject.workPoints[0]?.id ?? '');
  }, [selectedProject.id]);

  useEffect(() => {
    let alive = true;
    async function loadMapData() {
      setLoading(true);
      const [contextResult, statusResult, areasResult, groupsResult] = await Promise.allSettled([
        getMapContext(workspaceId),
        getMapDeviceStatus(workspaceId),
        getMapFlightAreas(workspaceId),
        getMapElementGroups(workspaceId),
      ]);
      if (!alive) return;
      const context = settledValue(contextResult, null);
      const statuses = settledValue(statusResult, []);
      const areas = settledValue(areasResult, []);
      const groups = settledValue(groupsResult, []);
      setLegacyContext(context);
      setLegacyDevices(Array.isArray(statuses) ? statuses : []);
      setLegacyFlightAreas(Array.isArray(areas) ? areas : []);
      setLegacyGroups(Array.isArray(groups) ? groups : []);
      setDataSource(context || statuses.length || areas.length || groups.length ? 'backend' : 'fallback');
      setLoading(false);
    }
    loadMapData().catch(() => {
      if (!alive) return;
      setDataSource('fallback');
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [workspaceId]);

  const backendGroups = useMemo(() => pickLegacyGroups(legacyContext, legacyGroups), [legacyContext, legacyGroups]);
  const backendFlightAreas = useMemo(
    () => pickLegacyFlightAreas(legacyContext, legacyFlightAreas),
    [legacyContext, legacyFlightAreas]
  );

  const visibleGroups = layers.section || layers.wayline ? (backendGroups.length ? backendGroups : fallbackGroups) : [];
  const visibleFlightAreas = layers.flightArea
    ? backendFlightAreas.length
      ? backendFlightAreas
      : selectedProject.flightAreas
    : [];

  const points = useMemo<CesiumMapPoint[]>(() => {
    const items: CesiumMapPoint[] = [];
    if (layers.project) {
      items.push({
        id: `${selectedProject.id}-center`,
        name: selectedProject.name,
        longitude: selectedProject.center.lng,
        latitude: selectedProject.center.lat,
        height: selectedProject.center.height,
        color: '#25D0FF',
        type: 'project',
      });
    }
    if (layers.section) {
      selectedProject.workPoints.forEach((point) => {
        items.push({
          id: point.id,
          name: point.name,
          longitude: point.lng,
          latitude: point.lat,
          color: point.risk > 2 ? '#F59E0B' : '#00C9A7',
          type: 'work-point',
          raw: point,
        });
      });
    }
    if (layers.device) {
      selectedProject.devices.forEach((device) => {
        items.push({
          id: device.id,
          name: device.name,
          longitude: device.lng,
          latitude: device.lat,
          color: device.status === 'offline' ? '#EF4444' : '#00C9A7',
          type: 'aircraft',
          raw: device,
        });
      });
      legacyDevices.forEach((device, index) => {
        const longitude = Number(device?.longitude ?? device?.lng ?? device?.osd?.longitude);
        const latitude = Number(device?.latitude ?? device?.lat ?? device?.osd?.latitude);
        if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return;
        items.push({
          id: device?.deviceSn ?? device?.device_sn ?? `legacy-device-${index}`,
          name: device?.nickname ?? device?.deviceName ?? device?.device_sn ?? '后端设备',
          longitude,
          latitude,
          color: device?.online === false ? '#EF4444' : '#00C9A7',
          type: 'aircraft',
          raw: device,
        });
      });
    }
    if (layers.media && selectedPoint) {
      items.push({
        id: `${selectedPoint.id}-media`,
        name: `${selectedPoint.name} 媒体点`,
        longitude: selectedPoint.lng + 0.002,
        latitude: selectedPoint.lat + 0.001,
        color: '#A78BFA',
        type: 'media',
      });
    }
    if (layers.model && selectedPoint?.modelReady) {
      items.push({
        id: `${selectedPoint.id}-model`,
        name: `${selectedPoint.name} 三维模型`,
        longitude: selectedPoint.lng - 0.0015,
        latitude: selectedPoint.lat + 0.001,
        color: '#38BDF8',
        type: 'model',
      });
    }
    return items;
  }, [layers, legacyDevices, selectedPoint, selectedProject]);

  const routePoints = layers.wayline ? selectedProject.route : [];
  const deviceOnlineCount = selectedProject.devices.filter((device) => device.status !== 'offline').length;
  const flightAreaCount = Array.isArray(visibleFlightAreas) ? visibleFlightAreas.length : 0;
  const mapElementCount =
    visibleGroups.reduce((sum: number, group: any) => sum + (Array.isArray(group?.elements) ? group.elements.length : 0), 0) ||
    selectedProject.workPoints.length;

  return (
    <Layout>
      <div className="h-[calc(100dvh-44px)] overflow-hidden bg-bg-primary text-text-primary">
        <div className="grid h-full grid-cols-[300px_minmax(0,1fr)_330px] gap-3 p-3">
          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
            <Panel title="项目与标段" icon={<MapPin className="h-4 w-4" />}>
              <div className="space-y-2">
                <label className="block text-[10px] text-text-muted">当前项目</label>
                <select
                  value={selectedProject.id}
                  onChange={(event) => setSelectedProjectId(event.target.value)}
                  className="h-9 w-full rounded-md border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary"
                >
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
                <div className="rounded-md border border-border-default bg-bg-surface/55 p-2.5">
                  <div className="text-sm font-medium text-text-primary">{selectedProject.section}</div>
                  <div className="mt-1 text-[11px] text-text-secondary">{selectedProject.mileage}</div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded border border-border-default bg-bg-panel p-2">
                      <div className="font-hud text-lg">{selectedProject.progress}%</div>
                      <div className="text-[9px] text-text-muted">项目进度</div>
                    </div>
                    <div className="rounded border border-teal-primary/25 bg-teal-primary/10 p-2">
                      <div className="font-hud text-lg text-teal-primary">{selectedProject.closedRate}%</div>
                      <div className="text-[9px] text-text-muted">闭环率</div>
                    </div>
                  </div>
                </div>
              </div>
            </Panel>

            <Panel title="地图图层" icon={<Layers className="h-4 w-4" />}>
              <div className="space-y-2">
                {layerOptions.map((layer) => (
                  <LayerToggle
                    key={layer.id}
                    checked={layers[layer.id]}
                    label={layer.label}
                    desc={layer.desc}
                    onChange={() => setLayers((current) => ({ ...current, [layer.id]: !current[layer.id] }))}
                  />
                ))}
              </div>
            </Panel>

            <Panel title="标段工点" icon={<Crosshair className="h-4 w-4" />}>
              <div className="space-y-2">
                {selectedProject.workPoints.map((point) => (
                  <button
                    key={point.id}
                    type="button"
                    onClick={() => {
                      setSelectedPointId(point.id);
                      setRecenterKey((value) => value + 1);
                    }}
                    className={cn(
                      'w-full rounded-md border p-2.5 text-left transition-colors',
                      selectedPoint?.id === point.id
                        ? 'border-teal-primary/40 bg-teal-primary/10'
                        : 'border-border-default bg-bg-surface/50 hover:bg-bg-hover'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-xs font-medium text-text-primary">{point.name}</div>
                      <span className={point.risk > 0 ? 'font-hud text-xs text-amber-alert' : 'font-hud text-xs text-teal-primary'}>
                        {point.risk} 项
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-text-muted">{point.type} · {point.mileage}</div>
                    <div className="mt-2 flex items-center gap-2 text-[10px] text-text-secondary">
                      <span>{point.media} 个媒体</span>
                      <span className={point.modelReady ? 'text-teal-primary' : 'text-text-muted'}>
                        {point.modelReady ? '有三维模型' : '无模型'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </Panel>

            <Panel title="地图工具" icon={<Ruler className="h-4 w-4" />}>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { label: '点位查询', Icon: Search },
                  { label: '导入 KML', Icon: UploadCloud },
                  { label: '区域测量', Icon: Ruler },
                  { label: '同步飞行区', Icon: ShieldCheck },
                ] as const).map(({ label, Icon }) => (
                  <button
                    key={String(label)}
                    type="button"
                    className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-border-default bg-bg-surface text-[11px] text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </Panel>
          </aside>

          <main className="relative min-h-0 overflow-hidden rounded-lg border border-border-default bg-bg-panel">
            <CesiumMap
              className="h-full min-h-full"
              points={points}
              routePoints={routePoints}
              groups={visibleGroups}
              flightAreas={visibleFlightAreas}
              focus={{
                longitude: selectedPoint?.lng ?? selectedProject.center.lng,
                latitude: selectedPoint?.lat ?? selectedProject.center.lat,
                height: selectedProject.center.height,
              }}
              recenterKey={recenterKey}
            />

            <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
              <div className="pointer-events-auto rounded-md border border-teal-primary/30 bg-bg-primary/82 px-3 py-2 shadow-lg shadow-black/30 backdrop-blur">
                <div className="text-xs font-semibold text-text-primary">{selectedProject.name}</div>
                <div className="mt-0.5 text-[10px] text-text-muted">{selectedPoint?.name ?? selectedProject.section}</div>
              </div>
              <div className="pointer-events-auto rounded-md border border-border-default bg-bg-primary/82 px-2.5 py-2 text-[10px] text-text-secondary backdrop-blur">
                <span className="text-teal-primary">流畅模式</span> · 3D Tiles 未自动加载
              </div>
            </div>

            <div className="absolute right-3 top-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRecenterKey((value) => value + 1)}
                className="flex h-8 items-center gap-1.5 rounded-md border border-border-default bg-bg-primary/82 px-2.5 text-[11px] text-text-primary backdrop-blur hover:bg-bg-hover"
              >
                <LocateFixed className="h-3.5 w-3.5 text-teal-primary" />
                回到工点
              </button>
              <Link
                to={`/mission?projectId=${selectedProject.id}&workPoint=${selectedPoint?.id ?? ''}`}
                className="flex h-8 items-center gap-1.5 rounded-md border border-teal-primary/30 bg-teal-primary/12 px-2.5 text-[11px] text-teal-primary backdrop-blur hover:bg-teal-primary/15"
              >
                <Route className="h-3.5 w-3.5" />
                航线编辑
              </Link>
              <Link
                to={`/flight?projectId=${selectedProject.id}&deviceId=${selectedProject.devices[0]?.id ?? ''}`}
                className="flex h-8 items-center gap-1.5 rounded-md border border-border-default bg-bg-primary/82 px-2.5 text-[11px] text-text-primary backdrop-blur hover:bg-bg-hover"
              >
                <Plane className="h-3.5 w-3.5 text-teal-primary" />
                飞控
              </Link>
            </div>

            <div className="absolute bottom-3 left-3 right-3 grid grid-cols-4 gap-2">
              {[
                ['地图元素', mapElementCount],
                ['飞行区', flightAreaCount],
                ['在线设备', `${deviceOnlineCount}/${selectedProject.devices.length}`],
                ['后端数据', dataSource === 'backend' ? '已接入' : '演示'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                  <div className="text-[10px] text-text-muted">{label}</div>
                  <div className="mt-1 font-hud text-sm text-text-primary">{value}</div>
                </div>
              ))}
            </div>
          </main>

          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pl-1">
            <Panel
              title="地图数据状态"
              icon={<Database className="h-4 w-4" />}
              action={loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-primary" /> : null}
            >
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-md border border-border-default bg-bg-surface/50 p-2">
                  <div className="font-hud text-lg text-text-primary">{mapElementCount}</div>
                  <div className="text-[9px] text-text-muted">元素</div>
                </div>
                <div className="rounded-md border border-teal-primary/25 bg-teal-primary/10 p-2">
                  <div className="font-hud text-lg text-teal-primary">{flightAreaCount}</div>
                  <div className="text-[9px] text-text-muted">飞行区</div>
                </div>
                <div className="rounded-md border border-border-default bg-bg-surface/50 p-2">
                  <div className="font-hud text-lg text-text-primary">{legacyDevices.length || selectedProject.devices.length}</div>
                  <div className="text-[9px] text-text-muted">设备</div>
                </div>
              </div>
              <div className="mt-3 rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 text-[10px] leading-5 text-text-secondary">
                <div>workspace：{workspaceId}</div>
                <div>来源：{dataSource === 'backend' ? '新后端 / 旧表兼容接口' : '本地演示数据'}</div>
              </div>
            </Panel>

            <Panel title="机场与无人机" icon={<Radio className="h-4 w-4" />}>
              <div className="space-y-2">
                {selectedProject.devices.map((device) => (
                  <div key={device.id} className="rounded-md border border-border-default bg-bg-surface/50 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-text-primary">{device.name}</div>
                        <div className="mt-0.5 truncate text-[10px] text-text-muted">{device.sn}</div>
                      </div>
                      <span className={cn('rounded border px-1.5 py-0.5 text-[10px]', statusTone(device.status))}>
                        {device.status === 'busy' ? '作业中' : device.status === 'online' ? '在线' : '离线'}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-[10px] text-text-secondary">
                      <div>电量 {device.battery}%</div>
                      <div className="col-span-2 truncate">{device.dock}</div>
                      <div className="col-span-3">飞行区：{device.flightAreaStatus}</div>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Link
                        to={`/flight?projectId=${selectedProject.id}&deviceId=${device.id}`}
                        className="flex h-7 items-center justify-center gap-1 rounded border border-teal-primary/25 bg-teal-primary/10 text-[10px] text-teal-primary hover:bg-teal-primary/15"
                      >
                        <Plane className="h-3 w-3" />
                        飞控
                      </Link>
                      <Link
                        to={`/video?projectId=${selectedProject.id}&deviceId=${device.id}`}
                        className="flex h-7 items-center justify-center gap-1 rounded border border-border-default bg-bg-panel text-[10px] text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                      >
                        <Video className="h-3 w-3" />
                        视频
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="飞行安全区" icon={<ShieldCheck className="h-4 w-4" />}>
              <div className="space-y-2">
                {selectedProject.flightAreas.map((area) => (
                  <div key={area.id} className="rounded-md border border-border-default bg-bg-surface/50 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-xs font-medium text-text-primary">{area.name}</div>
                      <span className={cn('rounded border px-1.5 py-0.5 text-[10px]', areaTone(area.status))}>
                        {area.status === 'synced' ? '已同步' : area.status === 'pending' ? '待同步' : '停用'}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-text-muted">{area.type} · {area.desc}</div>
                  </div>
                ))}
                {!selectedProject.flightAreas.length && (
                  <div className="rounded-md border border-border-default bg-bg-surface/50 p-3 text-xs text-text-muted">
                    当前项目暂无本地飞行区，后端接入后读取 `/map/api/v1/workspaces/:id/flight-areas`。
                  </div>
                )}
              </div>
            </Panel>

            <Panel title="数据资源与三维模型" icon={<Box className="h-4 w-4" />}>
              <div className="space-y-2">
                <Link
                  to={`/media?projectId=${selectedProject.id}&workPoint=${selectedPoint?.id ?? ''}`}
                  className="flex items-center justify-between rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 text-xs text-text-primary hover:bg-bg-hover"
                >
                  <span className="flex items-center gap-2">
                    <Eye className="h-3.5 w-3.5 text-teal-primary" />
                    当前工点媒体库
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
                </Link>
                <Link
                  to={`/metering?projectId=${selectedProject.id}&workPoint=${selectedPoint?.id ?? ''}`}
                  className="flex items-center justify-between rounded-md border border-border-default bg-bg-surface/50 px-3 py-2 text-xs text-text-primary hover:bg-bg-hover"
                >
                  <span className="flex items-center gap-2">
                    <Box className="h-3.5 w-3.5 text-teal-primary" />
                    三维模型库
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
                </Link>
                <div className="rounded-md border border-amber-alert/25 bg-amber-alert/10 p-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-alert">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    模型按需加载
                  </div>
                  <div className="mt-1 text-[10px] leading-5 text-text-secondary">
                    地图页只显示模型索引。打开模型库后默认流畅模式，LOD 跳级，高清/坡度/体积分析由用户显式触发。
                  </div>
                </div>
              </div>
            </Panel>

            <Panel title="旧平台 map 对应关系" icon={<Activity className="h-4 w-4" />}>
              <div className="space-y-2 text-[10px] text-text-secondary">
                {[
                  ['地图元素', 'map_group / map_group_element / map_element_coordinate'],
                  ['飞行区', 'flight_area_property / flight_area_file'],
                  ['设备同步', 'device_flight_area / Redis online'],
                  ['接口', '/map/api/v1/workspaces/{workspace_id}/*'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md border border-border-default bg-bg-surface/50 p-2">
                    <div className="flex items-center gap-1.5 text-text-primary">
                      <CircleDot className="h-3 w-3 text-teal-primary" />
                      {label}
                    </div>
                    <div className="mt-1 break-all text-text-muted">{value}</div>
                  </div>
                ))}
              </div>
            </Panel>
          </aside>
        </div>
      </div>
    </Layout>
  );
};

export default MapWorkspace;

