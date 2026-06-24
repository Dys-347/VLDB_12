import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  FileUp,
  Layers,
  LocateFixed,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import Layout from '@/components/Layout';
import CesiumMap from '@/components/CesiumMap';
import { cn } from '@/lib/utils';
import {
  getLegacyWorkspaceId,
  getMapContext,
  getMapDeviceStatus,
  getMapElementGroups,
  getMapFlightAreas,
} from '@/api/legacy';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

interface LoadError {
  source: string;
  message: string;
}

interface LegacyGroup {
  id?: string;
  groupId?: string;
  name?: string;
  groupName?: string;
  elements?: unknown[];
  folderElements?: unknown[];
}

function normalizeList<T = unknown>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object') {
    const data = value as Record<string, unknown>;
    const candidates = [
      data.data,
      data.result,
      data.list,
      data.records,
      data.groups,
      data.elementGroups,
      data.flightAreas,
      data.devices,
    ];
    for (const item of candidates) {
      if (Array.isArray(item)) return item as T[];
    }
  }
  return [];
}

function pickFromContext(context: unknown, keys: string[]) {
  if (!context || typeof context !== 'object') return [];
  const data = context as Record<string, unknown>;
  for (const key of keys) {
    const value = data[key] ?? (data.data as Record<string, unknown> | undefined)?.[key];
    const list = normalizeList(value);
    if (list.length) return list;
  }
  return [];
}

function getGroupId(group: LegacyGroup) {
  return group.groupId || group.id || '';
}

function getGroupName(group: LegacyGroup) {
  return group.groupName || group.name || getGroupId(group) || '未命名图层';
}

function getGroupElements(group: LegacyGroup) {
  return normalizeList(group.elements);
}

function formatError(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error || '请求失败');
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

export const LegacyMapWorkspace: React.FC = () => {
  const workspaceId = getLegacyWorkspaceId();
  const [state, setState] = useState<LoadState>('idle');
  const [context, setContext] = useState<unknown>(null);
  const [groups, setGroups] = useState<LegacyGroup[]>([]);
  const [flightAreas, setFlightAreas] = useState<unknown[]>([]);
  const [devices, setDevices] = useState<unknown[]>([]);
  const [errors, setErrors] = useState<LoadError[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [selectedDeviceSn, setSelectedDeviceSn] = useState('');
  const [recenterKey, setRecenterKey] = useState(0);

  const load = useCallback(async () => {
    setState('loading');
    const nextErrors: LoadError[] = [];
    const [contextResult, groupsResult, areasResult, devicesResult] = await Promise.allSettled([
      getMapContext(workspaceId),
      getMapElementGroups(workspaceId),
      getMapFlightAreas(workspaceId),
      getMapDeviceStatus(workspaceId),
    ]);

    const nextContext = contextResult.status === 'fulfilled' ? contextResult.value : null;
    if (contextResult.status === 'rejected') nextErrors.push({ source: 'context', message: formatError(contextResult.reason) });
    if (groupsResult.status === 'rejected') nextErrors.push({ source: 'element-groups', message: formatError(groupsResult.reason) });
    if (areasResult.status === 'rejected') nextErrors.push({ source: 'flight-areas', message: formatError(areasResult.reason) });
    if (devicesResult.status === 'rejected') nextErrors.push({ source: 'device-status', message: formatError(devicesResult.reason) });

    const contextGroups = pickFromContext(nextContext, ['elementGroups', 'groups', 'mapGroups']) as LegacyGroup[];
    const contextAreas = pickFromContext(nextContext, ['flightAreas', 'flightAreaList']) as unknown[];
    const contextDevices = pickFromContext(nextContext, ['deviceStatuses', 'deviceStatus', 'devices']) as unknown[];

    const nextGroups = normalizeList<LegacyGroup>(groupsResult.status === 'fulfilled' ? groupsResult.value : []).length
      ? normalizeList<LegacyGroup>(groupsResult.status === 'fulfilled' ? groupsResult.value : [])
      : contextGroups;
    const nextAreas = normalizeList(areasResult.status === 'fulfilled' ? areasResult.value : []).length
      ? normalizeList(areasResult.status === 'fulfilled' ? areasResult.value : [])
      : contextAreas;
    const nextDevices = normalizeList(devicesResult.status === 'fulfilled' ? devicesResult.value : []).length
      ? normalizeList(devicesResult.status === 'fulfilled' ? devicesResult.value : [])
      : contextDevices;

    setContext(nextContext);
    setGroups(nextGroups);
    setFlightAreas(nextAreas);
    setDevices(nextDevices);
    setErrors(nextErrors);
    setSelectedGroupId((current) => current || getGroupId(nextGroups[0] ?? {}));
    setSelectedDeviceSn((current) => current || String((nextDevices[0] as any)?.deviceSn ?? (nextDevices[0] as any)?.device_sn ?? ''));
    setState(nextErrors.length >= 4 ? 'error' : 'ready');
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedGroup = useMemo(
    () => groups.find((group) => getGroupId(group) === selectedGroupId) ?? groups[0],
    [groups, selectedGroupId]
  );
  const visibleGroups = selectedGroup ? [selectedGroup] : groups;
  const elementCount = groups.reduce((sum, group) => sum + getGroupElements(group).length, 0);
  const contextSummary = useMemo(() => {
    if (!context || typeof context !== 'object') return null;
    const data = context as Record<string, unknown>;
    return {
      groupCount: data.groupCount ?? data.elementGroupCount ?? groups.length,
      pointCount: data.pointCount ?? data.elementCount ?? elementCount,
      flightAreaCount: data.flightAreaCount ?? flightAreas.length,
      deviceCount: data.deviceCount ?? devices.length,
    };
  }, [context, devices.length, elementCount, flightAreas.length, groups.length]);

  const center = { longitude: 114.88, latitude: 30.45, height: 3000 };
  const hasAnyData = groups.length || flightAreas.length || devices.length;

  return (
    <Layout>
      <div className="h-[calc(100dvh-44px)] overflow-hidden bg-bg-primary text-text-primary">
        <div className="grid h-full grid-cols-[300px_minmax(0,1fr)_330px] gap-3 p-3">
          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
            <Panel
              title="旧后端地图接口"
              icon={<Database className="h-4 w-4" />}
              action={
                <button
                  type="button"
                  onClick={load}
                  className="flex h-7 items-center gap-1.5 rounded border border-border-default bg-bg-surface px-2 text-[10px] text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', state === 'loading' && 'animate-spin text-teal-primary')} />
                  刷新
                </button>
              }
            >
              <div className="space-y-2 text-[10px] text-text-secondary">
                <div className="rounded-md border border-border-default bg-bg-surface/50 p-2">
                  <div className="text-text-muted">workspace_id</div>
                  <div className="mt-1 break-all font-mono text-text-primary">{workspaceId}</div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <StatusPill ok={state === 'ready'} text={state === 'loading' ? '读取中' : state === 'error' ? '异常' : '已读取'} />
                  <StatusPill ok={hasAnyData > 0} text={hasAnyData ? '有数据' : '暂无数据'} />
                </div>
                {errors.length > 0 && (
                  <div className="space-y-1 rounded-md border border-amber-alert/25 bg-amber-alert/10 p-2">
                    {errors.map((error) => (
                      <div key={error.source}>
                        <span className="text-amber-alert">{error.source}</span>：{error.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Panel>

            <Panel title="地图元素组" icon={<Layers className="h-4 w-4" />}>
              <div className="space-y-2">
                {groups.map((group) => {
                  const id = getGroupId(group);
                  const active = id === selectedGroupId;
                  return (
                    <button
                      key={id || getGroupName(group)}
                      type="button"
                      onClick={() => {
                        setSelectedGroupId(id);
                        setRecenterKey((value) => value + 1);
                      }}
                      className={cn(
                        'w-full rounded-md border p-2.5 text-left transition-colors',
                        active ? 'border-teal-primary/40 bg-teal-primary/10' : 'border-border-default bg-bg-surface/50 hover:bg-bg-hover'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="truncate text-xs font-medium text-text-primary">{getGroupName(group)}</div>
                        <div className="font-hud text-xs text-teal-primary">{getGroupElements(group).length}</div>
                      </div>
                      <div className="mt-1 break-all text-[10px] text-text-muted">{id || '无 group id'}</div>
                    </button>
                  );
                })}
                {!groups.length && (
                  <div className="rounded-md border border-border-default bg-bg-surface/50 p-3 text-xs text-text-muted">
                    旧后端当前没有返回地图元素组。
                  </div>
                )}
              </div>
            </Panel>

            <Panel title="KML / 元素操作" icon={<FileUp className="h-4 w-4" />}>
              <div className="space-y-2 text-[11px] text-text-secondary">
                <button
                  type="button"
                  disabled={!selectedGroup}
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-border-default bg-bg-surface text-text-secondary hover:bg-bg-hover disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  上传 KML 到当前元素组
                </button>
                <div className="rounded-md border border-border-default bg-bg-surface/50 p-2 leading-5 text-text-muted">
                  第一版先展示入口，不做批量删除。旧接口有删除整组元素能力，但风险较高，后续单独加确认弹窗。
                </div>
              </div>
            </Panel>
          </aside>

          <main className="relative min-h-0 overflow-hidden rounded-lg border border-border-default bg-bg-panel">
            <CesiumMap
              className="h-full min-h-full"
              groups={visibleGroups}
              flightAreas={flightAreas}
              focus={center}
              recenterKey={recenterKey}
            />
            <div className="absolute left-3 top-3 rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 shadow-lg shadow-black/30 backdrop-blur">
              <div className="text-xs font-semibold text-text-primary">旧后端地图覆盖页</div>
              <div className="mt-0.5 text-[10px] text-text-muted">
                元素组 / 飞行区 / 设备飞行区状态
              </div>
            </div>
            <div className="absolute right-3 top-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRecenterKey((value) => value + 1)}
                className="flex h-8 items-center gap-1.5 rounded-md border border-border-default bg-bg-primary/82 px-2.5 text-[11px] text-text-primary backdrop-blur hover:bg-bg-hover"
              >
                <LocateFixed className="h-3.5 w-3.5 text-teal-primary" />
                回到地图
              </button>
            </div>
            {!hasAnyData && state !== 'loading' && (
              <div className="absolute inset-x-6 bottom-6 rounded-lg border border-amber-alert/25 bg-bg-primary/88 p-4 text-sm text-text-secondary backdrop-blur">
                <div className="mb-1 flex items-center gap-2 font-medium text-amber-alert">
                  <AlertTriangle className="h-4 w-4" />
                  旧后端暂无可绘制地图数据
                </div>
                当前页面没有用项目/媒体/模型模拟数据填充。接入真实旧库后，会优先显示 `element-groups` 和 `flight-areas`。
              </div>
            )}
          </main>

          <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pl-1">
            <Panel title="数据统计" icon={<Eye className="h-4 w-4" />}>
              <div className="grid grid-cols-2 gap-2 text-center">
                {[
                  ['元素组', groups.length],
                  ['地图元素', elementCount],
                  ['飞行区', flightAreas.length],
                  ['设备状态', devices.length],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-md border border-border-default bg-bg-surface/50 p-2">
                    <div className="font-hud text-lg text-text-primary">{String(value)}</div>
                    <div className="text-[9px] text-text-muted">{label}</div>
                  </div>
                ))}
              </div>
              {contextSummary && (
                <div className="mt-3 rounded-md border border-border-default bg-bg-surface/50 p-2 text-[10px] leading-5 text-text-muted">
                  <div>context.groupCount：{String(contextSummary.groupCount)}</div>
                  <div>context.pointCount：{String(contextSummary.pointCount)}</div>
                  <div>context.flightAreaCount：{String(contextSummary.flightAreaCount)}</div>
                  <div>context.deviceCount：{String(contextSummary.deviceCount)}</div>
                </div>
              )}
            </Panel>

            <Panel title="飞行区列表" icon={<ShieldCheck className="h-4 w-4" />}>
              <div className="space-y-2">
                {flightAreas.map((area: any, index) => (
                  <div key={area?.areaId ?? area?.id ?? index} className="rounded-md border border-border-default bg-bg-surface/50 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-xs font-medium text-text-primary">{area?.name ?? `飞行区 ${index + 1}`}</div>
                      <span className="rounded border border-teal-primary/30 bg-teal-primary/10 px-1.5 py-0.5 text-[10px] text-teal-primary">
                        {String(area?.type ?? area?.status ?? '未知')}
                      </span>
                    </div>
                    <div className="mt-1 break-all text-[10px] text-text-muted">{area?.areaId ?? area?.id ?? '无 area id'}</div>
                  </div>
                ))}
                {!flightAreas.length && (
                  <div className="rounded-md border border-border-default bg-bg-surface/50 p-3 text-xs text-text-muted">
                    旧后端当前没有返回飞行区。
                  </div>
                )}
              </div>
            </Panel>

            <Panel title="设备飞行区状态" icon={<Radio className="h-4 w-4" />}>
              <div className="space-y-2">
                {devices.map((device: any, index) => {
                  const sn = String(device?.deviceSn ?? device?.device_sn ?? device?.sn ?? `device-${index + 1}`);
                  const selected = sn === selectedDeviceSn;
                  return (
                    <button
                      key={sn}
                      type="button"
                      onClick={() => setSelectedDeviceSn(sn)}
                      className={cn(
                        'w-full rounded-md border p-2.5 text-left transition-colors',
                        selected ? 'border-teal-primary/40 bg-teal-primary/10' : 'border-border-default bg-bg-surface/50 hover:bg-bg-hover'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="truncate text-xs font-medium text-text-primary">
                          {device?.nickname ?? device?.deviceName ?? sn}
                        </div>
                        <StatusPill ok={device?.online !== false} text={device?.online === false ? '离线' : '在线'} />
                      </div>
                      <div className="mt-1 break-all text-[10px] text-text-muted">{sn}</div>
                      <div className="mt-1 text-[10px] text-text-secondary">
                        同步状态：{String(device?.flightAreaStatus?.syncStatus ?? device?.syncStatus ?? '未知')}
                      </div>
                    </button>
                  );
                })}
                {!devices.length && (
                  <div className="rounded-md border border-border-default bg-bg-surface/50 p-3 text-xs text-text-muted">
                    旧后端当前没有返回设备飞行区状态。
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={!selectedDeviceSn || !flightAreas.length}
                className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-teal-primary/30 bg-teal-primary/10 text-xs text-teal-primary hover:bg-teal-primary/15 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                同步飞行区到所选设备
              </button>
            </Panel>

            <Panel title="当前覆盖范围" icon={<MapPin className="h-4 w-4" />}>
              <div className="space-y-2 text-[10px] text-text-secondary">
                {[
                  ['已覆盖', '元素组、元素展示、飞行区展示、设备同步状态展示'],
                  ['下一步', 'KML 上传、飞行区同步按钮接真实 POST 接口'],
                  ['未放入', '项目/标段/媒体/AI/模型/航线编辑综合工作台'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md border border-border-default bg-bg-surface/50 p-2">
                    <div className="text-text-primary">{label}</div>
                    <div className="mt-1 leading-5 text-text-muted">{value}</div>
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

export default LegacyMapWorkspace;
