import { type ElementType, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import {
  ArrowLeft,
  BatteryCharging,
  Box,
  Building2,
  CalendarDays,
  Camera,
  CircleX,
  ChevronRight,
  Clock3,
  Cpu,
  Database,
  Eye,
  Fan,
  FileText,
  Gauge,
  Grid3X3,
  HardDrive,
  Home,
  Info,
  Layers,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Monitor,
  PenLine,
  Plane,
  Plug,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Users,
  Wifi,
  Wrench,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Layout from "@/components/Layout";
import CesiumMap, { type CesiumMapPoint } from "@/components/CesiumMap";
import AgoraLivePlayer from "@/components/AgoraLivePlayer";
import { getDevices, getLegacyWorkspaceId, getMapDeviceStatus } from "@/api/legacy";
import { getDeviceOnboarding, refreshDeviceLive, startDeviceLive, type DeviceLiveInfo, type DeviceOnboardingInfo } from "@/api/device";
import { wgs84ToGcj02 } from "@/lib/coordinates";

type DeviceStatus = "online" | "offline";
type DeviceKind = "dock" | "drone" | "payload" | "monitor";

interface ManagedDevice {
  raw?: Record<string, unknown>;
  id: string;
  name: string;
  model: string;
  department: string;
  mode: string;
  project: string;
  sn: string;
  status: DeviceStatus;
  firmware: string;
  insurance: string;
  joinedAt: string;
  kind: DeviceKind;
  childSn?: string;
  workspaceId?: string;
  firmwareLatest?: string;
  battery?: number;
  temperature?: number;
  longitude?: number;
  latitude?: number;
  lastSyncAt?: string;
  monitorBound?: string;
  liveSupported?: boolean;
  liveStatusAvailable?: boolean;
  livePlaybackUrl?: string;
}

const DEFAULT_LOCATION = { longitude: 117.227, latitude: 31.82 };

function pick(row: Record<string, unknown>, keys: string[], fallback = "") {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value);
    }
  }
  return fallback;
}

function flatten(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (!payload || typeof payload !== "object") return [];
  const row = payload as Record<string, unknown>;
  const data = row.data as Record<string, unknown> | undefined;
  const candidates = [row.list, row.devices, row.records, data?.list, data?.devices, data?.records];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate as Record<string, unknown>[];
  }
  return [];
}

function parseMaybeJson(value: unknown): any {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return typeof value === "object" ? value : null;
}

function numberFrom(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function readLocation(row: Record<string, unknown>) {
  const directLongitude = numberFrom(row, [
    "longitude",
    "lng",
    "lon",
    "x",
    "device_longitude",
    "deviceLongitude",
    "current_longitude",
    "currentLongitude",
    "home_longitude",
    "homeLongitude",
    "position_lng",
    "positionLng",
  ]);
  const directLatitude = numberFrom(row, [
    "latitude",
    "lat",
    "y",
    "device_latitude",
    "deviceLatitude",
    "current_latitude",
    "currentLatitude",
    "home_latitude",
    "homeLatitude",
    "position_lat",
    "positionLat",
  ]);
  if (directLongitude !== undefined && directLatitude !== undefined) {
    return { longitude: directLongitude, latitude: directLatitude };
  }

  const nested = parseMaybeJson(row.position) || parseMaybeJson(row.location) || parseMaybeJson(row.osd) || {};
  const longitude = Number(nested.longitude ?? nested.lng ?? nested.lon ?? nested.x);
  const latitude = Number(nested.latitude ?? nested.lat ?? nested.y);
  if (Number.isFinite(longitude) && Number.isFinite(latitude)) return { longitude, latitude };
  return {};
}

function extractSn(row: Record<string, unknown>) {
  return pick(row, ["device_sn", "deviceSn", "sn", "dock_sn", "dockSn", "gateway_sn", "gatewaySn"], "");
}

function statusFrom(row: Record<string, unknown>): DeviceStatus {
  const raw = pick(row, ["online_status", "onlineStatus", "status", "device_status", "deviceStatus"], "").toLowerCase();
  if (["1", "true", "online", "normal", "standby", "flying"].includes(raw)) return "online";
  return "offline";
}

function kindFrom(row: Record<string, unknown>, model: string): DeviceKind {
  const domain = Number(row.domain ?? row.device_domain ?? -1);
  const lower = model.toLowerCase();
  if (domain === 3 || lower.includes("dock")) return "dock";
  if (domain === 0 || lower.includes("m3") || lower.includes("matrice")) return "drone";
  return "dock";
}

function normalizeDevice(row: Record<string, unknown>, index: number): ManagedDevice {
  const sn = extractSn(row) || `device-${index + 1}`;
  const model = pick(row, ["device_model", "deviceModel", "model", "device_type_name", "typeName"], "-").toUpperCase();
  const name = pick(row, ["nickname", "device_name", "deviceName", "name", "callsign"], sn);
  const project = pick(row, ["project_name", "projectName", "workspace_name", "workspaceName", "workspace_id", "workspaceId"], "-");
  const department = pick(row, ["department", "department_name", "org_name", "organization", "tenant_name"], "-");
  const location = readLocation(row);
  return {
    raw: row,
    id: pick(row, ["id", "device_id", "deviceId"], sn),
    name,
    model,
    department,
    mode: pick(row, ["mode", "use_mode", "useMode"], "-"),
    project,
    sn,
    status: statusFrom(row),
    firmware: pick(row, ["firmware_version", "firmwareVersion", "version"], "-"),
    firmwareLatest: pick(row, ["latest_firmware", "latestFirmware"], "-"),
    insurance: pick(row, ["insurance", "insurance_status", "insuranceStatus"], "-"),
    joinedAt: pick(row, ["bound_time", "boundTime", "login_time", "loginTime", "create_time", "createTime"], "--"),
    lastSyncAt: pick(row, ["last_sync_time", "lastSyncTime", "update_time", "updateTime", "login_time", "loginTime"], ""),
    kind: kindFrom(row, model),
    childSn: pick(row, ["child_sn", "childSn", "drone_sn", "droneSn"], ""),
    workspaceId: pick(row, ["workspace_id", "workspaceId"], ""),
    monitorBound: pick(row, ["monitor_bound", "monitorBound", "guardian", "guardian_name"], ""),
    liveSupported: Boolean((row as Record<string, unknown>).live_capacity ?? (row as Record<string, unknown>).liveCapacity),
    liveStatusAvailable: Boolean((row as Record<string, unknown>).live_status_available ?? (row as Record<string, unknown>).liveStatusAvailable),
    battery: Number(row.battery ?? row.capacity_percent ?? 0) || undefined,
    temperature: Number(row.temperature ?? row.dock_temperature ?? 0) || undefined,
    ...location,
  };
}

function StatusText({ status }: { status: DeviceStatus }) {
  return status === "online" ? <span className="text-[#26d86c]">在线</span> : <span className="text-white">离线</span>;
}

function StatusBadge({ status }: { status: DeviceStatus }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded border px-1.5 text-xs",
        status === "online" ? "border-[#1d8f4f] bg-[#163a2a] text-[#2bec7b]" : "border-[#595561] bg-[#34323a] text-white"
      )}
    >
      {status === "online" ? "在线" : "离线"}
    </span>
  );
}

function ToolbarIcon({ icon: Icon, label, onClick }: { icon: ElementType; label: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} title={label} className="text-white/90 transition hover:text-[#4f8cff]">
      <Icon className="h-4 w-4" />
    </button>
  );
}

function InfoRow({ label, value, strong = false }: { label: string; value?: string; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <span className="text-[#c5c0d0]">{label}</span>
      <span className={cn("truncate text-white", strong && "font-semibold")}>{value || "-"}</span>
    </div>
  );
}

function KeyInfo({ label, value }: { label: string; value?: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-sm text-[#c5c0d0]">{label}</div>
      <div className="truncate text-sm font-semibold text-white">{value || "-"}</div>
    </div>
  );
}

function DebugTile({ icon: Icon, title, value = "--", action = "--" }: { icon: ElementType; title: string; value?: string; action?: string }) {
  return (
    <div className="flex min-h-[88px] flex-col items-center justify-center rounded-md border border-[#47434f] bg-[#302e37] px-3 py-3 text-center">
      <Icon className="mb-2 h-4 w-4 text-[#aaa5b4]" />
      <div className="text-xs text-[#c7c2cf]">{title}</div>
      <div className="mt-1 text-xs font-semibold text-white">{value}</div>
      <button type="button" className="mt-2 h-6 min-w-16 rounded bg-[#45424b] px-3 text-xs text-white hover:bg-[#54515d]">
        {action}
      </button>
    </div>
  );
}

function liveText(value: unknown) {
  return value === undefined || value === null ? "" : String(value);
}

function pickLiveValue(session: DeviceLiveInfo | null, snake: string, camel: string) {
  return liveText(session?.[camel] ?? session?.[snake]);
}

function DockLivePanel({ device, onClose }: { device: ManagedDevice; onClose: () => void }) {
  const workspaceId = device.workspaceId || getLegacyWorkspaceId();
  const liveSn = device.sn;
  const [session, setSession] = useState<DeviceLiveInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadLive = async (refresh = false) => {
    setLoading(true);
    setError("");
    try {
      const response = refresh
        ? await refreshDeviceLive(liveSn, workspaceId, { urlType: 0, quality: 2 })
        : await startDeviceLive(liveSn, workspaceId, { urlType: 0, quality: 2 });
      setSession(response.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "直播启动失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLive(false);
  }, [liveSn, workspaceId]);

  const agoraAppId = pickLiveValue(session, "agora_app_id", "agoraAppId");
  const agoraChannel = pickLiveValue(session, "agora_channel", "agoraChannel");
  const agoraToken = pickLiveValue(session, "agora_token", "agoraToken");
  const agoraUid = session?.agoraUid ?? session?.agora_uid ?? 0;
  const playbackUrl = pickLiveValue(session, "play_url", "playUrl") || liveText(session?.url);
  const canPlayAgora = Boolean(agoraAppId && agoraChannel && agoraToken);

  return (
    <section className="rounded-md border border-[#514d59] bg-[#302e37] p-3">
      <div className="mb-2 flex h-6 items-center justify-between">
        <div className="text-sm font-semibold text-white">机场直播</div>
        <div className="flex items-center gap-3 text-white">
          <button type="button" title="切换直播源" className="text-white/90 hover:text-[#6da3ff]">
            <Radio className="h-4 w-4" />
          </button>
          <button type="button" title="刷新直播" onClick={() => void loadLive(true)} className="text-white/90 hover:text-[#6da3ff]">
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </button>
          <button type="button" onClick={onClose} title="关闭直播" className="text-white/90 hover:text-[#6da3ff]">
            <CircleX className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="relative h-[296px] overflow-hidden bg-black">
        {canPlayAgora ? (
          <AgoraLivePlayer appId={agoraAppId} channel={agoraChannel} token={agoraToken} uid={agoraUid} />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black text-center text-xs text-white/70">
            <div className="mb-2 h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-[#3478f6]" />
            <div>{loading ? "正在启动机场直播..." : error || "等待后端返回 Agora 直播参数"}</div>
            {playbackUrl && <div className="mt-2 max-w-[90%] truncate text-[11px] text-white/45">回退地址：{playbackUrl}</div>}
          </div>
        )}
        <div className="absolute left-3 top-3 rounded bg-black/50 px-2 py-1 text-[10px] font-mono text-white/75">SN {liveSn}</div>
        <div className="absolute bottom-3 right-3 rounded bg-black/55 px-2 py-1 text-[10px] text-white/75">
          {canPlayAgora ? "Agora" : session ? "等待推流" : "启动中"}
        </div>
      </div>
    </section>
  );
}

function DeviceOpsModal({ device, onClose }: { device: ManagedDevice; onClose: () => void }) {
  const droneSn = device.childSn || "-";
  const [dockLiveOpen, setDockLiveOpen] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-6">
      <div className="max-h-[88vh] w-[886px] overflow-hidden rounded-md border border-[#3b3843] bg-[#2a2931] shadow-2xl">
        <div className="flex h-12 items-center justify-between border-b border-[#4a4652] px-4">
          <div className="text-lg font-semibold text-white">设备运维</div>
          <button type="button" onClick={onClose} className="text-[#aaa5b4] hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[calc(88vh-48px)] overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            {dockLiveOpen ? (
              <DockLivePanel device={device} onClose={() => setDockLiveOpen(false)} />
            ) : (
              <section className="rounded-md border border-[#514d59] bg-[#302e37] p-4">
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-3 text-sm font-semibold text-white">
                      {device.name}
                      <span className="flex items-center gap-1 text-xs text-[#2bec7b]">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#26d86c]" />
                        空闲中
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#aaa5b4]"><Info className="h-3.5 w-3.5" />N/A</div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-[#d7d2df]"><Box className="h-3.5 w-3.5" />{device.model}<span>SN {device.sn}</span></div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDockLiveOpen(true)}
                      className="inline-flex h-7 items-center gap-1 rounded bg-[#3478f6] px-2.5 text-xs font-semibold text-white hover:bg-[#4d8bff]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      直播
                    </button>
                    <img src="/dock3-render.png" alt="dock" className="h-16 w-24 object-contain" />
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-3 text-xs">
                  {[
                    ["累计运营时长", "189d 0h"],
                    ["作业架次", "95"],
                    ["搜星数", "7 / 31"],
                    ["部署模式", "固定"],
                    ["锁定状态", "已标定"],
                    ["供电电压", "28.16 V"],
                    ["网络", "3KB/s"],
                    ["备降点", "已设置"],
                    ["舱电池开关", "已打开"],
                    ["舱电池电压", "13.48 V"],
                    ["舱电池温度", "27.2°C"],
                    ["舱内温度", "24.5°C"],
                    ["舱外温度", "25.1°C"],
                    ["雨量", "无雨"],
                    ["风速", "1.5m/s"],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded border border-[#47434f] bg-[#2b2931] px-2 py-2 text-center">
                      <div className="font-semibold text-white">{value}</div>
                      <div className="mt-1 text-[#aaa5b4]">{label}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-md border border-[#514d59] bg-[#302e37] p-4">
              <div className="mb-3 flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-3 text-sm font-semibold text-white">
                    无人机
                    <span className="flex items-center gap-1 text-xs text-white">
                      <span className="h-2.5 w-2.5 rounded-full bg-white" />-
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#aaa5b4]"><Info className="h-3.5 w-3.5" />N/A</div>
                  <div className="mt-3 flex items-center gap-2 text-xs text-[#d7d2df]"><Plane className="h-3.5 w-3.5" />SN {droneSn}</div>
                </div>
                <img src="/matrice4d-render.png" alt="drone" className="h-16 w-28 object-contain" />
              </div>
              <div className="grid grid-cols-4 gap-3 text-xs">
                {[
                  ["累计飞行时长", "--"],
                  ["作业架次", "--"],
                  ["搜星数", "--"],
                  ["图传", "--"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded border border-[#47434f] bg-[#2b2931] px-2 py-2 text-center">
                    <div className="font-semibold text-white">{value}</div>
                    <div className="mt-1 text-[#aaa5b4]">{label}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded border border-[#47434f] bg-[#2b2931] p-3">
                <div className="grid grid-cols-5 gap-2 text-center text-xs text-white">
                  {[[BatteryCharging, "循环次数"], [HardDrive, "高电量存储"], [Gauge, "电压"], [Cpu, "温度"], [BatteryCharging, "电量"]].map(([Icon, label]) => {
                    const TileIcon = Icon as ElementType;
                    return (
                      <div key={String(label)} className="min-w-0">
                        <TileIcon className="mx-auto mb-1 h-4 w-4 text-[#aaa5b4]" />
                        <div className="text-[#aaa5b4]">{label as string}</div>
                        <div>--</div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                {["飞行夜航灯", "备降转移高", "限高", "限远", "避障", "运行模式"].map((label) => (
                  <div key={label} className="rounded border border-[#47434f] bg-[#2b2931] px-2 py-2 text-center text-white">
                    <span className="text-[#aaa5b4]">{label}</span> --
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="mt-3 rounded-md border border-[#514d59] bg-[#302e37] p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                远程调试
                <span className="relative inline-flex h-5 w-10 items-center rounded-full bg-[#77737d]">
                  <span className="ml-0.5 h-4 w-4 rounded-full bg-white" />
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-white">
                <span className="inline-flex items-center gap-1"><Fan className="h-3.5 w-3.5" />飞机在舱内</span>
                <button className="inline-flex h-7 items-center gap-1 rounded bg-[#3478f6] px-3 font-semibold"><LocateFixed className="h-3.5 w-3.5" />飞机位置</button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-5">
              <div>
                <div className="mb-3 text-sm font-semibold text-white">机场调试</div>
                <div className="grid grid-cols-3 gap-3">
                  <DebugTile icon={Settings2} title="机场系统" action="重启" />
                  <DebugTile icon={Box} title="舱盖" />
                  <DebugTile icon={FileText} title="--" action="设置" />
                  <DebugTile icon={Gauge} title="机场声光报警" />
                  <DebugTile icon={RotateCcw} title="照片空中回传" />
                  <DebugTile icon={Fan} title="空调" action="--⌄" />
                </div>
              </div>
              <div>
                <div className="mb-3 text-sm font-semibold text-white">飞行器调试</div>
                <div className="grid grid-cols-3 gap-3">
                  <DebugTile icon={Power} title="飞行器电源" value="关机" action="开机" />
                  <DebugTile icon={BatteryCharging} title="飞行器充电" value="未充电" action="充电" />
                  <DebugTile icon={Radio} title="4G图传" />
                  <DebugTile icon={FileText} title="--" action="设置" />
                  <DebugTile icon={HardDrive} title="飞行器储存" action="格式化" />
                  <DebugTile icon={Settings2} title="相机设置" action="设置" />
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
function DeviceDetail({ device, onBack }: { device: ManagedDevice; onBack: () => void }) {
  const [activeTab, setActiveTab] = useState<"dock" | "drone">("dock");
  const [opsOpen, setOpsOpen] = useState(false);
  const hasLocation = Number.isFinite(device.longitude) && Number.isFinite(device.latitude);
  const longitude = hasLocation ? Number(device.longitude) : DEFAULT_LOCATION.longitude;
  const latitude = hasLocation ? Number(device.latitude) : DEFAULT_LOCATION.latitude;
  const mapLocation = hasLocation ? wgs84ToGcj02(longitude, latitude) : DEFAULT_LOCATION;
  const mapPoint: CesiumMapPoint | null = hasLocation
    ? {
        id: device.sn,
        name: device.name,
        longitude: mapLocation.longitude,
        latitude: mapLocation.latitude,
        type: "dock",
        color: device.status === "online" ? "#2BE67B" : "#3478F6",
        raw: device,
      }
    : null;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#2f2d35] bg-[#292830] px-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#6da3ff]">
          <ArrowLeft className="h-4 w-4" />
          机场设备详情
        </button>
        <div className="flex items-center gap-1 rounded bg-[#34323a] p-1 text-sm">
          <button
            type="button"
            onClick={() => setActiveTab("dock")}
            className={cn("h-7 rounded px-3", activeTab === "dock" ? "bg-[#3478f6] text-white" : "text-[#d6d2df] hover:text-white")}
          >
            机场详情
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("drone")}
            className={cn("h-7 rounded px-3", activeTab === "drone" ? "bg-[#3478f6] text-white" : "text-[#d6d2df] hover:text-white")}
          >
            无人机详情
          </button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[500px_minmax(0,1fr)] gap-3 p-2">
        <div className="flex min-h-0 flex-col gap-3 overflow-hidden">
          <section className="shrink-0 rounded-sm bg-[#2f2d36]">
            <div className="flex h-9 items-center justify-between px-3 text-sm font-semibold text-white">
              <span>设备信息</span>
              <div className="flex items-center gap-3">
                <ToolbarIcon icon={PenLine} label="编辑" />
                <ToolbarIcon icon={Settings2} label="设置" />
                <ToolbarIcon icon={Wrench} label="设备运维" onClick={() => setOpsOpen(true)} />
                <ToolbarIcon icon={Info} label="告警" />
                <ToolbarIcon icon={FileText} label="日志" />
                <ToolbarIcon icon={UploadCloud} label="同步" />
              </div>
            </div>

            <div className="px-3 pb-4 pt-2">
              <div className="grid grid-cols-[148px_minmax(0,1fr)] gap-5">
                <div className="flex items-center justify-center">
                  <img src={device.kind === "drone" ? "/matrice4d-render.png" : "/dock3-render.png"} alt={device.model} className="h-28 w-32 object-contain" />
                </div>
                <div className="min-w-0 pt-3">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="text-base font-bold text-white">{activeTab === "drone" ? "无人机" : device.name}</span>
                    <StatusBadge status={device.status} />
                  </div>
                  <InfoRow label="所属部门" value={device.department === "--" ? "-" : device.department} />
                  <InfoRow label="使用模式" value={device.mode} strong />
                  <InfoRow label="分配项目" value={device.project} />
                  <InfoRow label="绑定无人机" value={device.childSn || "-"} />
                  <InfoRow label="机场监控卫士" value={device.monitorBound || "暂未绑定"} strong />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-x-12 gap-y-4">
                <KeyInfo label="机场型号" value={device.model} />
                <KeyInfo label="设备SN码" value={device.sn} />
                <KeyInfo label="加入时间" value={device.joinedAt} />
                <KeyInfo label="最近同步时间" value={device.lastSyncAt || device.joinedAt} />
                <KeyInfo label="固件版本" value={device.firmware} />
              </div>
            </div>
          </section>

          <section className="flex min-h-0 flex-1 flex-col rounded-sm bg-[#2f2d36]">
            <div className="flex h-10 shrink-0 items-center justify-between px-3 text-sm font-semibold text-white">
              <div className="flex items-center gap-2">
                最后上报位置
                <MapIcon className="h-4 w-4 text-[#d7d2df]" />
              </div>
              <div className="flex items-center gap-2 text-[#c9c4d2]">
                <Clock3 className="h-4 w-4" />
                <span>上报时间：{device.lastSyncAt || device.joinedAt || "--"}</span>
                <RefreshCw className="h-4 w-4" />
              </div>
            </div>
            <div className="relative min-h-[300px] flex-1 border-t border-[#3a3742]">
              <CesiumMap
                className="h-full min-h-[300px]"
                points={mapPoint ? [mapPoint] : []}
                focus={{ longitude: mapLocation.longitude, latitude: mapLocation.latitude, height: 420 }}
                highResolution
                recenterKey={`${device.sn}-${mapLocation.longitude}-${mapLocation.latitude}`}
              />
              {hasLocation ? (
                <div className="pointer-events-none absolute left-3 top-3 rounded bg-black/55 px-2 py-1 text-xs text-white">
                  上报 {longitude.toFixed(6)}, {latitude.toFixed(6)}
                </div>
              ) : (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 text-sm text-white">
                  数据库暂无该机场位置
                </div>
              )}
            </div>
          </section>
        </div>

        <section className="flex min-h-0 flex-col rounded-sm bg-[#2f2d36]">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#3a3742] px-3">
            <div className="text-sm font-semibold text-white">飞行记录</div>
            <div className="flex items-center gap-2 text-sm text-[#bcb6c7]">
              <div className="flex h-8 w-40 items-center gap-2 rounded bg-[#3a3841] px-3">
                <CalendarDays className="h-4 w-4 text-[#8f8998]" />
                <span>选择日期</span>
              </div>
              <span>至</span>
              <div className="flex h-8 w-40 items-center gap-2 rounded bg-[#3a3841] px-3">
                <span className="pl-5">选择日期</span>
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <table className="w-full table-fixed border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-[#383640] text-white">
                <tr>
                  <th className="px-3 py-3 font-semibold">计划名称</th>
                  <th className="w-28 px-3 py-3 font-semibold">类型</th>
                  <th className="w-28 px-3 py-3 font-semibold">状态</th>
                  <th className="w-28 px-3 py-3 font-semibold">轮次</th>
                  <th className="w-44 px-3 py-3 font-semibold">执行时间</th>
                  <th className="w-36 px-3 py-3 font-semibold">飞行信息</th>
                  <th className="w-32 px-3 py-3 font-semibold">飞手</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={7} className="h-16 border-b border-[#383641] text-center text-[#bcb6c7]">
                    暂无数据
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="flex h-12 shrink-0 items-center justify-between border-t border-[#3a3742] px-3 text-sm text-white">
            <span>共 0 条</span>
            <div className="flex items-center gap-2 text-xs text-[#bcb6c7]">
              <button className="px-2 text-[#77717f]">‹</button>
              <button className="h-8 w-8 rounded bg-[#3478f6] font-semibold text-white">1</button>
              <button className="px-2 text-[#77717f]">›</button>
              <button className="h-8 rounded bg-[#3a3841] px-4 text-white">20条/页</button>
              <span>前往</span>
              <button className="h-8 w-10 rounded bg-[#3a3841] text-white">1</button>
              <span>页</span>
            </div>
          </div>
        </section>
      </div>

      {opsOpen && <DeviceOpsModal device={device} onClose={() => setOpsOpen(false)} />}
    </div>
  );
}
function valueFrom(info: DeviceOnboardingInfo | null, keys: string[], fallback = "") {
  if (!info) return fallback;
  for (const key of keys) {
    const value = info[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") return String(value);
  }
  return fallback;
}

function boolFrom(info: DeviceOnboardingInfo | null, keys: string[], fallback = false) {
  const raw = valueFrom(info, keys, "");
  if (!raw) return fallback;
  return raw === "true" || raw === "1";
}

async function copyToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back below for public HTTP deployments where Clipboard API may be blocked.
    }
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

function BindDockModal({ onClose }: { onClose: () => void }) {
  const [info, setInfo] = useState<DeviceOnboardingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");
    getDeviceOnboarding(getLegacyWorkspaceId())
      .then((result) => {
        if (!mounted) return;
        if (result.code !== 0 || !result.data) throw new Error(result.message || "绑定信息读取失败");
        setInfo(result.data);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "绑定信息读取失败");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const mqttAnonymous = boolFrom(info, ["mqtt_anonymous", "mqttAnonymous"], false);
  const mqttPassword = valueFrom(info, ["mqtt_password", "mqttPassword"], "");
  const rows = [
    ["MQTT网关地址", valueFrom(info, ["mqtt_gateway_display", "mqttGatewayDisplay", "mqtt_gateway_address", "mqttGatewayAddress"], loading ? "读取中..." : "-")],
    ["MQTT协议", `${valueFrom(info, ["mqtt_protocol", "mqttProtocol"], "mqtts").toUpperCase()}${boolFrom(info, ["mqtt_tls", "mqttTls"], true) ? " / TLS" : ""}`],
    ["MQTT账号", mqttAnonymous ? "匿名接入" : valueFrom(info, ["mqtt_username", "mqttUsername"], loading ? "读取中..." : "-")],
    ["MQTT密码", mqttAnonymous ? "匿名接入" : mqttPassword || (loading ? "读取中..." : "-")],
    ["设备绑定码", valueFrom(info, ["device_binding_code", "deviceBindingCode", "bind_code", "bindCode", "binding_code", "bindingCode"], loading ? "读取中..." : "-")],
  ];
  const diagnosticRows = [
    ["组织ID", valueFrom(info, ["organization_id", "organizationId", "org_id", "orgId"], loading ? "读取中..." : "-")],
    ["工作空间ID", valueFrom(info, ["workspace_id", "workspaceId"], loading ? "读取中..." : "-")],
  ];

  const copyText = rows.map(([label, value]) => `${label}: ${value}`).join("\n");
  const handleCopy = async () => {
    await copyToClipboard(copyText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4">
      <div className="w-[420px] max-w-[calc(100vw-2rem)] rounded-lg border border-[#514d59] bg-[#302f39] p-4 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="text-base font-semibold text-white">机场绑定</div>
          <button type="button" onClick={onClose} className="text-[#aaa5b4] hover:text-white" aria-label="关闭机场绑定">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="border-b border-[#4a4652] pb-3 text-sm leading-6 text-[#d7d2df]">
          请在 DJI Pilot 2 云服务配置界面填写 MQTT 地址、账号、密码和绑定码。工作空间 ID 不作为现场必填项。
        </p>
        {error && (
          <div className="mt-3 rounded-md border border-red-danger/30 bg-red-danger/10 px-3 py-2 text-xs text-red-danger">
            {error}
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5">
          {rows.map(([label, value]) => (
            <div key={label} className={label === "设备绑定码" ? "col-span-2" : ""}>
              <div className="text-xs text-[#aaa5b4]">{label}</div>
              <div className="mt-1 break-all text-sm font-semibold text-white">{value}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 border-t border-[#4a4652] pt-3">
          <div className="mb-2 text-xs font-semibold text-[#aaa5b4]">后台诊断信息</div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            {diagnosticRows.map(([label, value]) => (
              <div key={label}>
                <div className="text-xs text-[#8d8798]">{label}</div>
                <div className="mt-1 break-all text-xs text-[#c9c3d2]">{value}</div>
              </div>
            ))}
          </div>
        </div>
        {info?.note && <div className="mt-4 rounded-md bg-black/20 px-3 py-2 text-xs leading-5 text-[#c9c3d2]">{String(info.note)}</div>}
        <div className="mt-5 border-t border-[#4a4652] pt-3 text-right">
          <button type="button" onClick={handleCopy} disabled={loading || !!error} className="h-8 rounded bg-[#3478f6] px-7 text-sm font-semibold text-white hover:bg-[#4d8bff] disabled:cursor-not-allowed disabled:opacity-50">
            {copied ? "已复制" : loading ? "读取中" : "一键复制"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Device() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [devices, setDevices] = useState<ManagedDevice[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [bindOpen, setBindOpen] = useState(false);

  const selectedSn = searchParams.get("deviceId") || "";
  const selectedDevice = useMemo(
    () => devices.find((device) => device.sn === selectedSn || device.id === selectedSn),
    [devices, selectedSn]
  );

  const loadDevices = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const workspaceId = getLegacyWorkspaceId();
      const [deviceResult, mapResult] = await Promise.allSettled([getDevices(workspaceId), getMapDeviceStatus(workspaceId)]);
      if (deviceResult.status !== "fulfilled") throw deviceResult.reason;
      const deviceRows = flatten(deviceResult.value);
      const mapRows = mapResult.status === "fulfilled" ? flatten(mapResult.value) : [];
      const statusBySn = new Map<string, Record<string, unknown>>();
      mapRows.forEach((row) => {
        const sn = extractSn(row);
        if (sn) statusBySn.set(sn, row);
      });
      const next = deviceRows
        .map((row, index) => {
          const sn = extractSn(row);
          return normalizeDevice({ ...(sn ? statusBySn.get(sn) : undefined), ...row }, index);
        })
        .filter((item) => item.sn && !item.sn.startsWith("device-"));
      setDevices(next);
      if (!next.length) setLoadError("数据库暂无机场设备");
    } catch (error) {
      setDevices([]);
      setLoadError(error instanceof Error ? error.message : "设备接口暂不可用");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  const filteredDevices = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return devices.filter((device) => {
      if (!keyword) return true;
      return [device.name, device.model, device.department, device.project, device.sn, device.firmware]
        .join(" ")
        .toLowerCase()
        .includes(keyword);
    });
  }, [devices, query]);

  const onlineCount = devices.filter((item) => item.status === "online").length;
  const offlineCount = devices.length - onlineCount;

  if (selectedDevice) {
    return (
      <Layout>
        <div className="h-[calc(100dvh-44px)] bg-bg-primary p-3 text-text-primary">
          <DeviceDetail device={selectedDevice} onBack={() => setSearchParams({})} />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="flex h-[calc(100dvh-44px)] flex-col bg-bg-primary p-3 text-text-primary">
        <div className="mb-3 flex shrink-0 items-center justify-between rounded-lg border border-border-default bg-bg-panel p-3">
          <div>
            <h1 className="text-lg font-semibold text-text-primary">设备管理</h1>
            <div className="mt-1 text-xs text-text-muted">
              设备总数 {devices.length} · 在线 {onlineCount} · 离线 {offlineCount}
              {loadError ? ` · ${loadError}` : ""}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-64 items-center rounded-md border border-border-default bg-bg-surface px-3">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="机场名称 / SN / 项目"
                className="min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-muted"
              />
              <Search className="h-4 w-4 text-text-muted" />
            </div>
            <button type="button" onClick={loadDevices} className="inline-flex h-9 items-center gap-1 rounded-md border border-border-default bg-bg-surface px-3 text-sm text-text-primary hover:bg-bg-hover">
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              刷新
            </button>
            <button type="button" onClick={() => setBindOpen(true)} className="h-9 rounded-md bg-teal-primary px-4 text-sm font-medium text-text-inverse hover:bg-teal-primary/90">
              绑定机场
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border-default bg-bg-panel">
          <table className="w-full table-fixed border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-bg-surface text-text-primary">
              <tr className="border-b border-border-default">
                <th className="w-[170px] px-3 py-3 font-semibold">设备名称 <span className="ml-1 text-text-muted">↓A</span></th>
                <th className="w-[110px] px-3 py-3 font-semibold">设备型号</th>
                <th className="w-[190px] px-3 py-3 font-semibold">归属部门</th>
                <th className="w-[90px] px-3 py-3 font-semibold">使用模式</th>
                <th className="w-[210px] px-3 py-3 font-semibold">分配项目</th>
                <th className="w-[180px] px-3 py-3 font-semibold">设备SN</th>
                <th className="w-[90px] px-3 py-3 font-semibold">状态</th>
                <th className="w-[130px] px-3 py-3 font-semibold">固件版本</th>
                <th className="w-[110px] px-3 py-3 font-semibold">保险状态</th>
                <th className="w-[170px] px-3 py-3 font-semibold">加入时间</th>
                <th className="w-[150px] px-3 py-3 font-semibold">操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredDevices.map((device) => (
                <tr key={device.id} className="border-b border-border-default text-text-primary hover:bg-bg-hover/60">
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => setSearchParams({ deviceId: device.sn })}
                      className="flex max-w-full items-center gap-2 text-left hover:text-teal-primary"
                    >
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                      <span className="truncate">{device.name}</span>
                    </button>
                  </td>
                  <td className="px-3 py-3">{device.model}</td>
                  <td className="truncate px-3 py-3">{device.department}</td>
                  <td className="px-3 py-3">{device.mode}</td>
                  <td className="truncate px-3 py-3">{device.project}</td>
                  <td className="truncate px-3 py-3 font-mono">{device.sn}</td>
                  <td className="px-3 py-3"><StatusText status={device.status} /></td>
                  <td className="px-3 py-3">{device.firmware}</td>
                  <td className="px-3 py-3 text-text-muted">{device.insurance}</td>
                  <td className="px-3 py-3">{device.joinedAt}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSearchParams({ deviceId: device.sn })}
                        className="inline-flex items-center gap-1 text-teal-primary hover:text-teal-primary/80"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        查看详情
                      </button>
                      <button type="button" className="inline-flex items-center gap-1 text-red-danger hover:text-red-danger/80">
                        <Trash2 className="h-3.5 w-3.5" />
                        删除设备
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredDevices.length === 0 && (
            <div className="flex h-64 items-center justify-center text-sm text-text-muted">
              {devices.length === 0 ? "数据库暂无机场设备，绑定成功后会在这里显示" : "没有找到匹配的机场设备"}
            </div>
          )}
        </div>
        {bindOpen && <BindDockModal onClose={() => setBindOpen(false)} />}
      </div>
    </Layout>
  );
}

















