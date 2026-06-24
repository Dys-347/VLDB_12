import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  ClipboardList,
  Clock3,
  Edit3,
  FileText,
  Image,
  ListFilter,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Tag,
  XCircle,
} from 'lucide-react';
import Layout from '@/components/Layout';
import { cn } from '@/lib/utils';
import { getDevices, getLegacyWorkspaceId, getWaylineJobs, type LegacyPage } from '@/api/legacy';

type PlanStatus = 'pending' | 'running' | 'scheduled' | 'success' | 'partial' | 'failed' | 'stopped';
type ViewMode = 'calendar' | 'list';

interface FlightPlan {
  id: string;
  name: string;
  deviceSn: string;
  deviceName: string;
  routeType: string;
  taskType: string;
  tag: string;
  status: PlanStatus;
  sorties: string;
  date: string;
  time: string;
  endTime?: string;
  pilot: string;
}

const statusMeta: Record<PlanStatus, { label: string; className: string; dot: string; icon: React.ReactNode }> = {
  pending: {
    label: '待执行',
    className: 'border-amber-alert/25 bg-amber-alert/10 text-amber-alert',
    dot: 'bg-amber-alert',
    icon: <Clock3 className="h-3.5 w-3.5" />,
  },
  running: {
    label: '执行中',
    className: 'border-cyan-info/25 bg-cyan-info/10 text-cyan-info',
    dot: 'bg-cyan-info',
    icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
  },
  scheduled: {
    label: '已排程',
    className: 'border-teal-primary/25 bg-teal-primary/10 text-teal-primary',
    dot: 'bg-teal-primary',
    icon: <CalendarDays className="h-3.5 w-3.5" />,
  },
  success: {
    label: '执行成功',
    className: 'border-green-hud/25 bg-green-hud/10 text-green-hud',
    dot: 'bg-green-hud',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  partial: {
    label: '部分执行',
    className: 'border-orange-400/25 bg-orange-400/10 text-orange-300',
    dot: 'bg-orange-300',
    icon: <CircleDashed className="h-3.5 w-3.5" />,
  },
  failed: {
    label: '执行失败',
    className: 'border-red-danger/25 bg-red-danger/10 text-red-danger',
    dot: 'bg-red-danger',
    icon: <CircleAlert className="h-3.5 w-3.5" />,
  },
  stopped: {
    label: '执行终止',
    className: 'border-red-danger/25 bg-red-danger/10 text-red-danger',
    dot: 'bg-red-danger',
    icon: <XCircle className="h-3.5 w-3.5" />,
  },
};

const fallbackDevices = ['麻阳北1-机场', '麻阳北2-机场', '砥李西一标'];

const fallbackPlans: FlightPlan[] = [
  { id: 'plan-001', name: '边坡K3+500-K7+400', deviceSn: '7CTXN3E00B085G', deviceName: '麻阳北1-机场', routeType: '点状航线', taskType: '巡检任务', tag: '边坡', status: 'failed', sorties: '1轮/1次', date: '2026-06-21', time: '07:23:47', pilot: '系统' },
  { id: 'plan-002', name: '边坡K7+400-YK13', deviceSn: '7CTXN3E00B085G', deviceName: '麻阳北1-机场', routeType: '点状航线', taskType: '巡检任务', tag: '边坡', status: 'success', sorties: '1轮/1次', date: '2026-06-21', time: '08:25:12', pilot: '系统' },
  { id: 'plan-003', name: '计划飞行_202606221113', deviceSn: '7CTXN3E00B085G', deviceName: '麻阳北1-机场', routeType: '面状航线', taskType: '自动任务', tag: '三维测量', status: 'pending', sorties: '1轮/1次', date: '2026-06-22', time: '15:31:01', pilot: '自动' },
  { id: 'plan-004', name: '计划飞行_202606221108', deviceSn: '7CTXN3E00B085G', deviceName: '麻阳北1-机场', routeType: '点状航线', taskType: '自动任务', tag: '巡检', status: 'pending', sorties: '2轮/1次', date: '2026-06-23', time: '09:30:00', endTime: '10:10', pilot: '自动' },
  { id: 'plan-005', name: '计划飞行_202606221113', deviceSn: '7CTXN3E00B085G', deviceName: '麻阳北1-机场', routeType: '点状航线', taskType: '自动任务', tag: '巡检', status: 'pending', sorties: '2轮/1次', date: '2026-06-23', time: '15:30:00', endTime: '16:05', pilot: '自动' },
  { id: 'plan-006', name: '计划飞行_202606221140', deviceSn: '7CTXN6900B0BHG', deviceName: '麻阳北2-机场', routeType: '点状航线', taskType: '自动任务', tag: '桥梁', status: 'pending', sorties: '3轮/1次', date: '2026-06-24', time: '11:20:00', endTime: '11:55', pilot: '自动' },
  { id: 'plan-007', name: '西1标K0-K4', deviceSn: '7CTXN3E00B085M', deviceName: '砥李西一标', routeType: '点状航线', taskType: '巡检任务', tag: '标段', status: 'success', sorties: '1轮/1次', date: '2026-06-21', time: '07:22:22', pilot: '系统' },
  { id: 'plan-008', name: '计划飞行_202606221137', deviceSn: '7CTXN3E00B085M', deviceName: '砥李西一标', routeType: '面状航线', taskType: '自动任务', tag: '三维测量', status: 'pending', sorties: '2轮/1次', date: '2026-06-24', time: '15:35:00', endTime: '16:20', pilot: '自动' },
];

const statusFromJob = (raw: unknown): PlanStatus => {
  const text = String(raw ?? '').toLowerCase();
  if (text.includes('success') || text.includes('finish') || text === '3') return 'success';
  if (text.includes('running') || text.includes('execut') || text === '2') return 'running';
  if (text.includes('fail') || text === '4') return 'failed';
  if (text.includes('stop') || text.includes('cancel')) return 'stopped';
  if (text.includes('partial')) return 'partial';
  if (text.includes('schedule') || text === '1') return 'scheduled';
  return 'pending';
};

const pick = (row: Record<string, unknown>, keys: string[], fallback = '') => {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return fallback;
};

const toDateText = (value: string) => {
  if (!value) return '';
  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return value.slice(0, 10);
  return parsed.toISOString().slice(0, 10);
};

const toTimeText = (value: string) => {
  if (!value) return '--:--';
  const match = value.match(/(\d{2}:\d{2})(?::\d{2})?/);
  return match?.[0] ?? value;
};

const normalizeJob = (row: Record<string, unknown>, index: number, devicesBySn: Map<string, string>): FlightPlan => {
  const jobId = pick(row, ['job_id', 'jobId', 'id'], `job-${index + 1}`);
  const sn = pick(row, ['dock_sn', 'dockSn', 'device_sn', 'deviceSn', 'gateway_sn', 'gatewaySn', 'sn'], 'unknown');
  const start = pick(row, ['execute_time', 'executeTime', 'begin_time', 'beginTime', 'start_time', 'startTime', 'create_time', 'createTime']);
  const routeType = pick(row, ['wayline_type_name', 'waylineTypeName', 'route_type', 'routeType'], Number(row.wayline_type ?? row.waylineType) === 1 ? '面状航线' : '点状航线');
  return {
    id: jobId,
    name: pick(row, ['job_name', 'jobName', 'name', 'task_name', 'taskName'], `计划飞行_${jobId.slice(0, 8)}`),
    deviceSn: sn,
    deviceName: devicesBySn.get(sn) || pick(row, ['device_name', 'deviceName', 'dock_name', 'dockName'], sn === 'unknown' ? '未绑定机场' : sn),
    routeType,
    taskType: pick(row, ['task_type_name', 'taskTypeName', 'task_type', 'taskType'], '巡检任务'),
    tag: pick(row, ['tag', 'label', 'category'], routeType.includes('面') ? '三维测量' : '巡检'),
    status: statusFromJob(row.status ?? row.job_status ?? row.jobStatus ?? row.execute_status),
    sorties: pick(row, ['sorties', 'flight_count', 'flightCount', 'execute_count', 'executeCount'], `${index + 1}轮/1次`),
    date: toDateText(start || new Date().toISOString().slice(0, 10)),
    time: toTimeText(start),
    endTime: toTimeText(pick(row, ['end_time', 'endTime', 'finish_time', 'finishTime'])),
    pilot: pick(row, ['pilot', 'username', 'user_name', 'userName'], '自动'),
  };
};

const listFromPage = (payload: LegacyPage | any): any[] => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.list)) return payload.list;
  if (Array.isArray(payload?.records)) return payload.records;
  if (Array.isArray(payload?.data?.list)) return payload.data.list;
  return [];
};

const getWeekStart = (date: Date) => {
  const next = new Date(date);
  const day = next.getDay();
  next.setDate(next.getDate() - day);
  next.setHours(0, 0, 0, 0);
  return next;
};

const formatDate = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const weekDayLabels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <label className="relative flex h-9 min-w-[150px] flex-1 items-center rounded-md border border-border-default bg-bg-surface/80 px-3 text-xs text-text-secondary">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-full w-full appearance-none bg-transparent pl-16 pr-5 text-text-primary outline-none"
      >
        <option value="">全部</option>
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
      <ListFilter className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-text-muted" />
    </label>
  );
}

function PlanCard({ plan, onClick }: { plan: FlightPlan; onClick: (plan: FlightPlan) => void }) {
  const meta = statusMeta[plan.status];
  return (
    <button
      type="button"
      onClick={() => onClick(plan)}
      className="group w-full rounded-md border border-border-default bg-bg-primary/70 p-2 text-left transition-colors hover:border-teal-primary/40 hover:bg-bg-surface"
    >
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-pink-300">
        <span className={cn('flex h-4 w-4 items-center justify-center rounded-full border', meta.className)}>{meta.icon}</span>
        <span className="truncate">{plan.name}</span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-text-primary">{plan.sorties}</span>
        <span className="font-hud text-text-secondary tabular-nums">{plan.time}{plan.endTime && plan.endTime !== '--:--' ? `~${plan.endTime}` : ''}</span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-text-muted">
        <span className="truncate">{plan.routeType}</span>
        <span className="truncate">{plan.tag}</span>
      </div>
    </button>
  );
}

function DetailRow({ label, value, accent }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <div className="grid grid-cols-[64px_1fr] gap-2 text-[12px] leading-6">
      <span className="text-text-muted">{label}</span>
      <span className={cn('min-w-0 truncate font-medium text-text-primary', accent && 'text-pink-300')}>{value}</span>
    </div>
  );
}

function DetailSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-border-default bg-bg-surface/55 px-2 py-2 first:border-t-0">
      <div className="mb-1.5 flex items-center justify-between text-[12px] font-semibold text-text-primary">
        <div className="flex items-center gap-1.5">
          <span className="h-3.5 w-0.5 rounded-full bg-blue-accent shadow-[0_0_8px_rgba(47,118,255,0.8)]" />
          {title}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function PlanDetailPopover({ plan, onClose }: { plan: FlightPlan; onClose: () => void }) {
  const meta = statusMeta[plan.status];
  const taskCode = `WR-${plan.deviceSn.slice(-4)}-${plan.date.replaceAll('-', '')}${plan.time.replaceAll(':', '').slice(0, 4)}`;
  return (
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="关闭飞行计划详情" className="absolute inset-0 cursor-default bg-transparent" onClick={onClose} />
      <aside className="absolute left-1/2 top-[178px] w-[282px] -translate-x-1/2 overflow-hidden rounded-md border border-border-default bg-[#302d38] text-text-primary shadow-2xl shadow-black/40 ring-1 ring-white/5">
        <header className="flex h-9 items-center justify-between border-b border-border-default px-2.5">
          <h3 className="min-w-0 truncate text-sm font-medium">{plan.name}</h3>
          <button type="button" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary">
            <XCircle className="h-4 w-4" />
          </button>
        </header>

        <DetailSection
          title="计划信息"
          action={<button type="button" className="text-[12px] text-blue-accent hover:text-blue-accent/80">查看</button>}
        >
          <DetailRow label="执行设备" value={plan.deviceName} />
          <DetailRow label="创建人" value={plan.pilot || '系统巡检'} />
          <DetailRow label="任务类型" value={plan.taskType} accent />
          <DetailRow label="关联航线" value={plan.routeType} accent />
          <DetailRow label="任务策略" value="重复定时" />
          <DetailRow label="允许延期" value="0分钟" />
        </DetailSection>

        <DetailSection
          title="飞行架次信息"
          action={(
            <button type="button" className="inline-flex h-6 items-center gap-1 rounded bg-bg-hover px-2 text-[12px] text-text-primary hover:bg-blue-accent/80">
              <Edit3 className="h-3.5 w-3.5" />编辑
            </button>
          )}
        >
          <DetailRow label="任务编号" value={taskCode} />
          <DetailRow label="当前轮次" value={plan.sorties} />
          <DetailRow
            label="执行状态"
            value={(
              <span className={cn('inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px]', meta.className)}>
                {meta.icon}{meta.label}
              </span>
            )}
          />
          <DetailRow label="计划时间" value={`${plan.date} ${plan.time}${plan.endTime && plan.endTime !== '--:--' ? `~${plan.endTime}` : ''}`} />
          <DetailRow label="实际时间" value="-" />
          <DetailRow label="飞行时长" value="-" />
          <DetailRow label="飞行距离" value="0 m" />
          <div className="mt-1 grid grid-cols-[64px_1fr] gap-2 text-[12px] leading-6">
            <span className="text-text-muted">标签</span>
            <button type="button" className="inline-flex w-fit items-center gap-1 rounded border border-border-default bg-bg-hover px-2 text-text-primary hover:border-blue-accent/60">
              <Tag className="h-3.5 w-3.5" />添加标签
            </button>
          </div>
          <div className="mt-1 flex justify-end gap-3 text-[12px]">
            <button type="button" className="text-blue-accent hover:text-blue-accent/80">挂起</button>
            <button type="button" className="text-red-danger hover:text-red-danger/80">删除</button>
          </div>
        </DetailSection>

        <DetailSection title="成果情况">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="inline-flex h-8 items-center justify-center gap-1.5 rounded bg-bg-hover text-[12px] text-text-secondary hover:text-text-primary">
              <Image className="h-3.5 w-3.5" />暂无
            </button>
            <button type="button" className="inline-flex h-8 items-center justify-center gap-1.5 rounded bg-bg-hover text-[12px] text-text-secondary hover:text-text-primary">
              <FileText className="h-3.5 w-3.5" />暂无
            </button>
          </div>
        </DetailSection>
      </aside>
    </div>
  );
}

function StatusLegend({ plans }: { plans: FlightPlan[] }) {
  return (
    <div className="flex min-h-[42px] flex-wrap items-center justify-between gap-3 border-t border-border-default bg-bg-secondary/70 px-4 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        {(Object.keys(statusMeta) as PlanStatus[]).map((status) => {
          const meta = statusMeta[status];
          const count = plans.filter((plan) => plan.status === status).length;
          return (
            <div key={status} className="flex items-center gap-1.5 text-text-secondary">
              <span className={cn('h-2 w-2 rounded-full', meta.dot)} />
              <span>{meta.label}</span>
              <span className="font-hud text-text-muted">{count}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-4 text-text-muted">
        <span>共 {plans.length} 条计划</span>
        <span>接口：/wayline/api/v1/workspaces/:id/flight-tasks</span>
      </div>
    </div>
  );
}

export function FlightPlans() {
  const workspaceId = getLegacyWorkspaceId();
  const [plans, setPlans] = useState<FlightPlan[]>(fallbackPlans);
  const [deviceNames, setDeviceNames] = useState<string[]>(fallbackDevices);
  const [viewMode, setViewMode] = useState<ViewMode>('calendar');
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [deviceFilter, setDeviceFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [routeFilter, setRouteFilter] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<FlightPlan | null>(null);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const [deviceResult, jobResult] = await Promise.allSettled([
        getDevices(workspaceId),
        getWaylineJobs(workspaceId, 1, 300),
      ]);
      const devices = deviceResult.status === 'fulfilled' && Array.isArray(deviceResult.value) ? deviceResult.value : [];
      const devicesBySn = new Map<string, string>();
      devices.forEach((item: any, index) => {
        const sn = String(item?.device_sn ?? item?.deviceSn ?? item?.sn ?? item?.gateway_sn ?? item?.gatewaySn ?? '').trim();
        const name = String(item?.nickname ?? item?.device_name ?? item?.deviceName ?? item?.name ?? `机场${index + 1}`).trim();
        if (sn) devicesBySn.set(sn, name);
      });
      if (devicesBySn.size) {
        setDeviceNames(Array.from(new Set([...devicesBySn.values()])));
      }
      const rows = jobResult.status === 'fulfilled' ? listFromPage(jobResult.value) : [];
      const next = rows.map((row, index) => normalizeJob(row, index, devicesBySn));
      if (next.length) setPlans(next);
    } catch {
      setPlans(fallbackPlans);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    return date;
  }), [weekStart]);

  const filteredPlans = useMemo(() => plans.filter((plan) => {
    const keyword = query.trim().toLowerCase();
    if (keyword && !`${plan.name} ${plan.deviceName} ${plan.deviceSn} ${plan.tag}`.toLowerCase().includes(keyword)) return false;
    if (deviceFilter && plan.deviceName !== deviceFilter) return false;
    if (typeFilter && plan.taskType !== typeFilter) return false;
    if (routeFilter && plan.routeType !== routeFilter) return false;
    if (statusFilter && statusMeta[plan.status].label !== statusFilter) return false;
    return true;
  }), [deviceFilter, plans, query, routeFilter, statusFilter, typeFilter]);

  const groupedByDevice = useMemo(() => {
    const map = new Map<string, FlightPlan[]>();
    filteredPlans.forEach((plan) => {
      if (!map.has(plan.deviceName)) map.set(plan.deviceName, []);
      map.get(plan.deviceName)?.push(plan);
    });
    return Array.from(map.entries());
  }, [filteredPlans]);

  const taskTypes = useMemo(() => Array.from(new Set(plans.map((plan) => plan.taskType))), [plans]);
  const routeTypes = useMemo(() => Array.from(new Set(plans.map((plan) => plan.routeType))), [plans]);
  const monthText = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}`;

  const moveWeek = (step: number) => {
    setWeekStart((current) => {
      const next = new Date(current);
      next.setDate(current.getDate() + step * 7);
      return next;
    });
  };

  const resetWeek = () => setWeekStart(getWeekStart(new Date()));

  return (
    <Layout>
      <div className="flex h-[calc(100vh-44px)] flex-col overflow-hidden bg-bg-primary p-4">
        <section className="mb-3 rounded-lg border border-border-default bg-bg-panel/95 shadow-2xl shadow-black/25">
          <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-teal-primary/25 bg-teal-primary/10 text-teal-primary">
                <ClipboardList className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-text-primary">飞行计划</h1>
                <p className="mt-0.5 text-xs text-text-muted">按项目权限查看机场巡检任务、自动飞行计划和执行状态</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex h-10 rounded-lg border border-border-default bg-bg-surface p-1">
                <button type="button" onClick={() => setViewMode('calendar')} className={cn('h-8 rounded-md px-8 text-sm font-medium transition-colors', viewMode === 'calendar' ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/40' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary')}>日历</button>
                <button type="button" onClick={() => setViewMode('list')} className={cn('h-8 rounded-md px-8 text-sm font-medium transition-colors', viewMode === 'list' ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/40' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary')}>列表</button>
              </div>
              <Link to="/plans/new" className="inline-flex h-9 items-center gap-2 rounded-md bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-500">
                <Plus className="h-4 w-4" />
                新建计划
              </Link>
              <button type="button" className="inline-flex h-9 items-center gap-2 rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary hover:bg-bg-hover">
                <FileText className="h-4 w-4" />
                飞行报告
              </button>
              <button type="button" onClick={loadPlans} className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border-default bg-bg-surface text-text-primary hover:bg-bg-hover" title="刷新">
                <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
              </button>
            </div>
          </div>
        </section>

        <section className="mb-3 rounded-lg border border-border-default bg-bg-panel/80 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex h-9 min-w-[220px] flex-[1.4] items-center rounded-md border border-border-default bg-bg-surface/80 pl-9 pr-3 text-sm">
              <Search className="absolute left-3 h-4 w-4 text-text-muted" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索设备、任务、标签" className="h-full w-full bg-transparent text-text-primary outline-none placeholder:text-text-muted" />
            </label>
            <FilterSelect label="设备" value={deviceFilter} options={deviceNames} onChange={setDeviceFilter} />
            <FilterSelect label="任务类型" value={typeFilter} options={taskTypes} onChange={setTypeFilter} />
            <FilterSelect label="航线类型" value={routeFilter} options={routeTypes} onChange={setRouteFilter} />
            <FilterSelect label="状态" value={statusFilter} options={(Object.keys(statusMeta) as PlanStatus[]).map((key) => statusMeta[key].label)} onChange={setStatusFilter} />
            <div className="ml-auto flex h-9 items-center gap-1 rounded-md border border-border-default bg-bg-surface px-2 text-sm text-text-primary">
              <CalendarDays className="h-4 w-4 text-text-muted" />
              <span className="w-20 text-center font-hud tabular-nums">{monthText}</span>
              <button type="button" onClick={() => moveWeek(-1)} className="flex h-7 w-7 items-center justify-center rounded hover:bg-bg-hover"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={resetWeek} className="h-7 rounded bg-bg-hover px-3 text-xs font-medium text-text-primary">回到本周</button>
              <button type="button" onClick={() => moveWeek(1)} className="flex h-7 w-7 items-center justify-center rounded hover:bg-bg-hover"><ChevronRight className="h-4 w-4" /></button>
              <button type="button" className="flex h-7 w-7 items-center justify-center rounded hover:bg-bg-hover"><Settings className="h-4 w-4" /></button>
            </div>
          </div>
        </section>

        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border-default bg-bg-secondary/80">
          {viewMode === 'calendar' ? (
            <div className="min-h-0 flex-1 overflow-auto">
              <div className="grid min-w-[1320px] grid-cols-[176px_repeat(7,minmax(150px,1fr))] border-b border-border-default bg-bg-panel text-xs font-medium text-text-secondary">
                <div className="flex h-11 items-center px-3 text-text-primary">设备</div>
                {weekDays.map((date, index) => {
                  const today = formatDate(date) === new Date().toISOString().slice(0, 10);
                  return (
                    <div key={formatDate(date)} className="flex h-11 items-center justify-between border-l border-border-default px-3">
                      <div>
                        <div className="text-text-primary">{weekDayLabels[index]}</div>
                        <div className={cn('mt-0.5 font-hud tabular-nums', today ? 'text-blue-400' : 'text-text-muted')}>{date.getDate()}</div>
                      </div>
                      {today && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] text-white">今天</span>}
                    </div>
                  );
                })}
              </div>

              <div className="grid min-w-[1320px] grid-cols-[176px_repeat(7,minmax(150px,1fr))]">
                {groupedByDevice.map(([device, devicePlans]) => (
                  <div key={device} className="contents">
                    <div className="min-h-[146px] border-b border-border-default bg-bg-panel/50 p-3">
                      <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
                        <span className="h-2 w-2 rounded-full bg-teal-primary" />
                        <span className="truncate">{device}</span>
                      </div>
                      <div className="mt-2 text-xs text-text-muted">{devicePlans.length} 条计划</div>
                    </div>
                    {weekDays.map((date) => {
                      const dayText = formatDate(date);
                      const dayPlans = devicePlans.filter((plan) => plan.date === dayText);
                      return (
                        <div key={`${device}-${dayText}`} className="min-h-[146px] border-b border-l border-border-default bg-bg-primary/40 p-2">
                          <div className="space-y-1.5">
                            {dayPlans.map((plan) => <PlanCard key={plan.id} plan={plan} onClick={setSelectedPlan} />)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
                {!groupedByDevice.length && (
                  <div className="col-span-8 flex h-[360px] items-center justify-center text-sm text-text-muted">暂无符合筛选条件的飞行计划</div>
                )}
              </div>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[1060px] text-left text-sm">
                <thead className="sticky top-0 z-10 bg-bg-panel text-xs text-text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">计划名称</th>
                    <th className="px-4 py-3 font-medium">设备</th>
                    <th className="px-4 py-3 font-medium">航线类型</th>
                    <th className="px-4 py-3 font-medium">任务类型</th>
                    <th className="px-4 py-3 font-medium">执行时间</th>
                    <th className="px-4 py-3 font-medium">轮次</th>
                    <th className="px-4 py-3 font-medium">状态</th>
                    <th className="px-4 py-3 font-medium">飞手</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPlans.map((plan) => {
                    const meta = statusMeta[plan.status];
                    return (
                      <tr key={plan.id} onClick={() => setSelectedPlan(plan)} className="cursor-pointer border-t border-border-default hover:bg-bg-surface/40">
                        <td className="px-4 py-3 text-pink-300">{plan.name}</td>
                        <td className="px-4 py-3 text-text-primary">{plan.deviceName}<div className="mt-1 text-[11px] text-text-muted">{plan.deviceSn}</div></td>
                        <td className="px-4 py-3 text-text-secondary">{plan.routeType}</td>
                        <td className="px-4 py-3 text-text-secondary">{plan.taskType}</td>
                        <td className="px-4 py-3 font-hud text-text-primary">{plan.date} {plan.time}</td>
                        <td className="px-4 py-3 text-text-secondary">{plan.sorties}</td>
                        <td className="px-4 py-3"><span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs', meta.className)}>{meta.icon}{meta.label}</span></td>
                        <td className="px-4 py-3 text-text-secondary">{plan.pilot}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <StatusLegend plans={filteredPlans} />
        </section>
        {selectedPlan && <PlanDetailPopover plan={selectedPlan} onClose={() => setSelectedPlan(null)} />}
      </div>
    </Layout>
  );
}

export default FlightPlans;

















