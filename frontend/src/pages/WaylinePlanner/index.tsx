import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  Box,
  ChevronDown,
  Circle,
  Crosshair,
  Edit3,
  EllipsisVertical,
  FilePlus2,
  Folder,
  Grid2X2,
  Layers,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Route,
  ScanLine,
  Search,
  SlidersHorizontal,
  Spline,
  Square,
  Star,
  UploadCloud,
  Waypoints,
  X,
} from 'lucide-react';
import Layout from '@/components/Layout';
import CesiumMap, { type CesiumMapPoint } from '@/components/CesiumMap';
import { buildWaylineKmz, createWaylineDraft, listWaylineFiles, type WaylineRecord } from '@/api/wayline';
import { getLegacyWorkspaceId } from '@/api/legacy';
import { wgs84ToGcj02 } from '@/lib/coordinates';
import { cn } from '@/lib/utils';

interface WaylineItem {
  id: string;
  name: string;
  group: string;
  type: '正射建图' | '倾斜建模' | '带状航线' | '航点巡检' | '面状巡检';
  aircraft: string;
  updatedAt: string;
  points: CesiumMapPoint[];
  status?: string;
  issueAvailable?: boolean;
  fileUrl?: string;
  fingerprint?: string;
  raw?: WaylineRecord;
}

interface WaylineTypeOption {
  id: WaylineItem['type'];
  label: string;
  category: 'survey' | 'patrol';
  icon: ReactNode;
  desc: string;
}

const fallbackGroups = [
  { id: 'default', name: '默认分组', count: 4 },
  { id: 'mayan', name: '麻阳北高速', count: 3 },
];

const aircraftOptions = ['M3TD', 'DJI Dock2 / M3TD', '砥李西一标机场'];

const waylineTypes: WaylineTypeOption[] = [
  { id: '正射建图', label: '正射建图', category: 'survey', icon: <ScanLine className="h-6 w-6" />, desc: '规则网格采集，适合正射影像和二维拼图。' },
  { id: '倾斜建模', label: '倾斜建模', category: 'survey', icon: <Layers className="h-6 w-6" />, desc: '多角度采集，适合三维重建和实景模型。' },
  { id: '带状航线', label: '带状航线', category: 'survey', icon: <Spline className="h-6 w-6" />, desc: '沿道路、边坡、河道等线性对象生成采集带。' },
  { id: '航点巡检', label: '航点巡检', category: 'patrol', icon: <Waypoints className="h-6 w-6" />, desc: '按点位执行拍照、悬停、云台角度等巡检动作。' },
  { id: '面状巡检', label: '面状巡检', category: 'patrol', icon: <Route className="h-6 w-6" />, desc: '在指定区域内覆盖巡检，适合工区和场站。' },
];

const waylines: WaylineItem[] = [
  {
    id: 'wl-k30-k32',
    name: 'K30-K32(四号机场)',
    group: '默认分组',
    type: '航点巡检',
    aircraft: 'M3TD',
    updatedAt: '2026-06-17 11:33',
    points: [
      { id: 'k30-1', name: 'K30', longitude: 117.2043, latitude: 31.8052, altitude: 95 },
      { id: 'k30-2', name: 'K31', longitude: 117.2119, latitude: 31.8145, altitude: 95 },
      { id: 'k30-3', name: 'K32', longitude: 117.2193, latitude: 31.8243, altitude: 95 },
    ],
  },
  {
    id: 'wl-k2-k8-01',
    name: 'K2-K8（一号机场）',
    group: '默认分组',
    type: '带状航线',
    aircraft: 'M3TD',
    updatedAt: '2026-06-17 11:32',
    points: [
      { id: 'k2-1', name: 'K2', longitude: 117.1984, latitude: 31.8117, altitude: 90 },
      { id: 'k2-2', name: 'K5', longitude: 117.2077, latitude: 31.8178, altitude: 90 },
      { id: 'k2-3', name: 'K8', longitude: 117.2164, latitude: 31.8239, altitude: 90 },
    ],
  },
  {
    id: 'wl-k2-k8-02',
    name: 'K2-K8',
    group: '默认分组',
    type: '航点巡检',
    aircraft: 'M3TD',
    updatedAt: '2026-06-16 16:40',
    points: [
      { id: 'k28-1', name: '起点', longitude: 117.2102, latitude: 31.8038, altitude: 90 },
      { id: 'k28-2', name: '中点', longitude: 117.2196, latitude: 31.8102, altitude: 90 },
      { id: 'k28-3', name: '终点', longitude: 117.2295, latitude: 31.8174, altitude: 90 },
    ],
  },
  {
    id: 'wl-upload-202606151107',
    name: '上传航线_202606151107',
    group: '默认分组',
    type: '面状巡检',
    aircraft: 'M3TD',
    updatedAt: '2026-06-15 11:08',
    points: [
      { id: 'u1', name: 'A', longitude: 117.2018, latitude: 31.8221, altitude: 105 },
      { id: 'u2', name: 'B', longitude: 117.2122, latitude: 31.8272, altitude: 105 },
      { id: 'u3', name: 'C', longitude: 117.2228, latitude: 31.8218, altitude: 105 },
      { id: 'u4', name: 'D', longitude: 117.2134, latitude: 31.8153, altitude: 105 },
    ],
  },
  {
    id: 'wl-mayan-01',
    name: '麻阳北K0-K4日常巡查',
    group: '麻阳北高速',
    type: '航点巡检',
    aircraft: 'M3TD',
    updatedAt: '2026-06-18 09:12',
    points: [
      { id: 'my1', name: 'MY-1', longitude: 117.1946, latitude: 31.8061, altitude: 90 },
      { id: 'my2', name: 'MY-2', longitude: 117.2031, latitude: 31.8124, altitude: 90 },
      { id: 'my3', name: 'MY-3', longitude: 117.2115, latitude: 31.8181, altitude: 90 },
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

const groupNameFor = (row: Record<string, unknown>) => {
  const projectId = fieldText(row, ['project_id', 'projectId']);
  if (projectId === 'mayangbei') return '麻阳北高速';
  return fieldText(row, ['group_name', 'groupName', 'group_id', 'groupId'], '默认分组');
};

const typeNameFor = (row: Record<string, unknown>): WaylineItem['type'] => {
  const raw = fieldNumber(row.wayline_type ?? row.waylineType, 0);
  if (raw === 1) return '面状巡检';
  if (raw === 2) return '带状航线';
  return '航点巡检';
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

const normalizeWayline = (row: WaylineRecord, index: number): WaylineItem => {
  const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Record<string, unknown>;
  const sourcePoints = Array.isArray(row.points)
    ? row.points
    : Array.isArray(payload.points)
      ? payload.points
      : [];
  const points = sourcePoints
    .map((point, pointIndex) => rawPointToMapPoint((point || {}) as Record<string, unknown>, pointIndex))
    .filter((point) => point.longitude && point.latitude);
  const waylineId = fieldText(row as Record<string, unknown>, ['wayline_id', 'waylineId', 'file_id', 'fileId', 'id'], `wayline-${index + 1}`);
  return {
    id: waylineId,
    name: fieldText(row as Record<string, unknown>, ['name', 'wayline_name', 'waylineName'], `航线-${index + 1}`),
    group: groupNameFor(row as Record<string, unknown>),
    type: typeNameFor(row as Record<string, unknown>),
    aircraft: fieldText(row as Record<string, unknown>, ['payload_model_key', 'payloadModelKey', 'device_model_key', 'deviceModelKey'], 'M3TD'),
    updatedAt: formatTime(row.update_time ?? row.updateTime ?? row.create_time ?? row.createTime),
    points,
    status: fieldText(row as Record<string, unknown>, ['status'], ''),
    issueAvailable: Boolean(row.issue_available ?? row.issueAvailable ?? row.url),
    fileUrl: fieldText(row as Record<string, unknown>, ['url', 'file_url', 'fileUrl']),
    fingerprint: fieldText(row as Record<string, unknown>, ['fingerprint', 'sign']),
    raw: row,
  };
};

function IconButton({ children, active, label }: { children: ReactNode; active?: boolean; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-md border border-border-default bg-bg-surface text-text-secondary transition hover:border-blue-accent/60 hover:text-text-primary',
        active && 'border-blue-accent bg-blue-accent/20 text-blue-accent'
      )}
    >
      {children}
    </button>
  );
}

function SelectBox({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      className={cn(
        'flex h-8 min-w-0 items-center justify-between gap-2 rounded-md border border-border-default bg-[#3B3A42]/90 px-3 text-left text-xs text-text-secondary hover:bg-bg-hover',
        className
      )}
    >
      <span className="truncate">{children}</span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
    </button>
  );
}

function FormLabel({ children, required }: { children: ReactNode; required?: boolean }) {
  return (
    <div className="mb-2 flex items-center gap-1 text-[12px] font-medium text-text-primary">
      {required && <span className="text-red-danger">*</span>}
      <span>{children}</span>
    </div>
  );
}

function MapToolbar() {
  return (
    <>
      <div className="absolute right-5 top-5 z-10 flex flex-col gap-2">
        <IconButton label="搜索"><Search className="h-5 w-5" /></IconButton>
        <IconButton label="定位"><MapPin className="h-5 w-5" /></IconButton>
        <IconButton label="绘制航线"><Route className="h-5 w-5" /></IconButton>
        <IconButton label="矩形范围"><Square className="h-5 w-5" /></IconButton>
        <IconButton label="圆形范围"><Circle className="h-5 w-5" /></IconButton>
        <IconButton label="图层"><Grid2X2 className="h-5 w-5" /></IconButton>
      </div>
      <div className="absolute bottom-5 right-5 z-10 flex flex-col items-center gap-2">
        <IconButton label="指南针"><Navigation className="h-5 w-5 text-red-danger" /></IconButton>
        <IconButton label="测量"><ScanLine className="h-5 w-5" /></IconButton>
        <button type="button" className="h-8 rounded-md border border-border-default bg-bg-surface px-2 text-sm font-semibold text-text-primary">2D</button>
        <IconButton label="回到中心"><Crosshair className="h-5 w-5" /></IconButton>
        <div className="overflow-hidden rounded-md border border-border-default bg-bg-surface">
          <button type="button" className="flex h-8 w-8 items-center justify-center border-b border-border-default text-text-primary"><Plus className="h-5 w-5" /></button>
          <button type="button" className="flex h-8 w-8 items-center justify-center text-text-primary"><Minus className="h-5 w-5" /></button>
        </div>
        <IconButton label="底图"><Layers className="h-5 w-5" /></IconButton>
      </div>
    </>
  );
}

const waylineMenuItems = ['下载', '锁定', '星标', '复制', '移动', '删除'];

function WaylineCard({
  item,
  active,
  menuOpen,
  onSelect,
  onMenuToggle,
}: {
  item: WaylineItem;
  active: boolean;
  menuOpen: boolean;
  onSelect: () => void;
  onMenuToggle: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        'group relative w-full cursor-pointer rounded-lg border bg-[#302F38]/90 px-3 py-3 text-left transition hover:border-blue-accent/60 hover:bg-[#363540]',
        active ? 'border-blue-accent shadow-[0_0_0_1px_rgba(58,125,255,0.28)]' : 'border-border-default'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <Route className="h-4 w-4 shrink-0 text-text-secondary" />
            <span className="truncate">{item.name}</span>
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-text-secondary">
            <span className="flex items-center gap-1"><LocateFixed className="h-3.5 w-3.5" />{item.aircraft}</span>
            <span>{item.updatedAt}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-text-secondary">
          <button
            type="button"
            aria-label="编辑航线"
            className="rounded p-1 hover:bg-bg-hover hover:text-blue-accent"
            onClick={(event) => event.stopPropagation()}
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="更多操作"
            className={cn('rounded p-1 hover:bg-bg-hover hover:text-text-primary', menuOpen && 'bg-bg-hover text-text-primary')}
            onClick={(event) => {
              event.stopPropagation();
              onMenuToggle();
            }}
          >
            <EllipsisVertical className="h-4 w-4" />
          </button>
        </div>
      </div>
      {menuOpen && (
        <div
          className="absolute right-3 top-10 z-20 w-[74px] overflow-hidden rounded-md border border-border-default bg-[#3A3942] py-1 shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          {waylineMenuItems.map((label) => (
            <button
              type="button"
              key={label}
              className={cn(
                'block h-8 w-full px-3 text-left text-xs text-text-primary hover:bg-bg-hover',
                label === '删除' && 'text-red-danger hover:bg-red-danger/10'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function WaylineListPanel({
  selectedGroup,
  setSelectedGroup,
  selectedId,
  setSelectedId,
  onCreate,
  waylineItems,
  groups,
  loading,
}: {
  selectedGroup: string;
  setSelectedGroup: (value: string) => void;
  selectedId: string;
  setSelectedId: (value: string) => void;
  onCreate: () => void;
  waylineItems: WaylineItem[];
  groups: { id: string; name: string; count: number }[];
  loading: boolean;
}) {
  const filteredWaylines = useMemo(() => waylineItems.filter((item) => item.group === selectedGroup), [selectedGroup, waylineItems]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  return (
    <aside className="absolute bottom-4 left-4 top-4 z-10 w-[520px] overflow-hidden rounded-lg border border-border-default bg-[#25242C]/95 shadow-2xl backdrop-blur-md">
      <div className="flex h-full flex-col">
        <div className="border-b border-border-default px-4 py-4">
          <h1 className="text-base font-semibold text-text-primary">航线</h1>
          {loading && <div className="mt-1 text-[11px] text-text-muted">正在读取后端航线...</div>}
          <div className="mt-4 flex items-center gap-2">
            <div className="flex h-8 flex-1 items-center gap-2 rounded-md border border-border-default bg-[#3B3A42]/90 px-3 text-xs text-text-secondary">
              <span className="truncate">航线名称</span>
              <Search className="ml-auto h-3.5 w-3.5" />
            </div>
            <SelectBox className="w-[118px]">航线类型</SelectBox>
            <SelectBox className="w-[112px]">飞行器</SelectBox>
            <IconButton label="锁定"><Lock className="h-4 w-4" /></IconButton>
            <IconButton label="收藏"><Star className="h-4 w-4" /></IconButton>
            <IconButton label="排序"><SlidersHorizontal className="h-4 w-4" /></IconButton>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[200px_1fr] gap-3 p-4">
          <section className="flex min-h-0 flex-col rounded-lg border border-border-default bg-[#20202A]/70">
            <div className="flex h-10 items-center justify-between border-b border-border-default px-3 text-xs text-text-secondary">
              <span>全部分组</span>
              <FilePlus2 className="h-4 w-4" />
            </div>
            <div className="space-y-2 p-2">
              {groups.map((group) => (
                <button
                  type="button"
                  key={group.id}
                  onClick={() => {
                    setSelectedGroup(group.name);
                    setOpenMenuId(null);
                  }}
                  className={cn(
                    'flex h-9 w-full items-center gap-2 rounded-md border px-3 text-left text-sm transition',
                    selectedGroup === group.name
                      ? 'border-blue-accent bg-blue-accent/10 text-text-primary'
                      : 'border-transparent text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  )}
                >
                  <Folder className="h-4 w-4 shrink-0" />
                  <span className="truncate">{group.name}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="flex min-h-0 flex-col">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0 text-xs text-text-secondary">当前分组：<span className="text-text-primary">{selectedGroup}</span></div>
              <button
                type="button"
                onClick={onCreate}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-blue-accent px-3 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                创建航线
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              {filteredWaylines.map((item) => (
                <WaylineCard
                  key={item.id}
                  item={item}
                  active={selectedId === item.id}
                  menuOpen={openMenuId === item.id}
                  onSelect={() => {
                    setSelectedId(item.id);
                    setOpenMenuId(null);
                  }}
                  onMenuToggle={() => setOpenMenuId((current) => (current === item.id ? null : item.id))}
                />
              ))}
              {filteredWaylines.length === 0 && (
                <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-border-default text-xs text-text-secondary">
                  当前分组暂无航线
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </aside>
  );
}

function WaylineDetailPanel({
  item,
  onClose,
  onBuildKmz,
  building,
}: {
  item: WaylineItem;
  onClose: () => void;
  onBuildKmz: () => void;
  building: boolean;
}) {
  const meta = {
    version: item.id === 'wl-k30-k32' ? '20260617113350' : item.updatedAt.replaceAll('-', '').replaceAll(':', '').replaceAll(' ', '').slice(0, 14),
    creator: item.id === 'wl-k30-k32' ? '吴哥哥' : '系统导入',
    duration: item.id === 'wl-k30-k32' ? '4m 42s' : '3m 18s',
    length: item.id === 'wl-k30-k32' ? '4.24 km' : '2.86 km',
    waypoints: item.id === 'wl-k30-k32' ? '22' : String(Math.max(8, item.points.length * 4)),
    photos: item.fingerprint ? '已生成' : '未生成',
    dock: item.id === 'wl-k30-k32' ? '麻阳北1' : '砥李西一标',
  };

  return (
    <aside className="absolute left-[552px] top-4 z-10 w-[320px] overflow-hidden rounded-lg border border-border-default bg-[#2A2932]/95 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-border-default px-4 py-3">
        <h2 className="min-w-0 truncate text-base font-semibold text-text-primary">{item.name}</h2>
        <button type="button" onClick={onClose} className="rounded-full text-text-secondary hover:text-text-primary" aria-label="关闭航线详情">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-4 p-4">
        <div className="grid grid-cols-[70px_1fr] gap-y-3 text-sm">
          <span className="text-text-secondary">航线类型</span>
          <span className="font-medium text-text-primary">{item.type}</span>
          <span className="text-text-secondary">飞行器</span>
          <span className="text-text-primary">{item.aircraft}</span>
          <span className="text-text-secondary">绘制人员</span>
          <span className="text-text-primary">{meta.creator}</span>
          <span className="text-text-secondary">修改时间</span>
          <span className="text-text-primary">{item.updatedAt}</span>
          <span className="text-text-secondary">KMZ状态</span>
          <span className={item.issueAvailable ? 'font-medium text-[#4ADE80]' : 'font-medium text-amber-alert'}>
            {item.issueAvailable ? '可下发' : '待生成'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border border-border-default bg-[#363540]/80 p-3">
            <div className="flex items-center justify-between text-xs text-text-secondary"><span>预计总时长</span><Circle className="h-3.5 w-3.5" /></div>
            <div className="mt-1 text-lg font-semibold text-text-primary">{meta.duration}</div>
          </div>
          <div className="rounded-md border border-border-default bg-[#363540]/80 p-3">
            <div className="flex items-center justify-between text-xs text-text-secondary"><span>航线长度</span><Navigation className="h-3.5 w-3.5" /></div>
            <div className="mt-1 text-lg font-semibold text-text-primary">{meta.length}</div>
          </div>
          <div className="rounded-md border border-border-default bg-[#363540]/80 p-3">
            <div className="flex items-center justify-between text-xs text-text-secondary"><span>总航点数</span><MapPin className="h-3.5 w-3.5" /></div>
            <div className="mt-1 text-lg font-semibold text-text-primary">{meta.waypoints}</div>
          </div>
          <div className="rounded-md border border-border-default bg-[#363540]/80 p-3">
            <div className="flex items-center justify-between text-xs text-text-secondary"><span>总照片数</span><Box className="h-3.5 w-3.5" /></div>
            <div className="mt-1 text-lg font-semibold text-text-primary">{meta.photos}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <SelectBox className="h-8 flex-1 text-text-primary">{meta.version}</SelectBox>
          <span className={cn('rounded px-2 py-1 text-xs font-medium', item.issueAvailable ? 'bg-[#22C55E]/20 text-[#4ADE80]' : 'bg-amber-alert/15 text-amber-alert')}>
            {item.issueAvailable ? '最新版本' : '未生成KMZ'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <SelectBox className="h-9 flex-1 text-text-primary">{meta.dock}</SelectBox>
          {!item.issueAvailable && (
            <button
              type="button"
              onClick={onBuildKmz}
              disabled={building}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-blue-accent/70 px-3 text-xs font-semibold text-blue-accent hover:bg-blue-accent/10 disabled:cursor-wait disabled:opacity-60"
            >
              <FilePlus2 className="h-4 w-4" />
              {building ? '生成中' : '生成KMZ'}
            </button>
          )}
          <Link
            to={`/plans/new?waylineId=${encodeURIComponent(item.id)}`}
            className={cn(
              'flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-white',
              item.issueAvailable ? 'bg-blue-accent hover:bg-blue-500' : 'pointer-events-none bg-blue-accent/45 text-white/60'
            )}
          >
            <Navigation className="h-4 w-4" />
            发起飞行
          </Link>
        </div>
      </div>
    </aside>
  );
}

function CreateTypeCard({ option, active, onClick }: { option: WaylineTypeOption; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={option.desc}
      className={cn(
        'flex h-[68px] flex-col items-center justify-center gap-1 rounded-md border bg-[#47464F]/75 text-xs text-text-primary transition hover:border-blue-accent/70 hover:bg-[#50505A]',
        active && 'border-blue-accent bg-blue-accent/20 text-white shadow-[0_0_0_1px_rgba(58,125,255,0.32)]'
      )}
    >
      <span className={cn('text-text-primary', active && 'text-blue-accent')}>{option.icon}</span>
      <span>{option.label}</span>
    </button>
  );
}

function CreateWaylinePanel({
  onCancel,
  selectedType,
  setSelectedType,
  selectedAircraft,
  setSelectedAircraft,
}: {
  onCancel: () => void;
  selectedType: WaylineItem['type'] | '';
  setSelectedType: (value: WaylineItem['type']) => void;
  selectedAircraft: string;
  setSelectedAircraft: (value: string) => void;
}) {
  const canNext = Boolean(selectedAircraft && selectedType);
  const surveyTypes = waylineTypes.filter((item) => item.category === 'survey');
  const patrolTypes = waylineTypes.filter((item) => item.category === 'patrol');

  return (
    <aside className="absolute bottom-4 left-4 top-4 z-10 w-[336px] overflow-hidden rounded-lg border border-border-default bg-[#2A2932]/95 shadow-2xl backdrop-blur-md">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-border-default px-4 py-4">
          <h1 className="text-base font-semibold text-text-primary">创建新航线</h1>
          <button type="button" onClick={onCancel} className="rounded-full text-text-secondary hover:text-text-primary">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <section>
            <FormLabel>选择航线分组</FormLabel>
            <SelectBox className="h-9 w-full">默认分组</SelectBox>
          </section>

          <section>
            <FormLabel required>选择飞行器</FormLabel>
            <div className="grid grid-cols-1 gap-2">
              {aircraftOptions.map((aircraft) => (
                <button
                  type="button"
                  key={aircraft}
                  onClick={() => setSelectedAircraft(aircraft)}
                  className={cn(
                    'flex h-9 items-center justify-between rounded-md border px-3 text-xs transition',
                    selectedAircraft === aircraft
                      ? 'border-blue-accent bg-blue-accent/20 text-white'
                      : 'border-border-default bg-[#3B3A42]/90 text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  )}
                >
                  <span>{aircraft}</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </section>

          <section>
            <FormLabel required>航线类型</FormLabel>
            <div className="rounded-md border border-border-default bg-[#302F38]/70 p-2">
              <div className="mb-2 text-[11px] text-text-secondary">测绘航线</div>
              <div className="grid grid-cols-3 gap-2">
                {surveyTypes.map((option) => (
                  <CreateTypeCard key={option.id} option={option} active={selectedType === option.id} onClick={() => setSelectedType(option.id)} />
                ))}
              </div>
            </div>
            <div className="mt-2 rounded-md border border-border-default bg-[#302F38]/70 p-2">
              <div className="mb-2 text-[11px] text-text-secondary">巡查航线</div>
              <div className="grid grid-cols-2 gap-2">
                {patrolTypes.map((option) => (
                  <CreateTypeCard key={option.id} option={option} active={selectedType === option.id} onClick={() => setSelectedType(option.id)} />
                ))}
              </div>
            </div>
          </section>

          <section>
            <FormLabel>导入航飞范围</FormLabel>
            <button
              type="button"
              className="flex h-[140px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-border-default bg-[#45444D]/80 text-center text-xs text-text-secondary transition hover:border-blue-accent/70 hover:text-text-primary"
            >
              <UploadCloud className="mb-3 h-8 w-8 text-text-secondary" />
              <span className="text-sm text-text-primary">格式支持：KML</span>
              <span className="mt-2">请保证数据仅存在一个多边形</span>
            </button>
          </section>

          {selectedType && (
            <section className="rounded-md border border-blue-accent/30 bg-blue-accent/10 p-3 text-xs leading-5 text-text-secondary">
              <div className="mb-1 font-semibold text-blue-accent">{selectedType}</div>
              {waylineTypes.find((item) => item.id === selectedType)?.desc}
            </section>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border-default px-4 py-3">
          <button type="button" onClick={onCancel} className="h-8 rounded-md border border-border-default bg-bg-surface px-5 text-sm text-text-primary hover:bg-bg-hover">
            取消
          </button>
          <button
            type="button"
            disabled={!canNext}
            className={cn(
              'h-8 rounded-md px-5 text-sm font-medium text-white',
              canNext ? 'bg-blue-accent hover:bg-blue-500' : 'cursor-not-allowed bg-blue-accent/45 text-white/60'
            )}
          >
            下一步
          </button>
        </div>
      </div>
    </aside>
  );
}

export function WaylinePlanner() {
  const workspaceId = getLegacyWorkspaceId();
  const [remoteWaylines, setRemoteWaylines] = useState<WaylineItem[]>(waylines);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState('默认分组');
  const [selectedId, setSelectedId] = useState(waylines[0].id);
  const [selectedType, setSelectedType] = useState<WaylineItem['type'] | ''>('');
  const [selectedAircraft, setSelectedAircraft] = useState('');
  const [detailOpen, setDetailOpen] = useState(true);
  const [buildingId, setBuildingId] = useState('');

  const loadWaylines = async () => {
    setLoading(true);
    try {
      const res = await listWaylineFiles(workspaceId);
      const rows = Array.isArray(res.data) ? res.data : [];
      const normalized = rows.map(normalizeWayline).filter((item) => item.points.length > 0);
      const next = normalized.length ? normalized : waylines;
      setRemoteWaylines(next);
      if (!next.some((item) => item.id === selectedId)) {
        setSelectedId(next[0]?.id ?? '');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '读取后端航线失败，暂用演示数据');
      setRemoteWaylines(waylines);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWaylines();
  }, []);

  const groupOptions = useMemo(() => {
    const map = new Map<string, number>();
    remoteWaylines.forEach((item) => map.set(item.group, (map.get(item.group) ?? 0) + 1));
    const groups = Array.from(map.entries()).map(([name, count], index) => ({ id: `${index}-${name}`, name, count }));
    return groups.length ? groups : fallbackGroups;
  }, [remoteWaylines]);

  useEffect(() => {
    if (!groupOptions.some((group) => group.name === selectedGroup)) {
      setSelectedGroup(groupOptions[0]?.name ?? '默认分组');
    }
  }, [groupOptions, selectedGroup]);

  const selectedWayline = remoteWaylines.find((item) => item.id === selectedId) ?? remoteWaylines[0] ?? waylines[0];
  const mapPoints = selectedWayline.points.map((point, index) => ({
    ...point,
    name: index === 0 ? selectedWayline.name : point.name,
    color: index === 0 ? '#00C9A7' : '#25D0FF',
  }));

  const focus = creating
    ? { longitude: 113.9981, latitude: 30.8316, height: 1800 }
    : { ...(selectedWayline.points[0] ?? { longitude: 113.9981, latitude: 30.8316 }), height: 1800 };

  const handleBuildKmz = async () => {
    if (!selectedWayline?.id) return;
    setBuildingId(selectedWayline.id);
    setNotice('');
    try {
      await buildWaylineKmz(selectedWayline.id, {}, workspaceId);
      setNotice('KMZ 已生成，可以发起飞行计划。');
      await loadWaylines();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '生成 KMZ 失败');
    } finally {
      setBuildingId('');
    }
  };

  const handleCreateDemoWayline = async () => {
    const id = `front-wayline-${Date.now()}`;
    setBuildingId(id);
    setNotice('');
    try {
      await createWaylineDraft({
        wayline_id: id,
        name: '麻城北机场快速测试航线',
        project_id: 'mayangbei',
        section_id: 'section1',
        coordinate_system: 'GCJ02',
        height: 120,
        speed: 8,
        points: [
          { longitude: 113.99799902, latitude: 30.83158007, actions: [{ type: 'take_photo', payload_index: '53-0-0' }] },
          { longitude: 113.99829902, latitude: 30.83188007, actions: [] },
          { longitude: 113.99859902, latitude: 30.83158007, actions: [{ type: 'take_photo', payload_index: '53-0-0' }] },
        ],
      }, workspaceId);
      await buildWaylineKmz(id, {}, workspaceId);
      setNotice('已创建并生成一条快速测试航线。');
      await loadWaylines();
      setSelectedId(id);
      setDetailOpen(true);
      setCreating(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '创建测试航线失败');
    } finally {
      setBuildingId('');
    }
  };

  return (
    <Layout className="bg-[#15151B]">
      <div className="relative h-[calc(100dvh-44px)] min-h-[720px] overflow-hidden bg-[#171821]">
        <CesiumMap
          className="absolute inset-0 h-full min-h-0"
          points={mapPoints}
          routePoints={selectedWayline.points}
          focus={focus}
          recenterKey={`${creating ? 'create' : selectedId}-${selectedType || 'none'}`}
        />
                <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(circle at center, rgba(0,0,0,0) 0%, rgba(8,10,16,0.04) 44%, rgba(8,10,16,0.32) 100%)' }}
        />

        {creating ? (
          <>
            <CreateWaylinePanel
              onCancel={() => setCreating(false)}
              selectedType={selectedType}
              setSelectedType={setSelectedType}
              selectedAircraft={selectedAircraft}
              setSelectedAircraft={setSelectedAircraft}
            />
            <div className="absolute left-[372px] top-4 z-10 w-[300px] rounded-lg border border-border-default bg-[#2A2932]/95 p-4 text-sm shadow-2xl backdrop-blur-md">
              <div className="font-semibold text-text-primary">快速联调</div>
              <div className="mt-2 text-xs leading-5 text-text-secondary">先生成一条基于现场坐标的三点测试航线，用来验证 KMZ 和飞控任务链路。</div>
              <button
                type="button"
                onClick={handleCreateDemoWayline}
                disabled={Boolean(buildingId)}
                className="mt-3 h-9 w-full rounded-md bg-blue-accent text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-wait disabled:bg-blue-accent/50"
              >
                {buildingId ? '处理中...' : '创建测试航线并生成KMZ'}
              </button>
            </div>
          </>
        ) : (
          <>
            <WaylineListPanel
              selectedGroup={selectedGroup}
              setSelectedGroup={setSelectedGroup}
              selectedId={selectedId}
              setSelectedId={(id) => {
                setSelectedId(id);
                setDetailOpen(true);
              }}
              onCreate={() => setCreating(true)}
              waylineItems={remoteWaylines}
              groups={groupOptions}
              loading={loading}
            />
            {detailOpen && (
              <WaylineDetailPanel
                item={selectedWayline}
                onClose={() => setDetailOpen(false)}
                onBuildKmz={handleBuildKmz}
                building={buildingId === selectedWayline.id}
              />
            )}
          </>
        )}

        <MapToolbar />

        <div className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded bg-black/35 px-2 py-1 text-[11px] text-white/80 backdrop-blur">
          {notice || `${focus.longitude?.toFixed?.(6) ?? '113.998100'}°E　${focus.latitude?.toFixed?.(6) ?? '30.831600'}°N　高度 1800m`}
        </div>
      </div>
    </Layout>
  );
}

export default WaylinePlanner;







