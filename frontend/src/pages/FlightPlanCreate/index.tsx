import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, CircleDashed, ClipboardList, Info, LoaderCircle, Lock, Route, Send, ShieldCheck, X } from 'lucide-react';
import Layout from '@/components/Layout';
import CesiumMap, { type CesiumMapPoint } from '@/components/CesiumMap';
import { createFlightTask, getWaylineMissionContext, previewFlightTask, type WaylineRecord } from '@/api/wayline';
import { getLegacyWorkspaceId } from '@/api/legacy';
import { wgs84ToGcj02 } from '@/lib/coordinates';
import { cn } from '@/lib/utils';

interface WaylineOption {
  id: string;
  name: string;
  type: string;
  deviceModel: string;
  updatedAt: string;
  group: string;
  points: CesiumMapPoint[];
  issueAvailable?: boolean;
  fileUrl?: string;
  fingerprint?: string;
  raw?: WaylineRecord;
}

interface DeviceOption {
  sn: string;
  name: string;
}

interface PreflightItem {
  id?: string;
  name?: string;
  label?: string;
  status?: string;
  passed?: boolean;
  blocking?: boolean;
  message?: string;
  value?: unknown;
  threshold?: unknown;
}

interface PreflightResult {
  status?: string;
  ok?: boolean;
  passed?: boolean;
  ready?: boolean;
  message?: string;
  items?: PreflightItem[];
  checks?: PreflightItem[];
  blockers?: string[];
  warnings?: string[];
  dry_run?: boolean;
  dryRun?: boolean;
  publish_enabled?: boolean;
  publishEnabled?: boolean;
}

const fallbackDevices: DeviceOption[] = [
  { sn: '7CTDLCE00AHS94', name: '7CTDLCE00AHS94' },
  { sn: '7CTXN4N00B09T8', name: '7CTXN4N00B09T8' },
];

const fallbackWaylines: WaylineOption[] = [
  {
    id: 'wl-k30-k32',
    name: 'K30-K32(四号机场)',
    type: '航点巡检',
    deviceModel: 'M3TD',
    updatedAt: '2026-06-17 11:33',
    group: '默认分组',
    points: [
      { id: 'k30-1', longitude: 117.2043, latitude: 31.8052, altitude: 95 },
      { id: 'k30-2', longitude: 117.2119, latitude: 31.8145, altitude: 95 },
      { id: 'k30-3', longitude: 117.2193, latitude: 31.8243, altitude: 95 },
    ],
  },
  {
    id: 'wl-k2-k8-01',
    name: 'K2-K8（一号机场）',
    type: '带状航线',
    deviceModel: 'M3TD',
    updatedAt: '2026-06-17 11:32',
    group: '默认分组',
    points: [
      { id: 'k2-1', longitude: 117.1984, latitude: 31.8117, altitude: 90 },
      { id: 'k2-2', longitude: 117.2077, latitude: 31.8178, altitude: 90 },
      { id: 'k2-3', longitude: 117.2164, latitude: 31.8239, altitude: 90 },
    ],
  },
  {
    id: 'wl-001',
    name: '西2标K3+500-K7+400',
    type: '点状航线',
    deviceModel: 'M3TD',
    updatedAt: '2026-06-18 15:38',
    group: '砥李西',
    points: [
      { id: 'wl001-1', longitude: 117.2069, latitude: 31.8058, altitude: 90 },
      { id: 'wl001-2', longitude: 117.2138, latitude: 31.8147, altitude: 90 },
      { id: 'wl001-3', longitude: 117.2194, latitude: 31.8245, altitude: 90 },
    ],
  },
  {
    id: 'wl-002',
    name: '西2标K7+400-YK13',
    type: '点状航线',
    deviceModel: 'M3TD',
    updatedAt: '2026-06-18 15:38',
    group: '砥李西',
    points: [
      { id: 'wl002-1', longitude: 117.2136, latitude: 31.8064, altitude: 95 },
      { id: 'wl002-2', longitude: 117.2249, latitude: 31.8128, altitude: 95 },
      { id: 'wl002-3', longitude: 117.2354, latitude: 31.8226, altitude: 95 },
    ],
  },
  {
    id: 'wl-003',
    name: '西1标NYK1-NK7',
    type: '面状航线',
    deviceModel: 'M3TD',
    updatedAt: '2026-06-18 15:37',
    group: '砥李西',
    points: [
      { id: 'wl003-1', longitude: 117.1988, latitude: 31.8196, altitude: 110 },
      { id: 'wl003-2', longitude: 117.2074, latitude: 31.8248, altitude: 110 },
      { id: 'wl003-3', longitude: 117.2167, latitude: 31.8191, altitude: 110 },
      { id: 'wl003-4', longitude: 117.2081, latitude: 31.8139, altitude: 110 },
    ],
  },
  {
    id: 'wl-004',
    name: '西1标K0-K4',
    type: '点状航线',
    deviceModel: 'M3TD',
    updatedAt: '2026-06-18 15:37',
    group: '砥李西',
    points: [
      { id: 'wl004-1', longitude: 117.2042, latitude: 31.8003, altitude: 85 },
      { id: 'wl004-2', longitude: 117.2145, latitude: 31.8047, altitude: 85 },
      { id: 'wl004-3', longitude: 117.2226, latitude: 31.8112, altitude: 85 },
    ],
  },
];

const fieldText = (row: Record<string, unknown> | undefined, keys: string[], fallback = '') => {
  if (!row) return fallback;
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return fallback;
};

const fieldNumber = (value: unknown, fallback = 0) => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};

const formatTime = (value: unknown) => {
  const raw = String(value ?? '');
  const millis = Number(raw);
  const parsed = Number.isFinite(millis) && millis > 10_000 ? new Date(millis) : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw || '刚刚';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
};

const rawPointToMapPoint = (point: Record<string, unknown>, index: number): CesiumMapPoint => {
  const display = (point.display && typeof point.display === 'object' ? point.display : {}) as Record<string, unknown>;
  const rawLng = fieldNumber(point.longitude ?? point.lng ?? point.lon, 0);
  const rawLat = fieldNumber(point.latitude ?? point.lat, 0);
  const converted = rawLng && rawLat ? wgs84ToGcj02(rawLng, rawLat) : { longitude: rawLng, latitude: rawLat };
  return {
    id: fieldText(point, ['id', 'index'], `point-${index + 1}`),
    name: fieldText(point, ['name'], `P${index + 1}`),
    longitude: fieldNumber(display.longitude ?? display.lng, converted.longitude),
    latitude: fieldNumber(display.latitude ?? display.lat, converted.latitude),
    altitude: fieldNumber(point.height ?? point.altitude ?? point.alt, 120),
    raw: point,
  };
};

const normalizeWayline = (row: WaylineRecord, index: number): WaylineOption => {
  const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Record<string, unknown>;
  const sourcePoints = Array.isArray(row.points)
    ? row.points
    : Array.isArray(payload.points)
      ? payload.points
      : [];
  const points = sourcePoints
    .map((point, pointIndex) => rawPointToMapPoint((point || {}) as Record<string, unknown>, pointIndex))
    .filter((point) => point.longitude && point.latitude);
  const rawType = fieldNumber(row.wayline_type ?? row.waylineType, 0);
  return {
    id: fieldText(row as Record<string, unknown>, ['wayline_id', 'waylineId', 'file_id', 'fileId', 'id'], `wayline-${index + 1}`),
    name: fieldText(row as Record<string, unknown>, ['name', 'wayline_name', 'waylineName'], `航线-${index + 1}`),
    type: rawType === 1 ? '面状航线' : rawType === 2 ? '带状航线' : '点状航线',
    deviceModel: fieldText(row as Record<string, unknown>, ['payload_model_key', 'payloadModelKey', 'device_model_key', 'deviceModelKey'], 'M3TD'),
    updatedAt: formatTime(row.update_time ?? row.updateTime ?? row.create_time ?? row.createTime),
    group: fieldText(row as Record<string, unknown>, ['project_id', 'projectId'], 'mayangbei') === 'mayangbei' ? '麻阳北高速' : '默认分组',
    points,
    issueAvailable: Boolean(row.issue_available ?? row.issueAvailable ?? row.url),
    fileUrl: fieldText(row as Record<string, unknown>, ['url', 'file_url', 'fileUrl']),
    fingerprint: fieldText(row as Record<string, unknown>, ['fingerprint', 'sign']),
    raw: row,
  };
};

const normalizeDock = (row: Record<string, unknown>, index: number): DeviceOption => {
  const sn = fieldText(row, ['dock_sn', 'dockSn', 'device_sn', 'deviceSn', 'sn', 'gateway_sn', 'gatewaySn'], `dock-${index + 1}`);
  return {
    sn,
    name: fieldText(row, ['nickname', 'device_name', 'deviceName', 'name'], sn),
  };
};

function FieldTitle({ children, required }: { children: ReactNode; required?: boolean }) {
  return (
    <div className="mb-1.5 flex items-center gap-1 text-[12px] font-medium text-text-primary">
      {required && <span className="text-red-danger">*</span>}
      <span>{children}</span>
      <Info className="h-3.5 w-3.5 text-text-muted" />
    </div>
  );
}

function SegmentedControl({ value, options, onChange }: { value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <div className="grid h-9 overflow-hidden rounded-md border border-border-default bg-bg-surface" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          type="button"
          key={option}
          onClick={() => onChange(option)}
          className={cn(
            'border-r border-border-default text-sm font-medium text-text-primary transition-colors last:border-r-0',
            value === option ? 'bg-blue-600 text-white' : 'hover:bg-bg-hover'
          )}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

type FlightCheckStage = 'idle' | 'checking' | 'passed' | 'blocked';

const fallbackFlightCheckItems: PreflightItem[] = [
  { id: 'dock-online', name: '机场MQTT在线', status: 'checking', message: '等待后端检测结果' },
  { id: 'runtime-freshness', name: '状态上报新鲜度', status: 'checking', message: '等待后端检测结果' },
  { id: 'drone-position', name: '飞行器定位', status: 'checking', message: '等待后端检测结果' },
  { id: 'drone-battery', name: '飞行器电量', status: 'checking', message: '等待后端检测结果' },
  { id: 'weather', name: '现场气象', status: 'checking', message: '等待后端检测结果' },
  { id: 'control-permission', name: '飞控权限与白名单', status: 'checking', message: '等待后端检测结果' },
];

const itemState = (item: PreflightItem, stage: FlightCheckStage) => {
  const status = String(item.status ?? '').toLowerCase();
  if (stage === 'checking' || status === 'checking') return 'checking';
  if (status === 'blocked' || status === 'failed' || item.blocking) return 'blocked';
  if (status === 'warning' || status === 'warn') return 'warning';
  if (status === 'passed' || status === 'ok' || item.passed) return 'passed';
  return stage === 'passed' ? 'passed' : 'pending';
};

const fieldDisplay = (value: unknown) => {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value === 'object') return '';
  return String(value);
};

function FlightPrecheckPanel({
  stage,
  selectedWaylineName,
  result,
  resultText,
  onClose,
}: {
  stage: FlightCheckStage;
  selectedWaylineName?: string;
  result?: PreflightResult | null;
  resultText?: string;
  onClose: () => void;
}) {
  const items = result?.items?.length ? result.items : result?.checks?.length ? result.checks : fallbackFlightCheckItems;
  const titleText = stage === 'checking'
    ? '正在检查飞行安全条件，请稍候。'
    : stage === 'blocked'
      ? '起飞前检查未通过，飞行任务已被阻断。'
      : result?.warnings?.length
        ? '核心检查通过，但存在需要人工确认的告警。'
        : '起飞前检查通过。';
  const resultTone = stage === 'blocked'
    ? 'border-red-danger/35 bg-red-danger/10 text-red-danger'
    : result?.warnings?.length
      ? 'border-amber-alert/30 bg-amber-alert/10 text-amber-alert'
      : 'border-[#22C55E]/30 bg-[#22C55E]/10 text-[#4ADE80]';

  return (
    <aside className="absolute bottom-4 left-4 top-4 z-20 w-[320px] overflow-hidden rounded-lg border border-border-default bg-[#2A2932]/95 shadow-2xl backdrop-blur-md">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-border-default px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-text-primary">飞行前检查</h2>
            <p className="mt-0.5 text-[11px] text-text-muted">{selectedWaylineName ?? '当前航线'}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full text-text-secondary hover:text-text-primary" aria-label="关闭检查">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 p-4">
          <section className="rounded-lg border border-border-default bg-[#34333D]/80 p-3">
            <div className="text-sm font-semibold text-text-primary">检查项</div>
            <div className="mt-1 text-xs font-medium text-text-secondary">
              {titleText}
            </div>
            <div className="mt-4 space-y-3">
              {items.map((item) => {
                const state = itemState(item, stage);
                const value = fieldDisplay(item.value);
                const threshold = fieldDisplay(item.threshold);
                return (
                  <div key={item.id ?? item.name ?? item.label} className="flex items-start gap-2 text-sm">
                    {state === 'passed' ? (
                      <ShieldCheck className="h-5 w-5 shrink-0 text-[#4ADE80]" />
                    ) : state === 'warning' ? (
                      <Info className="h-5 w-5 shrink-0 text-amber-alert" />
                    ) : state === 'blocked' ? (
                      <X className="h-5 w-5 shrink-0 text-red-danger" />
                    ) : state === 'checking' ? (
                      <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-text-secondary" />
                    ) : (
                      <CircleDashed className="h-5 w-5 shrink-0 text-text-muted" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className={cn('truncate', state === 'passed' ? 'text-text-primary' : state === 'warning' ? 'text-amber-alert' : state === 'blocked' ? 'text-red-danger' : 'text-text-secondary')}>
                        {item.name ?? item.label ?? item.id}
                      </div>
                      {(item.message || value || threshold) && (
                        <div className="mt-0.5 break-words text-[11px] leading-4 text-text-muted">
                          {item.message}
                          {value && <span> 当前值：{value}</span>}
                          {threshold && <span> 阈值：{threshold}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {stage !== 'checking' && (
            <div className={cn('mt-4 rounded-md border px-3 py-2 text-xs font-medium', resultTone)}>
              {resultText || result?.message || (stage === 'blocked' ? '检查未通过。' : '检查通过。')}
            </div>
          )}
        </div>

        {stage !== 'checking' && (
          <div className="space-y-2 border-t border-border-default px-4 py-4">
            {stage === 'passed' && (
              <Link
                to="/flight?mode=control&from=flight-check"
                className="flex h-9 w-full items-center justify-center rounded-md bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500"
              >
                进入虚拟驾驶舱
              </Link>
            )}
            <button type="button" onClick={onClose} className="h-9 w-full rounded-md border border-blue-accent/70 text-sm text-blue-accent hover:bg-blue-accent/10">
              仅关闭
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex h-5 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors',
        checked ? 'justify-end bg-blue-600' : 'justify-start bg-bg-hover'
      )}
    >
      <span className="h-4 w-4 rounded-full bg-white shadow-sm transition-transform" />
    </button>
  );
}

export function FlightPlanCreate() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const workspaceId = getLegacyWorkspaceId();
  const [waylineOptions, setWaylineOptions] = useState<WaylineOption[]>(fallbackWaylines);
  const [deviceOptions, setDeviceOptions] = useState<DeviceOption[]>(fallbackDevices);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');
  const initialWayline = fallbackWaylines.find((item) => item.id === searchParams.get('waylineId')) ?? fallbackWaylines[0];
  const [routeType, setRouteType] = useState(initialWayline?.type ?? '点状航线');
  const [selectedWaylineId, setSelectedWaylineId] = useState(initialWayline?.id ?? '');
  const [deviceSn, setDeviceSn] = useState(fallbackDevices[0]?.sn ?? '');
  const [planName, setPlanName] = useState(`计划飞行_${new Date().toISOString().slice(0, 16).replace(/\D/g, '')}`);
  const [taskType, setTaskType] = useState('自动任务');
  const [executeDate, setExecuteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [executeTime, setExecuteTime] = useState('15:30');
  const [waylineVersion, setWaylineVersion] = useState('');
  const [taskStrategy, setTaskStrategy] = useState('立即执行');
  const [precisionMode, setPrecisionMode] = useState('RTK');
  const [returnAltitude, setReturnAltitude] = useState('120');
  const [smartReturn, setSmartReturn] = useState(false);
  const [autoResume, setAutoResume] = useState(true);
  const [resumeStart, setResumeStart] = useState('08:00');
  const [resumeEnd, setResumeEnd] = useState('18:00');
  const [lostAction, setLostAction] = useState('继续执行');
  const [liveRecord, setLiveRecord] = useState(false);
  const [checkStage, setCheckStage] = useState<FlightCheckStage>('idle');
  const [preflightResult, setPreflightResult] = useState<PreflightResult | null>(null);

  useEffect(() => {
    const loadContext = async () => {
      setLoading(true);
      try {
        const res = await getWaylineMissionContext(workspaceId);
        const remoteWaylines = Array.isArray(res.data?.waylines) ? res.data.waylines.map(normalizeWayline).filter((item) => item.points.length > 0) : [];
        const remoteDocks = Array.isArray(res.data?.docks) ? res.data.docks.map(normalizeDock) : [];
        if (remoteWaylines.length) {
          setWaylineOptions(remoteWaylines);
          const requested = searchParams.get('waylineId');
          const selected = remoteWaylines.find((item) => item.id === requested) ?? remoteWaylines[0];
          setSelectedWaylineId(selected.id);
          setRouteType(selected.type);
          setWaylineVersion(selected.issueAvailable ? 'latest' : '');
          setPlanName(`计划飞行_${selected.name.slice(0, 12)}`);
        }
        if (remoteDocks.length) {
          setDeviceOptions(remoteDocks);
          setDeviceSn(String(res.data?.default_dock_sn ?? res.data?.defaultDockSn ?? remoteDocks[0].sn));
        }
      } catch (error) {
        setSubmitMessage(error instanceof Error ? error.message : '读取航线任务上下文失败，暂用演示数据');
      } finally {
        setLoading(false);
      }
    };
    loadContext();
  }, []);

  const routeTypes = useMemo(() => Array.from(new Set(waylineOptions.map((item) => item.type))), [waylineOptions]);
  const filteredWaylines = useMemo(() => waylineOptions.filter((item) => item.type === routeType), [routeType, waylineOptions]);
  const selectedWayline = useMemo(
    () => filteredWaylines.find((item) => item.id === selectedWaylineId) ?? filteredWaylines[0] ?? waylineOptions[0] ?? fallbackWaylines[0],
    [filteredWaylines, selectedWaylineId, waylineOptions]
  );

  const buildTaskPayload = (execute: boolean) => {
    const executeAt = new Date(`${executeDate}T${executeTime || '00:00'}:00`).getTime();
    return {
      job_id: `front-job-${Date.now()}`,
      name: planName,
      task_name: planName,
      wayline_id: selectedWayline?.id,
      file_id: selectedWayline?.id,
      dock_sn: deviceSn,
      execute,
      execute_time: Number.isFinite(executeAt) ? executeAt : Date.now() + 60_000,
      task_type: taskType === '自动任务' ? 0 : 1,
      wayline_type: selectedWayline?.type.includes('面') ? 1 : selectedWayline?.type.includes('带') ? 2 : 0,
      rth_altitude: Number(returnAltitude) || 120,
      out_of_control_action: lostAction === '返航' ? 1 : 0,
      exit_wayline_when_rc_lost: lostAction === '继续执行' ? 1 : 0,
      simulate_mission: {
        precisionMode,
        smartReturn,
        autoResume,
        resumeStart,
        resumeEnd,
        liveRecord,
      },
    };
  };

  const handleConfirm = async () => {
    if (!waylineVersion || !selectedWayline?.id || !deviceSn || submitting) return;
    setSubmitting(true);
    setSubmitMessage('');
    setPreflightResult(null);
    const executeNow = taskStrategy === '立即执行';
    const payload = buildTaskPayload(executeNow);
    if (taskStrategy === '立即执行') {
      setCheckStage('checking');
    }
    try {
      const preview = await previewFlightTask(payload, workspaceId);
      const previewPreflight = (preview.data?.preflight ?? null) as PreflightResult | null;
      if (previewPreflight) {
        setPreflightResult(previewPreflight);
      }
      const previewOk = Boolean(previewPreflight?.ok ?? previewPreflight?.passed ?? previewPreflight?.ready ?? true);
      if (executeNow && !previewOk) {
        setSubmitMessage(previewPreflight?.message ?? '起飞前检查未通过，任务未创建。');
        setCheckStage('blocked');
        return;
      }
      const created = await createFlightTask(payload, workspaceId);
      const createdPreflight = (created.data?.preflight ?? previewPreflight ?? null) as PreflightResult | null;
      if (createdPreflight) {
        setPreflightResult(createdPreflight);
      }
      const dryRun = Boolean(created.data?.dry_run ?? created.data?.dryRun ?? preview.data?.dry_run ?? preview.data?.dryRun);
      const published = Boolean((created.data?.records as any[])?.some((item) => item?.published));
      const createdOk = Boolean(createdPreflight?.ok ?? createdPreflight?.passed ?? createdPreflight?.ready ?? true);
      setSubmitMessage(
        createdPreflight?.message
          ? `${createdPreflight.message}${dryRun ? ' 当前仍为 dry-run。' : published ? ' 已下发到机场。' : ''}`
          : dryRun ? '任务已创建为 dry-run，飞控真实发布仍关闭。' : published ? '任务已下发到机场。' : '任务已创建。'
      );
      if (executeNow) {
        setCheckStage(createdOk ? 'passed' : 'blocked');
      } else {
        navigate('/plans');
      }
    } catch (error) {
      setSubmitMessage(error instanceof Error ? error.message : '创建飞行任务失败');
      if (executeNow) {
        setCheckStage('blocked');
      }
    } finally {
      setSubmitting(false);
    }
  };
  const handleRouteType = (type: string) => {
    setRouteType(type);
    const next = waylineOptions.find((item) => item.type === type);
    if (next) setSelectedWaylineId(next.id);
  };

  useEffect(() => {
    if (!selectedWayline) {
      setWaylineVersion('');
      return;
    }
    if (selectedWayline.issueAvailable) {
      setWaylineVersion((current) => current || 'latest');
    } else {
      setWaylineVersion('');
    }
  }, [selectedWayline?.id, selectedWayline?.issueAvailable]);

  if (checkStage !== 'idle') {
    return (
      <Layout>
        <div className="relative h-[calc(100vh-44px)] overflow-hidden bg-bg-primary">
          <CesiumMap
            className="absolute inset-0 h-full"
            points={selectedWayline?.points ?? []}
            routePoints={selectedWayline?.points ?? []}
            focus={selectedWayline?.points[0]}
            recenterKey={`precheck-${selectedWayline?.id ?? 'none'}`}
          />
          <div className="pointer-events-none absolute inset-0 bg-black/10" />
          <FlightPrecheckPanel
            stage={checkStage}
            selectedWaylineName={selectedWayline?.name}
            result={preflightResult}
            resultText={submitMessage}
            onClose={() => setCheckStage('idle')}
          />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="flex h-[calc(100vh-44px)] flex-col overflow-hidden bg-bg-primary">
        <header className="flex min-h-[64px] items-center justify-between border-b border-border-default bg-bg-panel/95 px-5 shadow-2xl shadow-black/20">
          <div className="flex items-center gap-3">
            <Link to="/plans" className="flex h-9 w-9 items-center justify-center rounded-md border border-border-default bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-teal-primary/25 bg-teal-primary/10 text-teal-primary">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-text-primary">新建飞行计划</h1>
              <p className="mt-0.5 text-xs text-text-muted">{loading ? '正在读取后端航线和机场...' : '先选择航线类型和航线版本，再配置任务策略与飞行安全参数'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/mission" className="h-9 rounded-md border border-border-default bg-bg-surface px-3 text-sm leading-9 text-text-primary hover:bg-bg-hover">
              去航线规划
            </Link>
            <Link to="/plans" className="h-9 rounded-md border border-border-default bg-bg-surface px-3 text-sm leading-9 text-text-primary hover:bg-bg-hover">
              取消
            </Link>
            <button type="button" disabled={!waylineVersion || submitting} onClick={handleConfirm} className="flex h-9 items-center gap-2 rounded-md bg-blue-600 px-4 text-sm font-medium text-white enabled:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-blue-600/45 disabled:text-white/60">
              {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {submitting ? '提交中' : '确认'}
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[420px_minmax(0,1fr)] gap-0">
          <aside className="flex min-h-0 flex-col border-r border-border-default bg-bg-secondary/95">
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <section className="rounded-lg border border-border-default bg-bg-panel/80 p-3">
                <div className="mb-3 text-sm font-semibold text-text-primary">基础信息</div>
                <div className="space-y-3">
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-text-muted">计划名称</span>
                    <input value={planName} onChange={(event) => setPlanName(event.target.value)} className="h-9 w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary outline-none focus:border-blue-accent/70" />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-text-muted">任务类型</span>
                      <select value={taskType} onChange={(event) => setTaskType(event.target.value)} className="h-9 w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary outline-none focus:border-blue-accent/70">
                        <option>自动任务</option>
                        <option>巡检任务</option>
                        <option>三维测量</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-text-muted">执行设备</span>
                      <select value={deviceSn} onChange={(event) => setDeviceSn(event.target.value)} className="h-9 w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary outline-none focus:border-blue-accent/70">
                        {deviceOptions.map((device) => <option key={device.sn} value={device.sn}>{device.name}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-text-muted">计划日期</span>
                      <input type="date" value={executeDate} onChange={(event) => setExecuteDate(event.target.value)} className="h-9 w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary outline-none focus:border-blue-accent/70" />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-text-muted">执行时间</span>
                      <input type="time" value={executeTime} onChange={(event) => setExecuteTime(event.target.value)} className="h-9 w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary outline-none focus:border-blue-accent/70" />
                    </label>
                  </div>
                </div>
              </section>

              <section className="mt-3 rounded-lg border border-border-default bg-bg-panel/80 p-3">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-sm font-semibold text-text-primary">关联航线</div>
                  <Link to="/mission" className="text-xs text-blue-accent hover:text-blue-accent/80">去规划/编辑</Link>
                </div>
                <FieldTitle>航线类型</FieldTitle>
                <div className="grid grid-cols-2 gap-2">
                  {routeTypes.map((type) => (
                    <button
                      type="button"
                      key={type}
                      onClick={() => handleRouteType(type)}
                      className={cn(
                        'h-9 rounded-md border text-sm transition-colors',
                        routeType === type ? 'border-blue-accent bg-blue-accent/20 text-blue-accent' : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                      )}
                    >
                      {type}
                    </button>
                  ))}
                </div>
                <div className="mt-3 space-y-2">
                  {filteredWaylines.map((wayline) => (
                    <button
                      type="button"
                      key={wayline.id}
                      onClick={() => setSelectedWaylineId(wayline.id)}
                      className={cn(
                        'w-full rounded-md border p-3 text-left transition-colors',
                        selectedWayline?.id === wayline.id ? 'border-blue-accent bg-blue-accent/10' : 'border-border-default bg-bg-surface hover:bg-bg-hover'
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm font-medium text-text-primary">{wayline.name}</span>
                        <span className={cn('shrink-0 rounded border px-1.5 py-0.5 text-[10px]', wayline.issueAvailable ? 'border-[#22C55E]/30 text-[#4ADE80]' : 'border-amber-alert/30 text-amber-alert')}>
                          {wayline.issueAvailable ? 'KMZ就绪' : '待生成'}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-[11px] text-text-muted">
                        <span>{wayline.group}</span>
                        <span>{wayline.updatedAt}</span>
                        <span>{wayline.points.length} 点</span>
                      </div>
                    </button>
                  ))}
                </div>
                <div className="mt-3 rounded-md border border-border-default bg-bg-secondary/60 p-3">
                  <FieldTitle required>航线版本</FieldTitle>
                  <select value={waylineVersion} onChange={(event) => setWaylineVersion(event.target.value)} className="h-9 w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary outline-none focus:border-blue-accent/70">
                    <option value="">请选择</option>
                    <option value="latest" disabled={!selectedWayline?.issueAvailable}>最新版本{selectedWayline?.issueAvailable ? '' : '（请先生成KMZ）'}</option>
                    <option value="locked" disabled={!selectedWayline?.issueAvailable}>已锁定版本</option>
                  </select>
                </div>
              </section>
              {submitMessage && (
                <div className="mt-3 rounded-md border border-amber-alert/30 bg-amber-alert/10 px-3 py-2 text-xs font-medium text-amber-alert">
                  {submitMessage}
                </div>
              )}

              <section className="mt-3 rounded-lg border border-border-default bg-bg-panel/80 p-3">
                <div className="mb-3 text-sm font-semibold text-text-primary">任务参数</div>
                <div className="space-y-3">
                  <div className="rounded-md border border-border-default bg-bg-secondary/60 p-3">
                    <FieldTitle>任务策略</FieldTitle>
                    <SegmentedControl value={taskStrategy} options={['立即执行', '单次定时', '重复定时']} onChange={setTaskStrategy} />
                  </div>
                  <div className="rounded-md border border-border-default bg-bg-secondary/60 p-3">
                    <FieldTitle>任务精度</FieldTitle>
                    <SegmentedControl value={precisionMode} options={['RTK', 'GNSS']} onChange={setPrecisionMode} />
                    <div className="mt-3">
                      <FieldTitle>返航高度（相对起飞点）</FieldTitle>
                      <div className="flex h-9 overflow-hidden rounded-md border border-border-default bg-bg-surface">
                        <input value={returnAltitude} onChange={(event) => setReturnAltitude(event.target.value)} className="min-w-0 flex-1 bg-transparent px-3 text-sm text-text-primary outline-none" />
                        <span className="flex w-10 items-center justify-center border-l border-border-default bg-bg-hover text-sm text-text-primary">m</span>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <FieldTitle>智能返航</FieldTitle>
                      <ToggleSwitch checked={smartReturn} onChange={setSmartReturn} />
                    </div>
                  </div>
                  <div className="rounded-md border border-border-default bg-bg-secondary/60 p-3">
                    <div className="flex items-center justify-between">
                      <FieldTitle>自动断点续飞</FieldTitle>
                      <ToggleSwitch checked={autoResume} onChange={setAutoResume} />
                    </div>
                    <FieldTitle>续飞执行时间段</FieldTitle>
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-md border border-border-default bg-bg-surface px-2 py-2">
                      <input type="time" value={resumeStart} onChange={(event) => setResumeStart(event.target.value)} className="bg-transparent text-center text-sm text-text-primary outline-none" />
                      <span className="text-text-muted">-</span>
                      <input type="time" value={resumeEnd} onChange={(event) => setResumeEnd(event.target.value)} className="bg-transparent text-center text-sm text-text-primary outline-none" />
                    </div>
                  </div>
                  <div className="rounded-md border border-border-default bg-bg-secondary/60 p-3">
                    <FieldTitle>航线飞行中失联</FieldTitle>
                    <select value={lostAction} onChange={(event) => setLostAction(event.target.value)} className="h-9 w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary outline-none focus:border-blue-accent/70">
                      <option>继续执行</option>
                      <option>暂停任务</option>
                      <option>返航</option>
                      <option>原地悬停</option>
                    </select>
                  </div>
                  <div className="rounded-md border border-border-default bg-bg-secondary/60 p-3">
                    <div className="flex items-center justify-between">
                      <FieldTitle>直播录制</FieldTitle>
                      <ToggleSwitch checked={liveRecord} onChange={setLiveRecord} />
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </aside>

          <main className="relative min-h-0 bg-bg-primary">
            <CesiumMap
              className="h-full"
              points={selectedWayline?.points ?? []}
              routePoints={selectedWayline?.points ?? []}
              focus={selectedWayline?.points[0]}
              recenterKey={selectedWayline?.id}
            />
            <div className="absolute left-4 top-4 rounded-md border border-border-default bg-bg-primary/85 px-3 py-2 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Route className="h-4 w-4 text-blue-accent" />{selectedWayline?.name ?? '未选择航线'}
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] text-text-muted">
                <span>{routeType}</span>
                <span>{selectedWayline?.deviceModel}</span>
                <span>{selectedWayline?.points.length ?? 0} 个航点</span>
              </div>
            </div>
            <div className="absolute bottom-4 left-4 rounded-md border border-border-default bg-bg-primary/85 px-3 py-2 text-[11px] text-text-muted backdrop-blur-sm">
              这里只做真实地图预览；航点绘制、面状航线生成、KMZ 构建仍在“航线”页面完成。
            </div>
          </main>
        </div>

        <footer className="flex min-h-[58px] items-center justify-between border-t border-border-default bg-bg-panel/95 px-5">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-alert">
            <Lock className="h-4 w-4" />请提前申请空域，确保飞行安全合规！
          </div>
          <div className="flex items-center gap-2">
            <Link to="/plans" className="h-9 rounded-md border border-border-default bg-bg-surface px-5 text-sm leading-9 text-text-primary hover:bg-bg-hover">取消</Link>
            <button type="button" disabled={!waylineVersion || submitting} onClick={handleConfirm} className="flex h-9 items-center gap-2 rounded-md bg-blue-600 px-5 text-sm font-medium text-white enabled:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-blue-600/45 disabled:text-white/60">
              {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {submitting ? '提交中' : '确认'}
            </button>
          </div>
        </footer>
      </div>
    </Layout>
  );
}

export default FlightPlanCreate;







