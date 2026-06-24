import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  AlertTriangle,
  ArrowLeft,
  Battery,
  Camera,
  Cpu,
  FileText,
  Maximize2,
  Plane,
  RadioTower,
  Signal,
  Video,
} from "lucide-react";
import Layout from "@/components/Layout";
import AIOverlay, { demoDetections } from "@/components/AIOverlay";
import SignalBars from "@/components/SignalBars";
import StatusBadge from "@/components/StatusBadge";
import {
  getFlightDeviceStatus,
  listFlightDevices,
  openLiveStream,
  type FlightDevice,
  type FlightDeviceStatus,
  type LiveStreamSession,
} from "@/api/flight";

const fallbackDevices: FlightDevice[] = [
  {
    deviceId: "dock3-aircraft-01",
    dockId: "Dock 3-01",
    aircraftSn: "DJI-DEMO-001",
    displayName: "Matrice 4D-01",
    status: "IN_FLIGHT",
    batteryPercent: 68,
    currentMissionId: "mission-demo-01",
  },
  {
    deviceId: "dock3-aircraft-02",
    dockId: "Dock 3-02",
    aircraftSn: "DJI-DEMO-002",
    displayName: "Matrice 4D-02",
    status: "READY",
    batteryPercent: 92,
    currentMissionId: null,
  },
];

const fallbackStatus: FlightDeviceStatus = {
  deviceId: "dock3-aircraft-01",
  status: "IN_FLIGHT",
  batteryPercent: 68,
  latitude: 30.58,
  longitude: 114.45,
  altitudeMeters: 86,
  speedMetersPerSecond: 6.8,
  windLevel: 3,
  heading: 128,
  gpsSignal: 13,
  videoTransmission: 4,
  remainingFlightTime: 1260,
  activeMissionId: "mission-demo-01",
  telemetryTimestamp: Date.now(),
};

const statusText: Record<FlightDevice["status"], string> = {
  IDLE: "空闲",
  READY: "待命",
  IN_FLIGHT: "飞行中",
  RETURNING: "返航中",
  CHARGING: "充电中",
  OFFLINE: "离线",
  WARNING: "告警",
};

const statusBadge: Record<FlightDevice["status"], "normal" | "warning" | "danger" | "cyan"> = {
  IDLE: "normal",
  READY: "normal",
  IN_FLIGHT: "cyan",
  RETURNING: "warning",
  CHARGING: "warning",
  OFFLINE: "danger",
  WARNING: "danger",
};

export default function VideoMonitor() {
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get("projectId") || "未绑定项目";
  const requestedDeviceId = searchParams.get("deviceId") || "dock3-aircraft-01";
  const [devices, setDevices] = useState<FlightDevice[]>(fallbackDevices);
  const [selectedDeviceId, setSelectedDeviceId] = useState(requestedDeviceId);
  const [deviceStatus, setDeviceStatus] = useState<FlightDeviceStatus>(fallbackStatus);
  const [liveSession, setLiveSession] = useState<LiveStreamSession | null>(null);
  const [backendReady, setBackendReady] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true);

  const selectedDevice = useMemo(
    () => devices.find((device) => device.deviceId === selectedDeviceId) ?? devices[0],
    [devices, selectedDeviceId]
  );

  const refreshVideoState = useCallback(async () => {
    try {
      const devicesResponse = await listFlightDevices();
      const nextDevices = devicesResponse.data?.length ? devicesResponse.data : fallbackDevices;
      const nextDeviceId = nextDevices.some((device) => device.deviceId === selectedDeviceId)
        ? selectedDeviceId
        : nextDevices[0].deviceId;
      setDevices(nextDevices);
      setSelectedDeviceId(nextDeviceId);

      const [statusResponse, streamResponse] = await Promise.all([
        getFlightDeviceStatus(nextDeviceId),
        openLiveStream(nextDeviceId),
      ]);
      setDeviceStatus(statusResponse.data);
      setLiveSession(streamResponse.data);
      setBackendReady(true);
    } catch {
      setDevices(fallbackDevices);
      setDeviceStatus({ ...fallbackStatus, deviceId: selectedDeviceId });
      setBackendReady(false);
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    setSelectedDeviceId(requestedDeviceId);
  }, [requestedDeviceId]);

  useEffect(() => {
    refreshVideoState();
    const timer = window.setInterval(refreshVideoState, 5000);
    return () => window.clearInterval(timer);
  }, [refreshVideoState]);

  return (
    <Layout>
      <div className="min-h-[calc(100dvh-44px)] overflow-y-auto bg-bg-primary text-text-primary">
        <div className="mx-auto max-w-[1800px] p-3">
          <header className="mb-3 rounded-lg border border-border-default bg-bg-panel p-3">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/monitor?projectId=${projectId}&deviceId=${selectedDeviceId}`}
                    className="inline-flex items-center gap-1 rounded-md border border-border-default bg-bg-surface px-2 py-1 text-xs text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    返回项目监控
                  </Link>
                  <StatusBadge
                    status={statusBadge[selectedDevice?.status ?? "OFFLINE"]}
                    text={statusText[selectedDevice?.status ?? "OFFLINE"]}
                    className="scale-90 origin-left"
                  />
                  <span className="text-xs text-text-muted">
                    数据源：{backendReady ? "飞控服务" : "演示视频"}
                  </span>
                </div>
                <h1 className="truncate text-xl font-semibold text-text-primary">
                  视频监控 · {selectedDevice?.displayName ?? selectedDeviceId}
                </h1>
                <div className="mt-1 text-xs text-text-secondary">
                  项目：{projectId} · 机场：{selectedDevice?.dockId ?? "-"} · 设备：{selectedDeviceId}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <div className="rounded-lg border border-border-default bg-bg-surface/60 p-2">
                  <div className="text-[10px] text-text-muted">电量</div>
                  <div className="mt-1 font-hud text-lg text-text-primary">{deviceStatus.batteryPercent}%</div>
                </div>
                <div className="rounded-lg border border-border-default bg-bg-surface/60 p-2">
                  <div className="text-[10px] text-text-muted">高度</div>
                  <div className="mt-1 font-hud text-lg text-text-primary">{Math.round(deviceStatus.altitudeMeters)}m</div>
                </div>
                <div className="rounded-lg border border-border-default bg-bg-surface/60 p-2">
                  <div className="text-[10px] text-text-muted">速度</div>
                  <div className="mt-1 font-hud text-lg text-text-primary">{deviceStatus.speedMetersPerSecond.toFixed(1)}m/s</div>
                </div>
                <div className="rounded-lg border border-cyan-info/25 bg-cyan-info/10 p-2">
                  <div className="text-[10px] text-text-muted">直播协议</div>
                  <div className="mt-1 font-hud text-lg text-cyan-info">{liveSession?.protocol?.toUpperCase() ?? "DEMO"}</div>
                </div>
              </div>
            </div>
          </header>

          <main className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
            <section className="relative min-h-[640px] overflow-hidden rounded-lg border border-border-default bg-bg-panel">
              <img
                src="./fpv-feed-placeholder.jpg"
                alt="drone video stream"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-bg-primary/30 via-transparent to-bg-primary/45" />
              <div className="absolute inset-0 video-scanline pointer-events-none" />

              {aiEnabled && demoDetections.map((detection, index) => <AIOverlay key={index} {...detection} />)}

              <div className="absolute left-4 top-4 rounded-lg border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                  <Video className="h-4 w-4 text-cyan-info" />
                  实时视频流
                </div>
                <div className="mt-1 font-mono text-[10px] text-text-muted">
                  {liveSession?.playbackUrl ?? "/fc/live/streams/demo/playback"}
                </div>
              </div>

              <div className="absolute right-4 top-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setAiEnabled((current) => !current)}
                  className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-xs ${
                    aiEnabled
                      ? "border-amber-alert/35 bg-amber-alert/10 text-amber-alert"
                      : "border-border-default bg-bg-panel/90 text-text-secondary"
                  }`}
                >
                  <Cpu className="h-3.5 w-3.5" />
                  YOLO 实时分析
                </button>
                <button className="inline-flex h-9 items-center gap-2 rounded-md border border-border-default bg-bg-panel/90 px-3 text-xs text-text-secondary">
                  <Maximize2 className="h-3.5 w-3.5" />
                  全屏
                </button>
              </div>

              <div className="absolute bottom-4 left-4 right-4 grid grid-cols-2 gap-2 md:grid-cols-5">
                <div className="rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                  <div className="text-[10px] text-text-muted">经纬度</div>
                  <div className="mt-1 font-hud text-xs text-text-primary">
                    {deviceStatus.latitude.toFixed(5)}, {deviceStatus.longitude.toFixed(5)}
                  </div>
                </div>
                <div className="rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                  <div className="text-[10px] text-text-muted">航向</div>
                  <div className="mt-1 font-hud text-xs text-text-primary">{deviceStatus.heading}°</div>
                </div>
                <div className="rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                  <div className="text-[10px] text-text-muted">GPS</div>
                  <div className="mt-1 font-hud text-xs text-text-primary">{deviceStatus.gpsSignal}</div>
                </div>
                <div className="rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                  <div className="text-[10px] text-text-muted">图传</div>
                  <SignalBars level={deviceStatus.videoTransmission} max={5} className="mt-2 h-3" />
                </div>
                <div className="rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                  <div className="text-[10px] text-text-muted">AI 目标</div>
                  <div className="mt-1 font-hud text-xs text-amber-alert">{aiEnabled ? demoDetections.length : 0}</div>
                </div>
              </div>
            </section>

            <aside className="space-y-3">
              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-text-primary">
                  <Plane className="h-4 w-4 text-teal-primary" />
                  选择视频源
                </div>
                <div className="space-y-2">
                  {devices.map((device) => (
                    <button
                      key={device.deviceId}
                      type="button"
                      onClick={() => setSelectedDeviceId(device.deviceId)}
                      className={`w-full rounded-md border px-3 py-2 text-left ${
                        selectedDeviceId === device.deviceId
                          ? "border-teal-primary/40 bg-teal-primary/10"
                          : "border-border-default bg-bg-surface/50 hover:bg-bg-hover"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-text-primary">{device.displayName}</span>
                        <span className="font-hud text-[10px] text-text-muted">{device.batteryPercent}%</span>
                      </div>
                      <div className="mt-1 text-[10px] text-text-muted">{device.dockId} · {statusText[device.status]}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-text-primary">
                  <Signal className="h-4 w-4 text-cyan-info" />
                  视频状态
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                    <div className="mb-1 flex items-center gap-1 text-[10px] text-text-muted">
                      <Battery className="h-3 w-3" />
                      电量
                    </div>
                    <div className="font-hud text-lg text-text-primary">{deviceStatus.batteryPercent}%</div>
                  </div>
                  <div className="rounded-md border border-border-default bg-bg-surface/55 p-2">
                    <div className="mb-1 text-[10px] text-text-muted">剩余时长</div>
                    <div className="font-hud text-lg text-teal-primary">{Math.round(deviceStatus.remainingFlightTime / 60)}min</div>
                  </div>
                </div>
                <div className="mt-3 rounded-md border border-border-default bg-bg-surface/55 px-3 py-2">
                  <div className="text-[10px] text-text-muted">直播会话</div>
                  <div className="mt-1 break-all font-mono text-[10px] text-text-secondary">
                    {liveSession?.sessionId ?? "demo-session"}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border-default bg-bg-panel p-3">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-text-primary">
                  <Camera className="h-4 w-4 text-amber-alert" />
                  下一步
                </div>
                <div className="space-y-2">
                  <Link
                    to={`/flight?projectId=${projectId}&deviceId=${selectedDeviceId}&mode=control`}
                    className="flex h-10 items-center justify-between rounded-md border border-teal-primary/30 bg-teal-primary/10 px-3 text-xs font-medium text-teal-primary hover:bg-teal-primary/15"
                  >
                    进入飞控
                    <RadioTower className="h-4 w-4" />
                  </Link>
                  <Link
                    to={`/media?projectId=${projectId}&eventType=annotated`}
                    className="flex h-10 items-center justify-between rounded-md border border-border-default bg-bg-surface px-3 text-xs text-text-primary hover:bg-bg-hover"
                  >
                    查看 AI 证据
                    <AlertTriangle className="h-4 w-4 text-amber-alert" />
                  </Link>
                  <Link
                    to={`/reports?projectId=${projectId}&action=generate`}
                    className="flex h-10 items-center justify-between rounded-md border border-border-default bg-bg-surface px-3 text-xs text-text-primary hover:bg-bg-hover"
                  >
                    生成报告
                    <FileText className="h-4 w-4 text-cyan-info" />
                  </Link>
                </div>
              </div>
            </aside>
          </main>
        </div>
      </div>
    </Layout>
  );
}
