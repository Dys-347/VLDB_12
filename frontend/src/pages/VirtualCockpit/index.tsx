import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Battery,
  Camera,
  CircleX,
  CloudRain,
  Compass,
  Gamepad2,
  Gauge,
  Globe2,
  Grid2X2,
  Layers,
  MapPin,
  Minus,
  Navigation,
  Plane,
  Plus,
  Radio,
  Route,
  Search,
  Share2,
  Signal,
  Square,
  Thermometer,
  UserCircle,
  Video,
  Wifi,
  Wind,
} from 'lucide-react';
import Layout from '@/components/Layout';
import CesiumMap, { type CesiumMapPoint } from '@/components/CesiumMap';
import { useAuthSession } from '@/components/AuthSessionContext';
import {
  drcConnect,
  drcEnter,
  drcExit,
  getDevices,
  getLegacyWorkspaceId,
  grabFlightAuthority,
  sendControl,
  sendPayloadCommand,
} from '@/api/legacy';
import { cn } from '@/lib/utils';

const cockpitRoute: CesiumMapPoint[] = [
  { id: 'cp-1', name: '1', longitude: 117.154, latitude: 31.704, altitude: 90 },
  { id: 'cp-2', name: '2', longitude: 117.161, latitude: 31.712, altitude: 90 },
  { id: 'cp-3', name: '3', longitude: 117.169, latitude: 31.721, altitude: 95 },
  { id: 'cp-4', name: '4', longitude: 117.176, latitude: 31.729, altitude: 95 },
  { id: 'cp-5', name: '5', longitude: 117.184, latitude: 31.738, altitude: 100 },
  { id: 'cp-6', name: '6', longitude: 117.193, latitude: 31.746, altitude: 100 },
  { id: 'cp-7', name: '7', longitude: 117.202, latitude: 31.754, altitude: 105 },
  { id: 'cp-8', name: '8', longitude: 117.211, latitude: 31.762, altitude: 105 },
  { id: 'cp-9', name: '9', longitude: 117.219, latitude: 31.771, altitude: 110 },
  { id: 'cp-10', name: '10', longitude: 117.227, latitude: 31.779, altitude: 110 },
  { id: 'cp-11', name: '11', longitude: 117.235, latitude: 31.787, altitude: 115 },
  { id: 'cp-12', name: '12', longitude: 117.243, latitude: 31.795, altitude: 115 },
  { id: 'cp-13', name: '13', longitude: 117.251, latitude: 31.803, altitude: 120 },
];

const cockpitPoints: CesiumMapPoint[] = [
  ...cockpitRoute,
  { id: 'dock', name: '东鄣五标 空闲中', longitude: 117.151, latitude: 31.701, altitude: 0, color: '#00C9A7', type: 'aircraft' },
  { id: 'aircraft', name: 'M3TD 作业中', longitude: 117.202, latitude: 31.754, altitude: 120, color: '#3A7BFF', type: 'aircraft' },
];

const stageSegments = [
  { label: '开始', className: 'bg-[#2CCB69]' },
  { label: '飞行器开机', className: 'bg-[#2CCB69]' },
  { label: '飞行器自检中', className: 'bg-[#9FA04B]' },
  { label: '飞行器起飞', className: 'bg-[#FF8736]' },
];

const compassTicks = Array.from({ length: 36 }, (_, index) => index * 10);

type ControlMode = 'auto' | 'manual' | 'returning';
type ControlAction = 'takeover' | 'release' | 'return_home' | 'cancel_return' | 'photo' | 'record';

const controlModeText: Record<ControlMode, string> = {
  auto: '自动飞行',
  manual: '手动飞行',
  returning: '返航中',
};

const DEFAULT_DOCK_SN = '7CTDLCE00AHS94';

function pickText(source: any, keys: string[], fallback = '') {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && value !== '') return String(value);
  }
  return fallback;
}

function responseMethod(response: any) {
  return pickText(response, ['method', 'commandType'], pickText(response?.command, ['method']));
}

function ToolButton({ children, label, active }: { children: ReactNode; label: string; active?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-md border border-border-default bg-[#34333D]/95 text-text-secondary shadow-lg hover:border-blue-accent/60 hover:text-text-primary',
        active && 'border-blue-accent bg-blue-accent/20 text-blue-accent'
      )}
    >
      {children}
    </button>
  );
}

function TopStatusBar({ controlMode }: { controlMode: ControlMode }) {
  const modeTone = controlMode === 'returning' ? 'text-[#FFB86A]' : controlMode === 'manual' ? 'text-[#28D978]' : 'text-text-secondary';

  return (
    <header className="h-[78px] border-b border-border-default bg-bg-panel/95 text-text-primary shadow-2xl shadow-black/20">
      <div className="flex h-10 items-center gap-3 border-b border-border-default px-4 text-xs">
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-blue-accent">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-teal-primary/25 bg-teal-primary/10 text-teal-primary">
            <Route className="h-4 w-4" />
          </div>
          <span className="truncate">计划飞行 / WI-OBJ8-202606231420-001-01</span>
        </div>
        <span className="rounded border border-border-default bg-bg-surface px-2 py-1 text-text-secondary">东鄣五标</span>
        <span className="rounded bg-blue-accent/20 px-2 py-1 text-blue-accent">作业中</span>
        <span className="rounded bg-blue-accent px-2 py-1 text-white">直播</span>
        <span className="flex items-center gap-1 text-text-secondary"><Thermometer className="h-4 w-4" />舱外温度 <b className="text-text-primary">27.6°C</b></span>
        <span className="flex items-center gap-1 text-text-secondary"><CloudRain className="h-4 w-4" />雨量 <b className="text-text-primary">小雨</b></span>
        <span className="flex items-center gap-1 text-text-secondary"><Wind className="h-4 w-4" />风速 <b className="text-text-primary">0.9m/s</b></span>
        <span className="flex items-center gap-1 text-text-secondary"><Wifi className="h-4 w-4" />网络 <b className="text-text-primary">337KB/s</b></span>
        <span className={cn('flex items-center gap-1 rounded bg-bg-surface px-2 py-1 font-medium', modeTone)}>
          <span className={cn('h-2 w-2 rounded-full', controlMode === 'returning' ? 'bg-[#FFB86A]' : controlMode === 'manual' ? 'bg-[#28D978]' : 'bg-text-muted')} />
          {controlModeText[controlMode]}
        </span>
        <div className="ml-auto flex items-center gap-3">
          <UserCircle className="h-7 w-7 text-blue-accent" />
          <Share2 className="h-4 w-4 text-text-secondary" />
          <CircleX className="h-5 w-5 text-text-secondary" />
        </div>
      </div>
      <div className="flex h-[38px] items-center px-2">
        <div className="grid h-6 flex-1 grid-cols-4 overflow-hidden rounded-full border border-white/10 text-center text-sm font-medium text-white">
          {stageSegments.map((stage, index) => (
            <div key={stage.label} className={cn('relative flex items-center justify-center', stage.className)}>
              {stage.label}
              {index === 2 && <span className="ml-1 h-3 w-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
              {index < stageSegments.length - 1 && <span className="absolute right-[-10px] z-10 text-2xl leading-none text-white/50">›</span>}
            </div>
          ))}
        </div>
      </div>
    </header>
  );
}
function MapTools() {
  return (
    <>
      <div className="absolute right-5 top-5 z-10 flex flex-col gap-2">
        <ToolButton label="搜索"><Search className="h-5 w-5" /></ToolButton>
        <ToolButton label="定位"><MapPin className="h-5 w-5" /></ToolButton>
        <ToolButton label="航线"><Route className="h-5 w-5" /></ToolButton>
        <ToolButton label="矩形"><Square className="h-5 w-5" /></ToolButton>
        <ToolButton label="圆形"><Navigation className="h-5 w-5" /></ToolButton>
        <ToolButton label="图层"><Grid2X2 className="h-5 w-5" /></ToolButton>
      </div>
      <div className="absolute bottom-16 right-5 z-10 flex flex-col gap-2">
        <ToolButton label="指南针"><Compass className="h-5 w-5 text-red-danger" /></ToolButton>
        <ToolButton label="图层"><Layers className="h-5 w-5" /></ToolButton>
        <button type="button" className="h-9 rounded-md border border-border-default bg-[#34333D]/95 px-2 text-sm font-semibold text-text-primary">3D</button>
        <ToolButton label="回到中心"><Gauge className="h-5 w-5" /></ToolButton>
        <div className="overflow-hidden rounded-md border border-border-default bg-[#34333D]/95 shadow-lg">
          <button type="button" className="flex h-9 w-9 items-center justify-center border-b border-border-default text-text-primary"><Plus className="h-5 w-5" /></button>
          <button type="button" className="flex h-9 w-9 items-center justify-center text-text-primary"><Minus className="h-5 w-5" /></button>
        </div>
        <ToolButton label="底图"><Globe2 className="h-5 w-5" /></ToolButton>
      </div>
    </>
  );
}

function LivePane({
  controlMode,
  recording,
  photoCount,
  busy,
  onTakePhoto,
  onToggleRecording,
}: {
  controlMode: ControlMode;
  recording: boolean;
  photoCount: number;
  busy?: boolean;
  onTakePhoto: () => void;
  onToggleRecording: () => void;
}) {
  const manual = controlMode === 'manual';

  return (
    <section className="relative min-h-0 overflow-hidden rounded-md bg-black">
      <div className="absolute left-3 top-2 z-20 flex items-center gap-2 rounded bg-black/55 px-2 py-1 text-xs font-medium text-white/90 backdrop-blur">
        <Video className="h-4 w-4" />
        无人机直播
      </div>
      <div className="absolute left-1/2 top-2 z-20 flex -translate-x-1/2 items-center gap-5 rounded bg-black/50 px-4 py-1 text-xs text-white/90 backdrop-blur">
        <span>rt129 ms</span>
        <span className={cn('flex items-center gap-1', manual ? 'text-[#2BD977]' : controlMode === 'returning' ? 'text-[#FFB86A]' : 'text-text-secondary')}>
          <span className="h-2 w-2 rounded-full bg-current" />{controlModeText[controlMode]}
        </span>
        {recording && <span className="rounded bg-red-danger px-2 py-0.5 text-white">REC</span>}
      </div>
      <div className="absolute left-[18%] right-[12%] top-0 z-20 h-1 bg-[#2FD36B]" />
      <div className="absolute left-1/2 top-1/2 h-[86%] w-[72%] -translate-x-1/2 -translate-y-1/2 overflow-hidden bg-[#9fb7bd] shadow-2xl">
        <div className="absolute inset-0 bg-[linear-gradient(180deg,#DCE3E8_0%,#BBC7CD_28%,#778C82_46%,#466A43_63%,#243D2C_100%)]" />
        <div className="absolute left-[-8%] top-[38%] h-[28%] w-[120%] rotate-[-4deg] rounded-[50%] bg-[#6E7D6B]/80 blur-[2px]" />
        <div className="absolute left-[4%] top-[54%] h-[26%] w-[100%] rotate-[-7deg] rounded-[50%] bg-[#2D5638]/90 blur-[1px]" />
        <div className="absolute left-[18%] top-[56%] h-[22%] w-[60%] rotate-[-12deg] rounded-[50%] bg-[#BFC2A8]/70" />
        <div className="absolute left-[25%] top-[63%] h-[12%] w-[78%] rotate-[-11deg] rounded-[50%] bg-[#9E7A55]/75 blur-[1px]" />
        <div className="absolute left-[8%] top-[70%] h-[18%] w-[34%] rotate-[-12deg] bg-white/18" />
        <div className="absolute right-[12%] top-[67%] h-[18%] w-[28%] rotate-[-13deg] bg-white/15" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,transparent_0%,transparent_48%,rgba(0,0,0,0.22)_100%)]" />
        <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(0,0,0,0.05)_0_1px,transparent_1px_4px)] opacity-20" />
        <Camera className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-white/80" />
        <div className="absolute left-1/2 top-12 flex -translate-x-1/2 gap-2">
          <span className="rounded bg-[#173F35]/90 px-3 py-1 text-xs text-[#70FFC4]">广角</span>
          <span className="rounded bg-[#2D2B36]/90 px-2 py-1 text-xs text-white/80">相机</span>
        </div>
      </div>
      <div className="absolute right-3 top-9 z-20 flex flex-col gap-2 text-xs">
        {['智能识别', '上报事件', '事件快处', '高清预览'].map((label) => (
          <button key={label} type="button" className="rounded border border-border-default bg-[#24232B]/90 px-3 py-1.5 text-white/85 shadow-lg hover:border-blue-accent">
            {label}
          </button>
        ))}
      </div>
      <div className="absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-3 rounded-xl border border-white/10 bg-black/45 p-2 backdrop-blur">
        <button
          type="button"
          disabled={!manual || busy}
          onClick={onTakePhoto}
          className={cn('flex h-9 w-9 items-center justify-center rounded border border-white/20 bg-white/10 text-white', (!manual || busy) && 'cursor-not-allowed opacity-35')}
          title="拍照"
        >
          <Camera className="h-5 w-5" />
        </button>
        <button
          type="button"
          disabled={!manual || busy}
          onClick={onToggleRecording}
          className={cn('flex h-12 w-12 items-center justify-center rounded-full border-4 bg-white text-red-danger shadow-lg', recording ? 'border-red-danger' : 'border-white/70', (!manual || busy) && 'cursor-not-allowed opacity-35')}
          title="录像"
        >
          <span className={cn('block rounded-full bg-red-danger', recording ? 'h-5 w-5 animate-pulse' : 'h-4 w-4')} />
        </button>
      </div>
      {photoCount > 0 && (
        <div className="absolute left-1/2 top-14 z-30 -translate-x-1/2 rounded bg-[#111827]/90 px-3 py-1.5 text-xs text-[#70FFC4] shadow-lg">
          已拍照 {photoCount} 张
        </div>
      )}
      <div className="absolute bottom-0 left-0 right-0 z-20 flex h-10 items-center gap-3 bg-black/65 px-4 text-xs text-white/90 backdrop-blur">
        <span className="font-mono">01:36</span>
        <div className="relative h-1 flex-1 rounded bg-white/30">
          <div className="absolute left-0 top-0 h-1 w-[38%] rounded bg-white" />
          <span className="absolute left-[38%] top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white shadow" />
        </div>
        <span className="font-mono">04:33</span>
        <button type="button" className="rounded px-2 py-1 hover:bg-white/10">倍速</button>
      </div>
    </section>
  );
}
function CompassDial() {
  return (
    <div className="relative h-[168px] w-[168px] shrink-0 rounded-full border border-white/10 bg-[#191C25] shadow-[inset_0_0_32px_rgba(0,0,0,0.75)]">
      <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-xl font-semibold text-[#18F090]">141.8°</div>
      <div className="absolute inset-3 rounded-full border border-white/10 bg-[radial-gradient(circle,#2B2E3A_0%,#1A1C25_58%,#11131A_100%)]">
        {compassTicks.map((tick) => (
          <span
            key={tick}
            className={cn('absolute left-1/2 top-1/2 block origin-[0_0] bg-white/50', tick % 30 === 0 ? 'h-[2px] w-3' : 'h-px w-2')}
            style={{ transform: `rotate(${tick - 90}deg) translateX(64px)` }}
          />
        ))}
        <div className="absolute inset-6 rounded-full border border-dashed border-white/20" />
        <span className="absolute left-1/2 top-3 -translate-x-1/2 text-sm font-bold text-[#61B7FF]">N</span>
        <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-xs font-semibold text-[#61B7FF]">S</span>
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#61B7FF]">W</span>
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#61B7FF]">E</span>
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#242837] shadow-lg">
          <Plane className="h-7 w-7 rotate-45 text-blue-accent" />
        </div>
      </div>
    </div>
  );
}

function VerticalScale({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-20 w-2 rounded-full bg-[#151720]">
        <div className="absolute bottom-6 left-[-4px] h-2 w-4 rounded-sm bg-blue-accent" />
        <div className="absolute bottom-0 left-1/2 h-full w-px -translate-x-1/2 bg-white/25" />
      </div>
      <div className="min-w-[64px] text-xs text-text-secondary">
        <div className="text-base font-semibold text-[#16F08B]">{value}</div>
        {label}
      </div>
    </div>
  );
}

function TelemetryPanel({ controlMode }: { controlMode: ControlMode }) {
  const signalRows = [
    { label: '图传信号', value: '强', icon: <Signal className="h-4 w-4" />, good: true },
    { label: '4G 信号', value: '强', icon: <Wifi className="h-4 w-4" />, good: true },
    { label: 'RTK 搜星数', value: '42', icon: <Radio className="h-4 w-4" />, good: true },
    { label: 'GPS 搜星数', value: '32', icon: <Globe2 className="h-4 w-4" />, good: true },
  ];
  const speedRows = [
    ['风速', '正北 6.0 m/s'],
    ['水平速度', '0.0 m/s'],
    ['垂直速度', '0.0 m/s'],
    ['离home点距离', '0.4 m'],
  ];

  return (
    <section className="grid h-full min-w-0 grid-cols-[minmax(210px,235px)_minmax(260px,1fr)_minmax(150px,170px)] gap-4 overflow-hidden rounded-md bg-[#2D2B36] p-4">
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-text-primary">
          <Gamepad2 className="h-4 w-4 text-blue-accent" /> M3TD
          <span className="flex items-center gap-1 rounded bg-[#22C55E] px-1.5 py-0.5 text-[10px] text-white"><Battery className="h-3 w-3" />电量 84%</span>
          <span className="rounded border border-border-default bg-bg-surface px-1.5 py-0.5 text-[10px] text-text-secondary">图传模式 4G 融合</span>
          <span className={cn('rounded px-1.5 py-0.5 text-[10px]', controlMode === 'manual' ? 'bg-[#0EA95B]/20 text-[#42E68C]' : controlMode === 'returning' ? 'bg-[#F97316]/20 text-[#FFB86A]' : 'bg-bg-surface text-text-secondary')}>
            {controlModeText[controlMode]}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          {signalRows.map((row) => (
            <div key={row.label} className="rounded border border-border-default bg-bg-primary/35 px-2 py-2 text-text-secondary">
              <div className="mb-1 flex items-center gap-1 text-text-muted">{row.icon}{row.label}</div>
              <div className={row.good ? 'font-semibold text-[#32D878]' : 'font-semibold text-red-danger'}>{row.value}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex min-w-0 items-center justify-center gap-6 overflow-hidden">
        <VerticalScale value="2.1°" label="俯仰" />
        <CompassDial />
        <div className="space-y-2 text-sm">
          <div className="text-[#16F08B]"><span className="text-xl font-semibold">125.6</span> ALT <span className="text-xs">m</span></div>
          <div className="text-text-primary">ASL <span className="text-blue-accent">166.5 m</span></div>
          <div className="text-text-primary">AGL <span className="text-blue-accent">139.4 m</span></div>
        </div>
      </div>

      <div className="space-y-2 text-xs">
        {speedRows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[30px_1fr] items-center gap-2 rounded border border-border-default bg-bg-primary/35 px-2 py-2 text-text-secondary">
            <Wind className="h-4 w-4 text-text-muted" />
            <div>
              <div>{label}</div>
              <div className="font-semibold text-text-primary">{value}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
function KeyButton({ children, wide, active }: { children: ReactNode; wide?: boolean; active?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        'flex h-8 items-center justify-center rounded border border-border-default bg-bg-surface text-xs font-semibold text-text-secondary',
        wide ? 'w-16' : 'w-9',
        active && 'border-blue-accent bg-blue-accent/20 text-blue-accent'
      )}
    >
      {children}
    </button>
  );
}

function RemoteControlPanel({
  controlMode,
  busyAction,
  statusText,
  onTakeover,
  onRelease,
  onReturnHome,
  onCancelReturn,
}: {
  controlMode: ControlMode;
  busyAction: ControlAction | null;
  statusText: string;
  onTakeover: () => void;
  onRelease: () => void;
  onReturnHome: () => void;
  onCancelReturn: () => void;
}) {
  const manual = controlMode === 'manual';
  const returning = controlMode === 'returning';

  return (
    <section className="min-w-0 rounded-md bg-[#2D2B36] p-3">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-text-primary"><Wifi className="h-4 w-4 text-blue-accent" />远程控制</div>
        <div className="flex items-center gap-2">
          {manual && <button type="button" disabled={Boolean(busyAction)} onClick={onRelease} className="rounded bg-bg-surface px-3 py-1 text-xs text-text-secondary hover:bg-bg-hover disabled:cursor-not-allowed disabled:opacity-50">释放控制权</button>}
          {manual && <button type="button" disabled={Boolean(busyAction)} onClick={onReturnHome} className="rounded bg-bg-surface px-3 py-1 text-xs text-blue-accent hover:bg-bg-hover disabled:cursor-not-allowed disabled:opacity-50">返航</button>}
          {returning && <button type="button" disabled={Boolean(busyAction)} onClick={onCancelReturn} className="rounded bg-blue-accent px-3 py-1 text-xs text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">取消返航</button>}
        </div>
      </div>

      {!manual && !returning && (
        <div className="flex h-[150px] flex-col items-center justify-center rounded-md bg-[#45434C] text-center">
          <div className="text-sm font-semibold text-[#D8E4FF]">航线正在自动飞行中</div>
          <div className="mt-2 text-xs text-text-secondary">{statusText}</div>
          <button type="button" disabled={Boolean(busyAction)} onClick={onTakeover} className="mt-5 rounded-md bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-55">
            {busyAction === 'takeover' ? '接管中' : '接管控制权'}
          </button>
        </div>
      )}

      {returning && (
        <div className="flex h-[150px] flex-col items-center justify-center rounded-md border border-[#FFB86A]/30 bg-[#4A3A2D] text-center">
          <div className="text-sm font-semibold text-[#FFD5A6]">返航中，手动控制已暂停</div>
          <div className="mt-2 text-xs text-text-secondary">{statusText}</div>
          <button type="button" disabled={Boolean(busyAction)} onClick={onCancelReturn} className="mt-5 rounded-md border border-blue-accent px-6 py-2 text-sm font-medium text-blue-accent hover:bg-blue-accent/10 disabled:cursor-not-allowed disabled:opacity-55">取消返航</button>
        </div>
      )}

      {manual && (
        <div className="grid h-[150px] grid-cols-[1fr_86px] gap-3">
          <div className="rounded-md border border-border-default bg-bg-primary/25 p-3">
            <div className="mb-2 text-xs font-semibold text-text-secondary">飞行器控制</div>
            <div className="grid grid-cols-3 gap-2">
              {['Q', 'W', 'E', 'A', 'S', 'D'].map((key) => <KeyButton key={key}>{key}</KeyButton>)}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <KeyButton>↙</KeyButton><KeyButton active>↓</KeyButton><KeyButton>↘</KeyButton>
            </div>
          </div>
          <div className="rounded-md border border-border-default bg-bg-primary/25 p-3">
            <div className="mb-2 text-xs font-semibold text-text-secondary">云台/变焦</div>
            <div className="grid grid-cols-3 gap-1">
              <KeyButton>↑</KeyButton><KeyButton>←</KeyButton><KeyButton>→</KeyButton>
              <KeyButton>↓</KeyButton><KeyButton>V</KeyButton><KeyButton>H</KeyButton>
            </div>
            <button type="button" disabled={Boolean(busyAction)} onClick={onReturnHome} className="mt-3 w-full rounded border border-red-danger px-2 py-1.5 text-xs font-semibold text-red-danger hover:bg-red-danger/10 disabled:cursor-not-allowed disabled:opacity-55">急停/返航</button>
          </div>
        </div>
      )}
      {manual && <div className="mt-2 truncate text-[10px] text-text-muted">{statusText}</div>}
    </section>
  );
}
export function VirtualCockpit() {
  const { username } = useAuthSession();
  const [controlMode, setControlMode] = useState<ControlMode>('auto');
  const [recording, setRecording] = useState(false);
  const [photoCount, setPhotoCount] = useState(0);
  const [workspaceId, setWorkspaceId] = useState(() => getLegacyWorkspaceId());
  const [dockSn, setDockSn] = useState(DEFAULT_DOCK_SN);
  const [droneSn, setDroneSn] = useState('');
  const [busyAction, setBusyAction] = useState<ControlAction | null>(null);
  const [statusText, setStatusText] = useState('飞控接口待连接');
  const clientId = useMemo(() => `web-drc-${Date.now().toString(36)}`, []);

  useEffect(() => {
    let cancelled = false;
    getDevices(workspaceId)
      .then((devices: any[]) => {
        if (cancelled) return;
        const dock = devices.find((item) => pickText(item, ['child_sn', 'childSn'])) ?? devices[0];
        if (!dock) {
          setStatusText('未找到可控机场');
          return;
        }
        const nextDockSn = pickText(dock, ['device_sn', 'deviceSn', 'sn', 'gateway_sn', 'gatewaySn'], DEFAULT_DOCK_SN);
        setDockSn(nextDockSn);
        setDroneSn(pickText(dock, ['child_sn', 'childSn', 'aircraft_sn', 'aircraftSn'], ''));
        setWorkspaceId(pickText(dock, ['workspace_id', 'workspaceId'], workspaceId));
        setStatusText('飞控接口已连接，当前为安全 dry-run');
      })
      .catch(() => {
        if (!cancelled) setStatusText('飞控设备列表读取失败');
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const runControl = useCallback(async (action: ControlAction, task: () => Promise<any>, nextMode?: ControlMode, afterSuccess?: () => void) => {
    setBusyAction(action);
    setStatusText(`${username || '当前用户'} 正在下发 ${action}`);
    try {
      const response = await task();
      const method = responseMethod(response) || action;
      const dryRun = Boolean(response?.dry_run ?? response?.dryRun);
      const published = Boolean(response?.published);
      if (nextMode) setControlMode(nextMode);
      afterSuccess?.();
      setStatusText(`${method} ${published ? '已发布' : dryRun ? 'dry-run 已记录' : '已提交'}`);
    } catch (error) {
      setStatusText(`${action} 下发失败`);
      console.warn('Virtual cockpit control failed.', error);
    } finally {
      setBusyAction(null);
    }
  }, [username]);

  const handleTakeover = () => runControl('takeover', async () => {
    await drcConnect(workspaceId, { dock_sn: dockSn, client_id: clientId, expire_sec: 1800 });
    await drcEnter(workspaceId, { dock_sn: dockSn, client_id: clientId, expire_sec: 1800, osd_frequency: 10, hsi_frequency: 1 });
    return grabFlightAuthority(dockSn);
  }, 'manual');

  const handleRelease = () => runControl('release', async () => {
    const result = await drcExit(workspaceId, { dock_sn: dockSn, client_id: clientId });
    return result;
  }, 'auto', () => setRecording(false));

  const handleReturnHome = () => runControl('return_home', () => sendControl(dockSn, 'return_home', {}), 'returning', () => setRecording(false));
  const handleCancelReturn = () => runControl('cancel_return', () => sendControl(dockSn, 'return_home_cancel', {}), 'manual');
  const handleTakePhoto = () => {
    if (controlMode === 'manual') {
      runControl('photo', () => sendPayloadCommand(dockSn, { command: 'camera_photo_take' }), undefined, () => {
        setPhotoCount((count) => count + 1);
      });
    }
  };
  const handleToggleRecording = () => {
    if (controlMode === 'manual') {
      const command = recording ? 'camera_recording_stop' : 'camera_recording_start';
      runControl('record', () => sendPayloadCommand(dockSn, { command }), undefined, () => {
        setRecording((value) => !value);
      });
    }
  };

  return (
    <Layout className="bg-[#15151B]">
      <div className="flex h-[calc(100dvh-44px)] flex-col overflow-hidden bg-[#171821] text-text-primary">
        <TopStatusBar controlMode={controlMode} />
        <main className="grid min-h-0 flex-1 grid-cols-[minmax(360px,35%)_minmax(0,1fr)] gap-2 p-2 pt-0">
          <section className="relative min-h-0 overflow-hidden rounded-md bg-bg-primary">
            <CesiumMap
              className="h-full"
              points={cockpitPoints}
              routePoints={cockpitRoute}
              focus={{ longitude: 117.177, latitude: 31.734, height: 90000 }}
              recenterKey="virtual-cockpit-map"
            />
            <MapTools />
            <div className="absolute bottom-2 left-3 rounded bg-black/35 px-2 py-1 text-[11px] text-white/75 backdrop-blur">
              116.835957°E　29.648918°N　ASL: 94.64m　HEA: -91.17m　33fps
            </div>
          </section>
          <section className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_220px] gap-2">
            <LivePane
              controlMode={controlMode}
              recording={recording}
              photoCount={photoCount}
              busy={Boolean(busyAction)}
              onTakePhoto={handleTakePhoto}
              onToggleRecording={handleToggleRecording}
            />
            <div className="grid min-h-0 min-w-0 grid-cols-[minmax(620px,1fr)_360px] gap-2 overflow-hidden">
              <TelemetryPanel controlMode={controlMode} />
              <RemoteControlPanel
                controlMode={controlMode}
                busyAction={busyAction}
                statusText={`${dockSn}${droneSn ? ` / ${droneSn}` : ''} · ${statusText}`}
                onTakeover={handleTakeover}
                onRelease={handleRelease}
                onReturnHome={handleReturnHome}
                onCancelReturn={handleCancelReturn}
              />
            </div>
          </section>
        </main>
      </div>
    </Layout>
  );
}
export default VirtualCockpit;


