import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Database,
  FileArchive,
  FileSearch,
  FileUp,
  Layers,
  ListChecks,
  MapPin,
  Play,
  Radio,
  RefreshCw,
  Route,
  Send,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import Layout from '@/components/Layout';
import CesiumMap, { type CesiumMapPoint } from '@/components/CesiumMap';
import { cn } from '@/lib/utils';
import {
  buildWaylineKmz,
  cancelWaylineJobs,
  createFlightTask,
  createWaylineDraft,
  generateAppJob,
  generateDbWayline,
  generateDwWayline,
  getDevices,
  getDwWaylineFiles,
  getDwWaylinePoints,
  getKmzContent,
  getLegacyWorkspaceId,
  getWaylineContext,
  getWaylineJobs,
  getWaylines,
  importDwKmzFile,
  setWaylineMediaHighestPriority,
} from '@/api/legacy';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

type LegacyRecord = Record<string, any>;

const WAYPOINT_ACTIONS = [
  { key: 'takePhoto', label: '拍照' },
  { key: 'startRecord', label: '开始录像' },
  { key: 'stopRecord', label: '停止录像' },
  { key: 'gimbalPitch', label: '云台角度' },
  { key: 'zoom', label: '变焦' },
  { key: 'hover', label: '悬停' },
  { key: 'panorama', label: '全景' },
];

interface LoadError {
  source: string;
  message: string;
}

interface AreaPoint extends CesiumMapPoint {
  id: string;
  longitude: number;
  latitude: number;
  altitude: number;
  speed?: number;
  yaw?: number;
  gimbalPitch?: number;
  actions?: string[];
}

interface AreaConfig {
  altitude: number;
  speed: number;
  heading: number;
  sideOverlap: number;
  courseOverlap: number;
  gsd: number;
  safeHeight: number;
  camera: string;
}

interface WaypointConfig {
  altitude: number;
  speed: number;
  yaw: number;
  gimbalPitch: number;
  safeHeight: number;
  finishAction: string;
}

function normalizeList<T = LegacyRecord>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object') {
    const data = value as LegacyRecord;
    const candidates = [
      data.data,
      data.result,
      data.list,
      data.records,
      data.rows,
      data.items,
      data.waylines,
      data.waylineFiles,
      data.jobs,
      data.devices,
      data.content,
    ];
    for (const item of candidates) {
      const list = normalizeList<T>(item);
      if (list.length) return list;
    }
  }
  return [];
}

function formatError(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error || '请求失败');
}

function pick(record: LegacyRecord | undefined, keys: string[], fallback = '-') {
  if (!record) return fallback;
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== '') return String(value);
  }
  return fallback;
}

function getId(record: LegacyRecord | undefined, keys = ['id', 'waylineId', 'wayline_id', 'fileId', 'file_id', 'jobId', 'job_id']) {
  return pick(record, keys, '');
}

function getWaylineName(record: LegacyRecord | undefined) {
  return pick(record, ['name', 'waylineName', 'wayline_name', 'fileName', 'file_name', 'jobName', 'job_name'], '未命名航线');
}

function getJobName(record: LegacyRecord | undefined) {
  return pick(record, ['jobName', 'job_name', 'name'], '未命名任务');
}

function toNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function walkCoordinates(value: unknown, output: CesiumMapPoint[] = [], depth = 0): CesiumMapPoint[] {
  if (depth > 8 || value === null || value === undefined) return output;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return output;
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        return walkCoordinates(JSON.parse(trimmed), output, depth + 1);
      } catch {
        return output;
      }
    }
    const maybeCoords = trimmed.match(/-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?(?:\s*,\s*-?\d+(?:\.\d+)?)?/g);
    if (maybeCoords) {
      maybeCoords.forEach((item, index) => {
        const [lng, lat, alt] = item.split(',').map((part) => Number(part.trim()));
        if (Number.isFinite(lng) && Number.isFinite(lat)) {
          output.push({ id: `${depth}-${index}-${lng}-${lat}`, longitude: lng, latitude: lat, altitude: Number.isFinite(alt) ? alt : 80 });
        }
      });
    }
    return output;
  }
  if (Array.isArray(value)) {
    if (value.length >= 2 && value.every((item) => typeof item === 'number' || typeof item === 'string')) {
      const lng = toNumber(value[0]);
      const lat = toNumber(value[1]);
      const alt = toNumber(value[2]) ?? 80;
      if (lng !== undefined && lat !== undefined && Math.abs(lng) <= 180 && Math.abs(lat) <= 90) {
        output.push({ id: `${depth}-${output.length}`, longitude: lng, latitude: lat, altitude: alt });
        return output;
      }
    }
    value.forEach((item) => walkCoordinates(item, output, depth + 1));
    return output;
  }
  if (typeof value === 'object') {
    const record = value as LegacyRecord;
    const lng = toNumber(record.longitude ?? record.lng ?? record.lon ?? record.x);
    const lat = toNumber(record.latitude ?? record.lat ?? record.y);
    if (lng !== undefined && lat !== undefined && Math.abs(lng) <= 180 && Math.abs(lat) <= 90) {
      output.push({
        id: record.id ?? record.pointId ?? `${depth}-${output.length}`,
        name: record.name ?? record.pointName ?? record.index,
        longitude: lng,
        latitude: lat,
        altitude: toNumber(record.altitude ?? record.height) ?? 80,
        raw: record,
      });
    }
    Object.entries(record).forEach(([key, next]) => {
      if (/password|token|secret/i.test(key)) return;
      walkCoordinates(next, output, depth + 1);
    });
  }
  return output;
}

function uniqPoints(points: CesiumMapPoint[]) {
  const seen = new Set<string>();
  return points.filter((point, index) => {
    const lng = toNumber(point.longitude ?? point.lng ?? point.lon);
    const lat = toNumber(point.latitude ?? point.lat);
    if (lng === undefined || lat === undefined) return false;
    const key = `${lng.toFixed(7)},${lat.toFixed(7)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    point.id = point.id ?? index;
    point.name = point.name ?? `WP${index + 1}`;
    return true;
  });
}
function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function numberOr(value: string | number, fallback: number) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function withAreaDefaults(point: Partial<AreaPoint>, config: AreaConfig, index = 0): AreaPoint {
  return {
    id: String(point.id ?? `area-point-${Date.now()}-${index}`),
    name: point.name ?? `边界 ${index + 1}`,
    longitude: Number((point.longitude ?? 0).toFixed(7)),
    latitude: Number((point.latitude ?? 0).toFixed(7)),
    altitude: point.altitude ?? config.altitude,
    speed: point.speed ?? config.speed,
    yaw: point.yaw ?? config.heading,
    gimbalPitch: point.gimbalPitch ?? -90,
    actions: point.actions ?? [],
    type: point.type,
    color: point.color,
    raw: point.raw,
  };
}

function generateAreaScanWaypoints(polygon: AreaPoint[], config: AreaConfig): AreaPoint[] {
  if (polygon.length < 3) return [];
  const centerLat = polygon.reduce((sum, point) => sum + point.latitude, 0) / polygon.length;
  const originLng = polygon.reduce((sum, point) => sum + point.longitude, 0) / polygon.length;
  const originLat = centerLat;
  const metersPerDegreeLat = 111320;
  const metersPerDegreeLng = Math.max(1, Math.cos(toRadians(centerLat)) * metersPerDegreeLat);
  const angle = toRadians(config.heading);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const local = polygon.map((point) => {
    const x = (point.longitude - originLng) * metersPerDegreeLng;
    const y = (point.latitude - originLat) * metersPerDegreeLat;
    return {
      x: x * cos + y * sin,
      y: -x * sin + y * cos,
    };
  });
  const xs = local.map((point) => point.x);
  const ys = local.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const overlapFactor = Math.max(0.08, (100 - config.sideOverlap) / 100);
  const spacing = Math.max(8, Math.min(80, config.gsd * 12 * overlapFactor));
  const scanPoints: AreaPoint[] = [];
  let lineIndex = 0;

  for (let y = minY; y <= maxY + 0.1; y += spacing) {
    const intersections: number[] = [];
    for (let i = 0; i < local.length; i += 1) {
      const a = local[i];
      const b = local[(i + 1) % local.length];
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
        const t = (y - a.y) / (b.y - a.y);
        intersections.push(a.x + t * (b.x - a.x));
      }
    }
    intersections.sort((a, b) => a - b);
    for (let i = 0; i + 1 < intersections.length; i += 2) {
      const from = Math.max(minX, intersections[i]);
      const to = Math.min(maxX, intersections[i + 1]);
      if (to - from < 3) continue;
      const ordered = lineIndex % 2 === 0 ? [from, to] : [to, from];
      for (const x of ordered) {
        const globalX = x * cos - y * sin;
        const globalY = x * sin + y * cos;
        const index = scanPoints.length;
        scanPoints.push(withAreaDefaults({
          id: `area-wp-${index + 1}`,
          name: `测绘点 ${index + 1}`,
          longitude: originLng + globalX / metersPerDegreeLng,
          latitude: originLat + globalY / metersPerDegreeLat,
          altitude: config.altitude,
          speed: config.speed,
          yaw: config.heading,
          gimbalPitch: -90,
          actions: index % 2 === 0 ? ['takePhoto'] : [],
          raw: { source: 'area-scan', lineIndex },
        }, config, index));
      }
      lineIndex += 1;
    }
  }

  return scanPoints.slice(0, 240).map((point, index) => ({ ...point, id: `area-wp-${index + 1}`, name: `测绘点 ${index + 1}` }));
}

function actionsToPayload(actions: string[], waypointIndex: number) {
  return actions.map((action, actionIndex) => ({
    action_id: `${waypointIndex}-${actionIndex}`,
    actionId: `${waypointIndex}-${actionIndex}`,
    action_type: action,
    actionType: action,
    payload: action === 'takePhoto' ? { photo_type: 'single' } : {},
  }));
}

function withWaypointDefaults(point: Partial<AreaPoint>, config: WaypointConfig, index = 0): AreaPoint {
  return {
    id: String(point.id ?? `wp-${Date.now()}-${index + 1}`),
    name: point.name ?? `航点 ${index + 1}`,
    longitude: Number((point.longitude ?? 0).toFixed(7)),
    latitude: Number((point.latitude ?? 0).toFixed(7)),
    altitude: point.altitude ?? config.altitude,
    speed: point.speed ?? config.speed,
    yaw: point.yaw ?? config.yaw,
    gimbalPitch: point.gimbalPitch ?? config.gimbalPitch,
    actions: point.actions ?? [],
    type: point.type,
    color: point.color,
    raw: point.raw,
  };
}

function renumberWaypoints(points: AreaPoint[]) {
  return points.map((point, index) => ({
    ...point,
    id: point.id || `wp-${index + 1}`,
    name: point.name && !/^航点\s*\d+$/.test(point.name) ? point.name : `航点 ${index + 1}`,
  }));
}

function waypointMissionConfig(config: WaypointConfig) {
  return {
    flyToWaylineMode: 'safely',
    finishAction: config.finishAction,
    exitOnRCLost: 'executeLostAction',
    executeRCLostAction: 'goBack',
    takeOffSecurityHeight: Math.max(20, Math.min(config.safeHeight, 120)),
    globalTransitionalSpeed: config.speed,
    globalRTHHeight: config.safeHeight,
  };
}

function toWaylinePayloadPoint(point: AreaPoint, index: number, config: WaypointConfig) {
  const longitude = Number(point.longitude.toFixed(7));
  const latitude = Number(point.latitude.toFixed(7));
  const height = point.altitude || config.altitude;
  const coordinates = `${longitude},${latitude},${height}`;
  return {
    index,
    id: point.id,
    name: point.name || `航点 ${index + 1}`,
    longitude,
    latitude,
    lng: longitude,
    lon: longitude,
    lat: latitude,
    height,
    altitude: height,
    ellipsoidHeight: height,
    speed: point.speed || config.speed,
    yaw: point.yaw ?? config.yaw,
    gimbal_pitch: point.gimbalPitch ?? config.gimbalPitch,
    gimbalPitch: point.gimbalPitch ?? config.gimbalPitch,
    action_group: actionsToPayload(point.actions || [], index),
    actionGroup: actionsToPayload(point.actions || [], index),
    coordinates: [longitude, latitude, height],
    Point: { coordinates },
    point: { coordinates },
  };
}

function waypointWaylinePayload({
  workspaceId,
  name,
  waypoints,
  config,
  waylineId,
  note,
}: {
  workspaceId: string;
  name: string;
  waypoints: AreaPoint[];
  config: WaypointConfig;
  waylineId?: string;
  note: string;
}) {
  const points = waypoints.map((point, index) => toWaylinePayloadPoint(point, index, config));
  const missionConfig = waypointMissionConfig(config);
  const first = points[0];
  return {
    note,
    workspace_id: workspaceId,
    workspaceId,
    name,
    wayline_id: waylineId || '',
    waylineId: waylineId || '',
    template_type: 0,
    templateType: 'waypoint',
    wayline_type: 0,
    waylineType: 'waypoint',
    drone_enum_value: 67,
    payload_enum_value: 53,
    auto_flight_speed: config.speed,
    autoFlightSpeed: config.speed,
    global_height: config.altitude,
    globalHeight: config.altitude,
    finish_action: config.finishAction,
    finishAction: config.finishAction,
    takeoff_security_height: missionConfig.takeOffSecurityHeight,
    kml: {
      author: 'legacy-waypoint-editor-react',
      createTime: String(Date.now()),
      updateTime: String(Date.now()),
      missionConfig,
      folder: {
        templateId: 0,
        templateType: 'waypoint',
        placemark: first ? {
          name,
          Point: { coordinates: `${first.longitude},${first.latitude},${first.height}` },
          point: { coordinates: `${first.longitude},${first.latitude},${first.height}` },
        } : {},
        placemarks: points,
        waypoints: points,
      },
    },
    wpml: {
      author: 'legacy-waypoint-editor-react',
      missionConfig,
      folder: [
        {
          templateId: 0,
          templateType: 'waypoint',
          executeHeightMode: 'relativeToStartPoint',
          waylineId: 0,
          autoFlightSpeed: config.speed,
          waylineCoordinateSysParam: {
            coordinateMode: 'WGS84',
            heightMode: 'relativeToStartPoint',
          },
          placemark: points,
          placemarks: points,
          waypoints: points,
        },
      ],
    },
    points,
    waypoints: points,
    kmz_ready: points.length >= 2,
  };
}
function areaWaylinePayload({
  workspaceId,
  name,
  polygon,
  waypoints,
  config,
  waylineId,
  note,
}: {
  workspaceId: string;
  name: string;
  polygon: AreaPoint[];
  waypoints: AreaPoint[];
  config: AreaConfig;
  waylineId?: string;
  note: string;
}) {
  const points = waypoints.map((point, index) => {
    const longitude = Number(point.longitude.toFixed(7));
    const latitude = Number(point.latitude.toFixed(7));
    const height = point.altitude || config.altitude;
    const coordinates = `${longitude},${latitude},${height}`;
    return {
      index,
      id: point.id,
      name: point.name || `测绘点 ${index + 1}`,
      longitude,
      latitude,
      lng: longitude,
      lon: longitude,
      lat: latitude,
      height,
      altitude: height,
      ellipsoidHeight: height,
      speed: point.speed || config.speed,
      yaw: point.yaw ?? config.heading,
      gimbal_pitch: point.gimbalPitch ?? -90,
      action_group: actionsToPayload(point.actions || [], index),
      actionGroup: actionsToPayload(point.actions || [], index),
      coordinates: [longitude, latitude, height],
      Point: { coordinates },
      point: { coordinates },
    };
  });
  const missionConfig = {
    flyToWaylineMode: 'safely',
    finishAction: 'goHome',
    exitOnRCLost: 'executeLostAction',
    executeRCLostAction: 'goBack',
    takeOffSecurityHeight: Math.max(20, Math.min(config.safeHeight, 120)),
    globalTransitionalSpeed: config.speed,
    globalRTHHeight: config.safeHeight,
  };
  const mapping = {
    polygon: polygon.map((point) => [point.longitude, point.latitude, point.altitude || config.altitude]),
    heading: config.heading,
    side_overlap: config.sideOverlap,
    sideOverlap: config.sideOverlap,
    course_overlap: config.courseOverlap,
    courseOverlap: config.courseOverlap,
    gsd: config.gsd,
    safe_height: config.safeHeight,
    safeHeight: config.safeHeight,
    camera: config.camera,
  };
  return {
    note,
    workspace_id: workspaceId,
    workspaceId,
    name,
    wayline_id: waylineId || '',
    waylineId: waylineId || '',
    template_type: 1,
    templateType: 'mapping2d',
    wayline_type: 1,
    waylineType: 'mapping2d',
    drone_enum_value: 67,
    payload_enum_value: 53,
    auto_flight_speed: config.speed,
    autoFlightSpeed: config.speed,
    global_height: config.altitude,
    globalHeight: config.altitude,
    finish_action: 'goHome',
    finishAction: 'goHome',
    takeoff_security_height: missionConfig.takeOffSecurityHeight,
    area: mapping,
    mapping,
    kml: {
      author: 'legacy-area-editor-react',
      createTime: String(Date.now()),
      updateTime: String(Date.now()),
      missionConfig,
      folder: {
        templateId: 0,
        templateType: 'mapping2d',
        placemark: points[0],
        placemarks: points,
        waypoints: points,
      },
    },
    wpml: {
      author: 'legacy-area-editor-react',
      missionConfig,
      folder: [
        {
          templateId: 0,
          templateType: 'mapping2d',
          executeHeightMode: 'relativeToStartPoint',
          waylineId: 0,
          autoFlightSpeed: config.speed,
          waylineCoordinateSysParam: {
            coordinateMode: 'WGS84',
            heightMode: 'relativeToStartPoint',
          },
          mapping,
          placemark: points,
          placemarks: points,
          waypoints: points,
        },
      ],
    },
    points,
    waypoints: points,
    kmz_ready: points.length >= 2 && polygon.length >= 3,
  };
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

function StatusPill({ ok, text }: { ok: boolean; text: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]',
        ok ? 'border-teal-primary/35 bg-teal-primary/10 text-teal-primary' : 'border-amber-alert/35 bg-amber-alert/10 text-amber-alert'
      )}
    >
      {ok ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
      {text}
    </span>
  );
}

function TinyButton({
  children,
  onClick,
  disabled,
  tone = 'default',
  type = 'button',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'default' | 'primary' | 'danger';
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-7 items-center justify-center gap-1.5 rounded border px-2 text-[10px] transition disabled:cursor-not-allowed disabled:opacity-45',
        tone === 'primary' && 'border-teal-primary/45 bg-teal-primary/15 text-teal-primary hover:bg-teal-primary/25',
        tone === 'danger' && 'border-red-danger/40 bg-red-danger/10 text-red-danger hover:bg-red-danger/15',
        tone === 'default' && 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
      )}
    >
      {children}
    </button>
  );
}

function DataRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border-default/50 py-1.5 text-[11px] last:border-b-0">
      <span className="shrink-0 text-text-muted">{label}</span>
      <span className="min-w-0 truncate text-right text-text-primary">{value}</span>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded border border-dashed border-border-default bg-bg-surface/40 px-3 py-4 text-center text-[11px] text-text-muted">{text}</div>;
}

export const LegacyWaylineWorkspace: React.FC = () => {
  const workspaceId = getLegacyWorkspaceId();
  const [state, setState] = useState<LoadState>('idle');
  const [context, setContext] = useState<LegacyRecord | null>(null);
  const [waylines, setWaylines] = useState<LegacyRecord[]>([]);
  const [dwWaylines, setDwWaylines] = useState<LegacyRecord[]>([]);
  const [jobs, setJobs] = useState<LegacyRecord[]>([]);
  const [devices, setDevices] = useState<LegacyRecord[]>([]);
  const [errors, setErrors] = useState<LoadError[]>([]);
  const [selectedWaylineId, setSelectedWaylineId] = useState('');
  const [selectedJobId, setSelectedJobId] = useState('');
  const [selectedDeviceSn, setSelectedDeviceSn] = useState('');
  const [taskName, setTaskName] = useState('旧后端航线任务');
  const [taskType, setTaskType] = useState('IMMEDIATE');
  const [waylineType, setWaylineType] = useState('WAYPOINT');
  const [rthAltitude, setRthAltitude] = useState('100');
  const [lastResult, setLastResult] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [routePoints, setRoutePoints] = useState<CesiumMapPoint[]>([]);
  const [waypointDraftId, setWaypointDraftId] = useState('');
  const [waypointName, setWaypointName] = useState('新建巡检航线');
  const [waypointAltitude, setWaypointAltitude] = useState('100');
  const [waypointSpeed, setWaypointSpeed] = useState('6');
  const [waypointYaw, setWaypointYaw] = useState('0');
  const [waypointGimbalPitch, setWaypointGimbalPitch] = useState('-90');
  const [waypointFinishAction, setWaypointFinishAction] = useState('goHome');
  const [drawWaypointEnabled, setDrawWaypointEnabled] = useState(false);
  const [waypointPoints, setWaypointPoints] = useState<AreaPoint[]>([]);
  const [selectedWaypointId, setSelectedWaypointId] = useState('');
  const [areaPolygon, setAreaPolygon] = useState<AreaPoint[]>([]);
  const [areaWaypoints, setAreaWaypoints] = useState<AreaPoint[]>([]);
  const [areaName, setAreaName] = useState('新建面状巡检航线');
  const [areaAltitude, setAreaAltitude] = useState('120');
  const [areaSpeed, setAreaSpeed] = useState('6');
  const [areaHeading, setAreaHeading] = useState('0');
  const [areaSideOverlap, setAreaSideOverlap] = useState('70');
  const [areaCourseOverlap, setAreaCourseOverlap] = useState('80');
  const [areaGsd, setAreaGsd] = useState('4');
  const [areaSafeHeight, setAreaSafeHeight] = useState('120');
  const [areaCamera, setAreaCamera] = useState('wide');
  const [drawAreaEnabled, setDrawAreaEnabled] = useState(false);
  const [areaDraftId, setAreaDraftId] = useState('');
  const [fileToImport, setFileToImport] = useState<File | null>(null);
  const [recenterKey, setRecenterKey] = useState(0);

  const load = useCallback(async () => {
    setState('loading');
    const nextErrors: LoadError[] = [];
    const [contextResult, waylineResult, dwResult, jobsResult, devicesResult] = await Promise.allSettled([
      getWaylineContext(workspaceId),
      getWaylines(workspaceId),
      getDwWaylineFiles({ workspaceId }, 1, 50),
      getWaylineJobs(workspaceId, 1, 50),
      getDevices(workspaceId),
    ]);

    if (contextResult.status === 'fulfilled') setContext(contextResult.value as LegacyRecord);
    else nextErrors.push({ source: 'mission-context', message: formatError(contextResult.reason) });

    const nextWaylines = waylineResult.status === 'fulfilled' ? normalizeList(waylineResult.value) : [];
    if (waylineResult.status === 'rejected') nextErrors.push({ source: 'waylines', message: formatError(waylineResult.reason) });

    const nextDwWaylines = dwResult.status === 'fulfilled' ? normalizeList(dwResult.value) : [];
    if (dwResult.status === 'rejected') nextErrors.push({ source: 'dw/waylineFile', message: formatError(dwResult.reason) });

    const nextJobs = jobsResult.status === 'fulfilled' ? normalizeList(jobsResult.value) : [];
    if (jobsResult.status === 'rejected') nextErrors.push({ source: 'jobs', message: formatError(jobsResult.reason) });

    const nextDevices = devicesResult.status === 'fulfilled' ? normalizeList(devicesResult.value) : [];
    if (devicesResult.status === 'rejected') nextErrors.push({ source: 'devices', message: formatError(devicesResult.reason) });

    setWaylines(nextWaylines);
    setDwWaylines(nextDwWaylines);
    setJobs(nextJobs);
    setDevices(nextDevices);
    setErrors(nextErrors);
    setSelectedWaylineId((current) => current || getId(nextWaylines[0] ?? nextDwWaylines[0]));
    setSelectedJobId((current) => current || getId(nextJobs[0]));
    setSelectedDeviceSn((current) => current || pick(nextDevices[0], ['deviceSn', 'device_sn', 'dockSn', 'dock_sn', 'gatewaySn'], ''));
    setState(nextErrors.length >= 5 ? 'error' : 'ready');
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const allWaylines = useMemo(() => {
    const tagged = [
      ...waylines.map((item) => ({ ...item, __source: 'wayline' })),
      ...dwWaylines.map((item) => ({ ...item, __source: 'dw' })),
    ];
    const seen = new Set<string>();
    return tagged.filter((item, index) => {
      const id = getId(item) || `${item.__source}-${index}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [dwWaylines, waylines]);

  const selectedWayline = useMemo(
    () => allWaylines.find((item) => getId(item) === selectedWaylineId) ?? allWaylines[0],
    [allWaylines, selectedWaylineId]
  );
  const selectedJob = useMemo(() => jobs.find((item) => getId(item) === selectedJobId) ?? jobs[0], [jobs, selectedJobId]);
  const waypointConfig = useMemo<WaypointConfig>(() => ({
    altitude: numberOr(waypointAltitude, 100),
    speed: numberOr(waypointSpeed, 6),
    yaw: numberOr(waypointYaw, 0),
    gimbalPitch: numberOr(waypointGimbalPitch, -90),
    safeHeight: numberOr(rthAltitude, 100),
    finishAction: waypointFinishAction || 'goHome',
  }), [rthAltitude, waypointAltitude, waypointFinishAction, waypointGimbalPitch, waypointSpeed, waypointYaw]);
  const areaConfig = useMemo<AreaConfig>(() => ({
    altitude: numberOr(areaAltitude, 120),
    speed: numberOr(areaSpeed, 6),
    heading: Math.max(0, Math.min(179, numberOr(areaHeading, 0))),
    sideOverlap: Math.max(10, Math.min(95, numberOr(areaSideOverlap, 70))),
    courseOverlap: Math.max(10, Math.min(95, numberOr(areaCourseOverlap, 80))),
    gsd: Math.max(1, Math.min(20, numberOr(areaGsd, 4))),
    safeHeight: numberOr(areaSafeHeight, numberOr(areaAltitude, 120)),
    camera: areaCamera || 'wide',
  }), [areaAltitude, areaCamera, areaCourseOverlap, areaGsd, areaHeading, areaSafeHeight, areaSideOverlap, areaSpeed]);
  const selectedDevice = useMemo(
    () => devices.find((item) => pick(item, ['deviceSn', 'device_sn', 'dockSn', 'dock_sn', 'gatewaySn'], '') === selectedDeviceSn) ?? devices[0],
    [devices, selectedDeviceSn]
  );

  useEffect(() => {
    if (drawWaypointEnabled || waypointPoints.length) {
      const points = waypointPoints.map((point, index) => ({
        ...point,
        id: point.id || `wp-${index + 1}`,
        name: point.name || `航点 ${index + 1}`,
        type: 'waypoint',
        color: '#00c9a7',
      }));
      setRoutePoints(points);
      return;
    }
    if (drawAreaEnabled || areaWaypoints.length || areaPolygon.length) {
      const vertices = areaPolygon.map((point, index) => ({
        ...point,
        id: `area-vertex-${point.id}`,
        name: `边界 ${index + 1}`,
        type: 'area_vertex',
        color: '#f5b841',
      }));
      const scan = areaWaypoints.map((point, index) => ({
        ...point,
        id: point.id || `area-wp-${index + 1}`,
        name: point.name || `测绘点 ${index + 1}`,
        type: 'waypoint',
        color: '#00c9a7',
      }));
      setRoutePoints([...scan, ...vertices]);
      return;
    }
    const points = uniqPoints(walkCoordinates(selectedWayline ?? selectedJob ?? context));
    setRoutePoints(points.slice(0, 300));
  }, [areaPolygon, areaWaypoints, context, drawAreaEnabled, drawWaypointEnabled, selectedJob, selectedWayline, waypointPoints]);

  const runAction = async (name: string, action: () => Promise<unknown>, refresh = true) => {
    setBusyAction(name);
    setLastResult('');
    try {
      const result = await action();
      setLastResult(JSON.stringify(result, null, 2).slice(0, 1800));
      if (refresh) await load();
    } catch (error) {
      setLastResult(formatError(error));
    } finally {
      setBusyAction('');
    }
  };

  const previewKmz = () => {
    const waylineId = selectedWaylineId || getId(selectedWayline);
    if (!waylineId) return;
    runAction('kmz', async () => {
      const result = await getKmzContent(workspaceId, waylineId);
      const points = uniqPoints(walkCoordinates(result));
      setRoutePoints(points.slice(0, 300));
      setRecenterKey((value) => value + 1);
      return result;
    }, false);
  };

  const loadDwPoints = () => {
    const id = selectedWaylineId || getId(selectedWayline);
    if (!id) return;
    runAction('dw-points', async () => {
      const result = await getDwWaylinePoints({ id, waylineId: id, workspaceId });
      const points = uniqPoints(walkCoordinates(result));
      setRoutePoints(points.slice(0, 300));
      setRecenterKey((value) => value + 1);
      return result;
    }, false);
  };

  const importKmz = () => {
    if (!fileToImport) return;
    runAction('import-kmz', () => importDwKmzFile(fileToImport, { workspaceId, name: fileToImport.name }));
  };

  const createTask = () => {
    const fileId = selectedWaylineId || getId(selectedWayline);
    if (!fileId || !selectedDeviceSn) return;
    const now = Math.floor(Date.now() / 1000);
    const body = {
      name: taskName || `${getWaylineName(selectedWayline)}任务`,
      dock_sn: selectedDeviceSn,
      dockSn: selectedDeviceSn,
      file_id: fileId,
      fileId,
      task_type: taskType,
      taskType,
      wayline_type: waylineType,
      waylineType,
      rth_altitude: Number(rthAltitude) || 100,
      rthAltitude: Number(rthAltitude) || 100,
      out_of_control_action: 0,
      outOfControlAction: 0,
      task_days: [now],
      taskDays: [now],
      task_periods: [[now]],
      taskPeriods: [[now]],
      model_status: 1,
      modelStatus: 1,
    };
    runAction('create-task', () => createFlightTask(workspaceId, body));
  };

  const cancelTask = () => {
    const jobId = selectedJobId || getId(selectedJob);
    if (!jobId) return;
    runAction('cancel-task', () => cancelWaylineJobs(workspaceId, [jobId]));
  };

  const mediaHighest = () => {
    const jobId = selectedJobId || getId(selectedJob);
    if (!jobId) return;
    runAction('media-highest', () => setWaylineMediaHighestPriority(workspaceId, jobId));
  };

  const generateBusinessWayline = () => {
    const id = selectedWaylineId || getId(selectedWayline);
    runAction('generate-dw', () => generateDwWayline({ id, waylineId: id, workspaceId }));
  };

  const generateDb = () => {
    const id = selectedWaylineId || getId(selectedWayline);
    runAction('generate-db', () => generateDbWayline({ id, waylineId: id, workspaceId }));
  };

  const generateJob = () => {
    const id = selectedWaylineId || getId(selectedWayline);
    runAction('generate-job', () => generateAppJob({ id, waylineId: id, workspaceId }));
  };

  const addWaypointPoint = (longitude: number, latitude: number) => {
    setWaypointPoints((current) => {
      const nextPoint = withWaypointDefaults({
        id: `wp-${Date.now()}-${current.length + 1}`,
        name: `航点 ${current.length + 1}`,
        longitude,
        latitude,
        altitude: waypointConfig.altitude,
        color: '#00c9a7',
        type: 'waypoint',
        raw: { source: 'map-waypoint' },
      }, waypointConfig, current.length);
      setSelectedWaypointId(nextPoint.id);
      return renumberWaypoints([...current, nextPoint]);
    });
    setDrawWaypointEnabled(true);
    setDrawAreaEnabled(false);
  };

  const seedWaypointLine = () => {
    const center = routePoints[0] || { longitude: 117.151056, latitude: 31.850617 };
    const seed = [
      [-0.006, -0.004],
      [-0.001, 0.002],
      [0.005, 0.006],
      [0.011, 0.001],
    ].map(([dlng, dlat], index) => withWaypointDefaults({
      id: `wp-seed-${index + 1}`,
      name: `航点 ${index + 1}`,
      longitude: Number(((center.longitude ?? 117.151056) + dlng).toFixed(6)),
      latitude: Number(((center.latitude ?? 31.850617) + dlat).toFixed(6)),
      altitude: waypointConfig.altitude,
      speed: waypointConfig.speed,
      yaw: waypointConfig.yaw,
      gimbalPitch: waypointConfig.gimbalPitch,
      color: '#00c9a7',
      type: 'waypoint',
      actions: index === 0 ? ['takePhoto'] : [],
      raw: { source: 'sample-waypoint' },
    }, waypointConfig, index));
    setWaypointPoints(seed);
    setSelectedWaypointId(seed[0]?.id || '');
    setDrawWaypointEnabled(true);
    setDrawAreaEnabled(false);
    setRecenterKey((value) => value + 1);
  };

  const selectedWaypointIndex = () => waypointPoints.findIndex((point) => point.id === selectedWaypointId);

  const moveWaypointPoint = (delta: number) => {
    const index = selectedWaypointIndex();
    const target = index + delta;
    if (index < 0 || target < 0 || target >= waypointPoints.length) return;
    const next = [...waypointPoints];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setWaypointPoints(renumberWaypoints(next));
    setSelectedWaypointId(item.id);
  };

  const removeWaypointPoint = () => {
    const index = selectedWaypointIndex();
    if (index < 0) return;
    const next = renumberWaypoints(waypointPoints.filter((_, itemIndex) => itemIndex !== index));
    setWaypointPoints(next);
    setSelectedWaypointId(next[Math.min(index, next.length - 1)]?.id || '');
  };

  const applyWaypointGlobals = () => {
    setWaypointPoints((current) => current.map((point, index) => withWaypointDefaults({
      ...point,
      altitude: waypointConfig.altitude,
      speed: waypointConfig.speed,
      yaw: waypointConfig.yaw,
      gimbalPitch: waypointConfig.gimbalPitch,
    }, waypointConfig, index)));
    setLastResult('已把航高、速度、航向、云台角度应用到当前点航线');
  };

  const toggleWaypointAction = (action: string) => {
    if (!selectedWaypointId) {
      setLastResult('请先选择一个航点');
      return;
    }
    setWaypointPoints((current) => current.map((point) => {
      if (point.id !== selectedWaypointId) return point;
      const actions = new Set(point.actions || []);
      if (actions.has(action)) actions.delete(action);
      else actions.add(action);
      return { ...point, actions: Array.from(actions) };
    }));
  };

  const waypointPayloadForAction = (note: string) => waypointWaylinePayload({
    workspaceId,
    name: waypointName,
    waypoints: waypointPoints,
    config: waypointConfig,
    waylineId: waypointDraftId || selectedWaylineId,
    note,
  });

  const previewWaypointPayload = () => {
    if (waypointPoints.length < 2) {
      setLastResult('点航线至少需要 2 个航点');
      return;
    }
    setWaylineType('WAYPOINT');
    setLastResult(JSON.stringify(waypointPayloadForAction('点航线 payload 预览'), null, 2).slice(0, 1800));
  };

  const saveWaypointDraft = () => {
    if (waypointPoints.length < 2) {
      setLastResult('点航线至少需要 2 个航点');
      return;
    }
    runAction('save-waypoint', async () => {
      const payload = waypointPayloadForAction('保存点航线草稿');
      const result = await createWaylineDraft(waypointName, payload);
      const nextId = getId(result as LegacyRecord) || (result as LegacyRecord)?.wayline_id || (result as LegacyRecord)?.waylineId || '';
      if (nextId) {
        setWaypointDraftId(nextId);
        setSelectedWaylineId(nextId);
      }
      return result;
    });
  };

  const buildWaypointKmz = () => {
    if (waypointPoints.length < 2) {
      setLastResult('点航线至少需要 2 个航点');
      return;
    }
    const waylineId = waypointDraftId || selectedWaylineId || `waypoint-${Date.now()}`;
    runAction('build-waypoint-kmz', () => buildWaylineKmz(waylineId, waypointPayloadForAction('生成点航线 KMZ')));
  };

  const clearWaypoint = () => {
    setWaypointPoints([]);
    setSelectedWaypointId('');
    setWaypointDraftId('');
    setDrawWaypointEnabled(false);
    setLastResult('已清空点航线航点');
  };
  const addAreaVertex = (longitude: number, latitude: number) => {
    setAreaPolygon((current) => [
      ...current,
      withAreaDefaults({
        id: `area-${Date.now()}-${current.length + 1}`,
        name: `边界 ${current.length + 1}`,
        longitude,
        latitude,
        altitude: areaConfig.altitude,
        color: '#f5b841',
        type: 'area_vertex',
        raw: { source: 'map-area' },
      }, areaConfig, current.length),
    ]);
    setDrawAreaEnabled(true);
  };

  const seedAreaPolygon = () => {
    const center = routePoints[0] || { longitude: 117.151056, latitude: 31.850617 };
    const seed = [
      [-0.008, -0.005],
      [0.009, -0.004],
      [0.01, 0.006],
      [-0.007, 0.007],
    ].map(([dlng, dlat], index) => withAreaDefaults({
      id: `area-seed-${index + 1}`,
      name: `边界 ${index + 1}`,
      longitude: Number(((center.longitude ?? 117.151056) + dlng).toFixed(6)),
      latitude: Number(((center.latitude ?? 31.850617) + dlat).toFixed(6)),
      altitude: areaConfig.altitude,
      color: '#f5b841',
      type: 'area_vertex',
      raw: { source: 'sample-area' },
    }, areaConfig, index));
    setAreaPolygon(seed);
    setAreaWaypoints(generateAreaScanWaypoints(seed, areaConfig));
    setDrawAreaEnabled(true);
    setRecenterKey((value) => value + 1);
  };

  const generateAreaWayline = () => {
    if (areaPolygon.length < 3) {
      setLastResult('面航线至少需要 3 个边界点');
      return;
    }
    const points = generateAreaScanWaypoints(areaPolygon, areaConfig);
    setAreaWaypoints(points);
    setWaylineType('MAPPING_2D');
    setLastResult(JSON.stringify({ note: `已生成 ${points.length} 个面航线航点`, area: areaPolygon, points }, null, 2).slice(0, 1800));
    setRecenterKey((value) => value + 1);
  };

  const areaPayloadForAction = (note: string) => {
    const points = areaWaypoints.length ? areaWaypoints : generateAreaScanWaypoints(areaPolygon, areaConfig);
    return areaWaylinePayload({
      workspaceId,
      name: areaName,
      polygon: areaPolygon,
      waypoints: points,
      config: areaConfig,
      waylineId: areaDraftId || selectedWaylineId,
      note,
    });
  };

  const previewAreaPayload = () => {
    if (areaPolygon.length < 3) {
      setLastResult('面航线至少需要 3 个边界点');
      return;
    }
    setLastResult(JSON.stringify(areaPayloadForAction('面航线 payload 预览'), null, 2).slice(0, 1800));
  };

  const saveAreaDraft = () => {
    if (areaPolygon.length < 3) {
      setLastResult('面航线至少需要 3 个边界点');
      return;
    }
    runAction('save-area', async () => {
      const payload = areaPayloadForAction('保存面航线草稿');
      const result = await createWaylineDraft(areaName, payload);
      const nextId = getId(result as LegacyRecord) || (result as LegacyRecord)?.wayline_id || (result as LegacyRecord)?.waylineId || '';
      if (nextId) {
        setAreaDraftId(nextId);
        setSelectedWaylineId(nextId);
      }
      return result;
    });
  };

  const buildAreaKmz = () => {
    if (areaPolygon.length < 3) {
      setLastResult('面航线至少需要 3 个边界点');
      return;
    }
    const waylineId = areaDraftId || selectedWaylineId || `area-${Date.now()}`;
    runAction('build-area-kmz', () => buildWaylineKmz(waylineId, areaPayloadForAction('生成面航线 KMZ')));
  };

  const clearArea = () => {
    setAreaPolygon([]);
    setAreaWaypoints([]);
    setAreaDraftId('');
    setDrawAreaEnabled(false);
    setLastResult('已清空面航线边界和扫线航点');
  };

  const routeGroups = useMemo(() => {
    if (!areaPolygon.length) return [];
    return [{
      id: 'area-boundary-group',
      name: '面航线边界',
      elements: [{
        id: 'area-boundary',
        name: '面航线边界',
        geometry: {
          type: 'Polygon',
          coordinates: areaPolygon.map((point) => [point.longitude, point.latitude, point.altitude || areaConfig.altitude]),
        },
      }],
    }];
  }, [areaConfig.altitude, areaPolygon]);

  const handleMapClick = (point: { longitude: number; latitude: number }) => {
    if (drawWaypointEnabled) {
      addWaypointPoint(point.longitude, point.latitude);
      return;
    }
    if (drawAreaEnabled) {
      addAreaVertex(point.longitude, point.latitude);
    }
  };
  const focus = routePoints[0] || { longitude: 117.227, latitude: 31.82, height: 3200 };
  const hasData = allWaylines.length || jobs.length || devices.length;

  return (
    <Layout>
      <div className="h-[calc(100dvh-44px)] overflow-hidden bg-bg-primary text-text-primary">
        <div className="grid h-full grid-cols-[320px_minmax(0,1fr)_360px] gap-3 p-3">
          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
            <Panel
              title="旧后端航线能力"
              icon={<Database className="h-4 w-4" />}
              action={
                <TinyButton onClick={load} disabled={state === 'loading'}>
                  <RefreshCw className={cn('h-3.5 w-3.5', state === 'loading' && 'animate-spin text-teal-primary')} />
                  刷新
                </TinyButton>
              }
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded border border-border-default bg-bg-surface p-2">
                  <div className="text-[10px] text-text-muted">航线文件</div>
                  <div className="mt-1 text-lg font-semibold text-teal-primary">{allWaylines.length}</div>
                </div>
                <div className="rounded border border-border-default bg-bg-surface p-2">
                  <div className="text-[10px] text-text-muted">任务记录</div>
                  <div className="mt-1 text-lg font-semibold text-cyan-info">{jobs.length}</div>
                </div>
                <div className="rounded border border-border-default bg-bg-surface p-2">
                  <div className="text-[10px] text-text-muted">可选机场</div>
                  <div className="mt-1 text-lg font-semibold text-amber-alert">{devices.length}</div>
                </div>
                <div className="rounded border border-border-default bg-bg-surface p-2">
                  <div className="text-[10px] text-text-muted">预览点</div>
                  <div className="mt-1 text-lg font-semibold text-text-primary">{routePoints.length}</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <StatusPill ok={Boolean(context)} text="mission-context" />
                <StatusPill ok={errors.length === 0} text={errors.length ? `${errors.length} 个接口异常` : '接口正常'} />
              </div>
              {errors.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {errors.slice(0, 4).map((error) => (
                    <div key={error.source} className="rounded border border-amber-alert/25 bg-amber-alert/10 px-2 py-1 text-[10px] text-amber-alert">
                      {error.source}: {error.message}
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="航线/KMZ" icon={<FileArchive className="h-4 w-4" />}>
              {allWaylines.length === 0 ? (
                <EmptyState text="未从旧后端拿到航线文件；可先导入 KMZ 或检查 wayline/dw 接口。" />
              ) : (
                <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                  {allWaylines.map((item, index) => {
                    const id = getId(item) || `${item.__source}-${index}`;
                    const selected = id === selectedWaylineId;
                    return (
                      <button
                        type="button"
                        key={`${id}-${index}`}
                        onClick={() => {
                          setSelectedWaylineId(id);
                          setRecenterKey((value) => value + 1);
                        }}
                        className={cn(
                          'w-full rounded border p-2 text-left transition',
                          selected ? 'border-teal-primary/60 bg-teal-primary/10' : 'border-border-default bg-bg-surface hover:bg-bg-hover'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="truncate text-xs font-medium text-text-primary">{getWaylineName(item)}</div>
                          <span className="rounded border border-border-default px-1.5 py-0.5 text-[9px] uppercase text-text-muted">{item.__source}</span>
                        </div>
                        <div className="mt-1 truncate text-[10px] text-text-muted">ID: {id || '-'}</div>
                        <div className="mt-1 flex gap-2 text-[10px] text-text-secondary">
                          <span>{pick(item, ['objectKey', 'object_key', 'fileId', 'file_id'], '无文件键')}</span>
                          <span>{pick(item, ['updateTime', 'update_time', 'createdTime', 'createTime'], '')}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <TinyButton onClick={previewKmz} disabled={!selectedWaylineId || busyAction === 'kmz'}>
                  <FileSearch className="h-3.5 w-3.5" />
                  读KMZ
                </TinyButton>
                <TinyButton onClick={loadDwPoints} disabled={!selectedWaylineId || busyAction === 'dw-points'}>
                  <MapPin className="h-3.5 w-3.5" />
                  查航点
                </TinyButton>
                <TinyButton onClick={generateBusinessWayline} disabled={!selectedWaylineId || busyAction === 'generate-dw'}>
                  <Route className="h-3.5 w-3.5" />
                  生成航线
                </TinyButton>
                <TinyButton onClick={generateDb} disabled={!selectedWaylineId || busyAction === 'generate-db'}>
                  <Layers className="h-3.5 w-3.5" />
                  生成DB
                </TinyButton>
              </div>
              <div className="mt-3 rounded border border-border-default bg-bg-surface p-2">
                <label className="mb-2 block text-[10px] text-text-muted">导入旧平台 KMZ</label>
                <input
                  type="file"
                  accept=".kmz,.kml"
                  onChange={(event) => setFileToImport(event.target.files?.[0] ?? null)}
                  className="block w-full text-[10px] text-text-secondary file:mr-2 file:rounded file:border-0 file:bg-teal-primary/15 file:px-2 file:py-1 file:text-[10px] file:text-teal-primary"
                />
                <TinyButton onClick={importKmz} disabled={!fileToImport || busyAction === 'import-kmz'} tone="primary">
                  <UploadCloud className="h-3.5 w-3.5" />
                  导入KMZ
                </TinyButton>
              </div>
            </Panel>


            <Panel title="点航线规划" icon={<Route className="h-4 w-4" />}>
              <div className="space-y-2">
                <label className="block text-[10px] text-text-muted">点航线名称</label>
                <input
                  value={waypointName}
                  onChange={(event) => setWaypointName(event.target.value)}
                  className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-text-muted">航高 m</label>
                    <input value={waypointAltitude} onChange={(event) => setWaypointAltitude(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">速度 m/s</label>
                    <input value={waypointSpeed} onChange={(event) => setWaypointSpeed(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">航向角</label>
                    <input value={waypointYaw} onChange={(event) => setWaypointYaw(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">云台角</label>
                    <input value={waypointGimbalPitch} onChange={(event) => setWaypointGimbalPitch(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                </div>
                <label className="block text-[10px] text-text-muted">结束动作</label>
                <select
                  value={waypointFinishAction}
                  onChange={(event) => setWaypointFinishAction(event.target.value)}
                  className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60"
                >
                  <option value="goHome">返航</option>
                  <option value="noAction">无动作</option>
                  <option value="autoLand">降落</option>
                  <option value="gotoFirstWaypoint">回到起点</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <TinyButton onClick={() => { setDrawWaypointEnabled((value) => !value); setDrawAreaEnabled(false); }} tone={drawWaypointEnabled ? 'primary' : 'default'}>
                    <MapPin className="h-3.5 w-3.5" />
                    {drawWaypointEnabled ? '点图加航点中' : '点图加航点'}
                  </TinyButton>
                  <TinyButton onClick={seedWaypointLine}>
                    <Route className="h-3.5 w-3.5" />
                    样例点线
                  </TinyButton>
                  <TinyButton onClick={applyWaypointGlobals} disabled={!waypointPoints.length}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    应用参数
                  </TinyButton>
                  <TinyButton onClick={clearWaypoint} disabled={!waypointPoints.length}>
                    <XCircle className="h-3.5 w-3.5" />
                    清空
                  </TinyButton>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <TinyButton onClick={previewWaypointPayload} disabled={waypointPoints.length < 2}>预览</TinyButton>
                  <TinyButton onClick={saveWaypointDraft} disabled={waypointPoints.length < 2 || busyAction === 'save-waypoint'}>保存</TinyButton>
                  <TinyButton onClick={buildWaypointKmz} disabled={waypointPoints.length < 2 || busyAction === 'build-waypoint-kmz'}>KMZ</TinyButton>
                </div>
                <div className="rounded border border-border-default bg-bg-surface p-2">
                  <div className="mb-2 flex items-center justify-between text-[10px] text-text-muted">
                    <span>航点 {waypointPoints.length}</span>
                    <span>{waypointDraftId || '未保存'}</span>
                  </div>
                  {waypointPoints.length === 0 ? (
                    <div className="text-[10px] text-text-muted">开启点图加航点，或用样例点线。</div>
                  ) : (
                    <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                      {waypointPoints.map((point, index) => {
                        const selected = point.id === selectedWaypointId;
                        return (
                          <button
                            type="button"
                            key={point.id}
                            onClick={() => setSelectedWaypointId(point.id)}
                            className={cn(
                              'w-full rounded border px-2 py-1 text-left text-[10px] transition',
                              selected ? 'border-teal-primary/60 bg-teal-primary/10 text-teal-primary' : 'border-border-default bg-bg-primary text-text-secondary hover:bg-bg-hover'
                            )}
                          >
                            {index + 1}. {point.name} · {point.longitude.toFixed(5)}, {point.latitude.toFixed(5)} · {point.actions?.length || 0} 动作
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <TinyButton onClick={() => moveWaypointPoint(-1)} disabled={!selectedWaypointId}>上移</TinyButton>
                  <TinyButton onClick={() => moveWaypointPoint(1)} disabled={!selectedWaypointId}>下移</TinyButton>
                  <TinyButton onClick={removeWaypointPoint} disabled={!selectedWaypointId}>删除</TinyButton>
                </div>
                <div className="rounded border border-border-default bg-bg-surface p-2">
                  <div className="mb-2 text-[10px] text-text-muted">选中航点动作</div>
                  <div className="flex flex-wrap gap-1.5">
                    {WAYPOINT_ACTIONS.map((action) => {
                      const selectedPoint = waypointPoints.find((point) => point.id === selectedWaypointId);
                      const active = Boolean(selectedPoint?.actions?.includes(action.key));
                      return (
                        <TinyButton key={action.key} onClick={() => toggleWaypointAction(action.key)} disabled={!selectedWaypointId} tone={active ? 'primary' : 'default'}>
                          {action.label}
                        </TinyButton>
                      );
                    })}
                  </div>
                </div>
                <div className="rounded border border-border-default bg-bg-surface p-2 text-[10px] leading-5 text-text-muted">
                  覆盖旧前端点航线：航点、全局航高/速度/云台、航点动作、KML/WPML payload、保存草稿、生成 KMZ。
                </div>
              </div>
            </Panel>
            <Panel title="面航线/测区" icon={<MapPin className="h-4 w-4" />}>
              <div className="space-y-2">
                <label className="block text-[10px] text-text-muted">面航线名称</label>
                <input
                  value={areaName}
                  onChange={(event) => setAreaName(event.target.value)}
                  className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-text-muted">航高 m</label>
                    <input value={areaAltitude} onChange={(event) => setAreaAltitude(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">速度 m/s</label>
                    <input value={areaSpeed} onChange={(event) => setAreaSpeed(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">航向角</label>
                    <input value={areaHeading} onChange={(event) => setAreaHeading(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">GSD cm</label>
                    <input value={areaGsd} onChange={(event) => setAreaGsd(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">旁向重叠 %</label>
                    <input value={areaSideOverlap} onChange={(event) => setAreaSideOverlap(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">航向重叠 %</label>
                    <input value={areaCourseOverlap} onChange={(event) => setAreaCourseOverlap(event.target.value)} className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <TinyButton onClick={() => setDrawAreaEnabled((value) => !value)} tone={drawAreaEnabled ? 'primary' : 'default'}>
                    <MapPin className="h-3.5 w-3.5" />
                    {drawAreaEnabled ? '点图加边界中' : '点图加边界'}
                  </TinyButton>
                  <TinyButton onClick={seedAreaPolygon}>
                    <Layers className="h-3.5 w-3.5" />
                    样例面
                  </TinyButton>
                  <TinyButton onClick={generateAreaWayline} disabled={areaPolygon.length < 3} tone="primary">
                    <Route className="h-3.5 w-3.5" />
                    生成扫线
                  </TinyButton>
                  <TinyButton onClick={clearArea} disabled={!areaPolygon.length && !areaWaypoints.length}>
                    <XCircle className="h-3.5 w-3.5" />
                    清空
                  </TinyButton>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <TinyButton onClick={previewAreaPayload} disabled={areaPolygon.length < 3}>预览</TinyButton>
                  <TinyButton onClick={saveAreaDraft} disabled={areaPolygon.length < 3 || busyAction === 'save-area'}>保存</TinyButton>
                  <TinyButton onClick={buildAreaKmz} disabled={areaPolygon.length < 3 || busyAction === 'build-area-kmz'}>KMZ</TinyButton>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px] text-text-secondary">
                  <div className="rounded border border-border-default bg-bg-surface p-2">边界 {areaPolygon.length}</div>
                  <div className="rounded border border-border-default bg-bg-surface p-2">航点 {areaWaypoints.length}</div>
                  <div className="rounded border border-border-default bg-bg-surface p-2">{areaDraftId || '未保存'}</div>
                </div>
                <div className="rounded border border-border-default bg-bg-surface p-2 text-[10px] leading-5 text-text-muted">
                  来源：旧前端 `WaylineView.vue` 的面航线逻辑。这里是前端生成扫线，再调用旧后端 `createWayline/buildKmz`。
                </div>
              </div>
            </Panel>
          </aside>

          <main className="relative min-h-0 overflow-hidden rounded-lg border border-border-default bg-bg-panel">
            <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2 rounded border border-border-default bg-bg-primary/85 px-3 py-2 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                <Route className="h-4 w-4 text-teal-primary" />
                旧后端航线预览
              </div>
              <span className="text-[10px] text-text-muted">点航线/面航线绘制开启后，点击地图会加入航点或边界点</span>
              <TinyButton onClick={() => setRecenterKey((value) => value + 1)}>
                <Radio className="h-3.5 w-3.5" />
                回到航线
              </TinyButton>
            </div>
            <CesiumMap
              className="h-full"
              points={routePoints}
              routePoints={routePoints}
              focus={focus}
              recenterKey={recenterKey}
              onMapClick={handleMapClick}
              onEntityClick={(raw) => setLastResult(JSON.stringify(raw, null, 2).slice(0, 1800))}
            />
            {!hasData && state !== 'loading' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-bg-primary/35">
                <div className="rounded-lg border border-border-default bg-bg-panel/95 p-5 text-center shadow-lg">
                  <FileArchive className="mx-auto mb-3 h-8 w-8 text-text-muted" />
                  <div className="text-sm font-semibold text-text-primary">还没有拿到旧后端航线数据</div>
                  <div className="mt-1 text-xs text-text-muted">先检查 `/wayline`、`/dw` 代理，或导入 KMZ。</div>
                </div>
              </div>
            )}
          </main>

          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pl-1">
            <Panel title="创建飞行任务" icon={<Send className="h-4 w-4" />}>
              <div className="space-y-2">
                <label className="block text-[10px] text-text-muted">任务名称</label>
                <input
                  value={taskName}
                  onChange={(event) => setTaskName(event.target.value)}
                  className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60"
                />
                <label className="block text-[10px] text-text-muted">机场/网关 SN</label>
                <select
                  value={selectedDeviceSn}
                  onChange={(event) => setSelectedDeviceSn(event.target.value)}
                  className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60"
                >
                  {devices.length === 0 && <option value="">无设备</option>}
                  {devices.map((device, index) => {
                    const sn = pick(device, ['deviceSn', 'device_sn', 'dockSn', 'dock_sn', 'gatewaySn'], `device-${index}`);
                    return (
                      <option key={`${sn}-${index}`} value={sn}>
                        {pick(device, ['nickname', 'deviceName', 'device_name', 'name'], sn)} · {sn}
                      </option>
                    );
                  })}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-text-muted">任务类型</label>
                    <select
                      value={taskType}
                      onChange={(event) => setTaskType(event.target.value)}
                      className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60"
                    >
                      <option value="IMMEDIATE">立即</option>
                      <option value="TIMED">定时</option>
                      <option value="CONDITIONAL">条件</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-muted">航线类型</label>
                    <select
                      value={waylineType}
                      onChange={(event) => setWaylineType(event.target.value)}
                      className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60"
                    >
                      <option value="WAYPOINT">航点</option>
                      <option value="MAPPING_2D">二维建图</option>
                      <option value="MAPPING_3D">三维建图</option>
                    </select>
                  </div>
                </div>
                <label className="block text-[10px] text-text-muted">返航高度</label>
                <input
                  value={rthAltitude}
                  onChange={(event) => setRthAltitude(event.target.value)}
                  className="h-8 w-full rounded border border-border-default bg-bg-surface px-2 text-xs text-text-primary outline-none focus:border-teal-primary/60"
                />
                <TinyButton onClick={createTask} disabled={!selectedWaylineId || !selectedDeviceSn || busyAction === 'create-task'} tone="primary">
                  <Play className="h-3.5 w-3.5" />
                  创建/下发任务
                </TinyButton>
                <div className="rounded border border-amber-alert/25 bg-amber-alert/10 px-2 py-2 text-[10px] leading-5 text-amber-alert">
                  真实下发会触发旧后端 DJI SDK 任务准备/执行链路；现场安全确认前不要随便执行。
                </div>
              </div>
            </Panel>

            <Panel title="任务列表" icon={<ListChecks className="h-4 w-4" />}>
              {jobs.length === 0 ? (
                <EmptyState text="还没有任务记录。" />
              ) : (
                <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
                  {jobs.map((job, index) => {
                    const id = getId(job) || `job-${index}`;
                    const selected = id === selectedJobId;
                    return (
                      <button
                        type="button"
                        key={`${id}-${index}`}
                        onClick={() => setSelectedJobId(id)}
                        className={cn(
                          'w-full rounded border p-2 text-left transition',
                          selected ? 'border-cyan-info/60 bg-cyan-info/10' : 'border-border-default bg-bg-surface hover:bg-bg-hover'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="truncate text-xs font-medium text-text-primary">{getJobName(job)}</div>
                          <span className="rounded border border-border-default px-1.5 py-0.5 text-[9px] text-text-muted">
                            {pick(job, ['status', 'statusName', 'jobStatus'], '-')}
                          </span>
                        </div>
                        <div className="mt-1 truncate text-[10px] text-text-muted">{id}</div>
                        <div className="mt-1 flex gap-2 text-[10px] text-text-secondary">
                          <span>{pick(job, ['dockSn', 'dock_sn', 'gatewaySn'], '-')}</span>
                          <span>{pick(job, ['taskType', 'task_type'], '-')}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <TinyButton onClick={cancelTask} disabled={!selectedJobId || busyAction === 'cancel-task'} tone="danger">
                  <XCircle className="h-3.5 w-3.5" />
                  取消任务
                </TinyButton>
                <TinyButton onClick={mediaHighest} disabled={!selectedJobId || busyAction === 'media-highest'}>
                  <UploadCloud className="h-3.5 w-3.5" />
                  媒体优先
                </TinyButton>
                <TinyButton onClick={generateJob} disabled={!selectedWaylineId || busyAction === 'generate-job'}>
                  <CalendarClock className="h-3.5 w-3.5" />
                  生成App任务
                </TinyButton>
              </div>
            </Panel>

            <Panel title="选中对象" icon={<FileSearch className="h-4 w-4" />}>
              <DataRow label="航线" value={getWaylineName(selectedWayline)} />
              <DataRow label="航线ID" value={selectedWaylineId || getId(selectedWayline) || '-'} />
              <DataRow label="设备" value={selectedDeviceSn || pick(selectedDevice, ['deviceSn', 'device_sn'], '-')} />
              <DataRow label="任务" value={getJobName(selectedJob)} />
              <DataRow label="任务ID" value={selectedJobId || getId(selectedJob) || '-'} />
            </Panel>

            <Panel title="接口返回" icon={<FileUp className="h-4 w-4" />}>
              {lastResult ? (
                <pre className="max-h-[260px] overflow-auto whitespace-pre-wrap rounded border border-border-default bg-bg-surface p-2 text-[10px] leading-5 text-text-secondary">
                  {lastResult}
                </pre>
              ) : (
                <EmptyState text="点击读 KMZ、查航点、创建任务后，这里显示接口返回。" />
              )}
            </Panel>
          </aside>
        </div>
      </div>
    </Layout>
  );
};

export default LegacyWaylineWorkspace;














