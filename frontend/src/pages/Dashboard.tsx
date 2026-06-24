import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useSearchParams } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plane,
  Map,
  Video,
  Layers,
  Navigation,
  Battery,
  Wind,
  Signal,
  Pause,
  Play,
  AlertTriangle,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Eye,
  EyeOff,
  ChevronRight,
  Copy,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Cpu,
  Sparkles,
  Crosshair,
  Lock,
  Unlock,
  Cloud,
  X,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import HUDCard from "@/components/HUDCard";
import TelemetryItem from "@/components/TelemetryItem";
import CircularGauge from "@/components/CircularGauge";
import SignalBars from "@/components/SignalBars";
import EmergencySlider from "@/components/EmergencySlider";
import QuickActionButton from "@/components/QuickActionButton";
import DockStatusPanel from "@/components/DockStatusPanel";
import AIOverlay, { demoDetections } from "@/components/AIOverlay";
import StatusBadge from "@/components/StatusBadge";
import CesiumMap, { type CesiumMapPoint } from "@/components/CesiumMap";
import { cn } from "@/lib/utils";
import {
  getFlightDeviceStatus,
  listFlightDevices,
  openLiveStream,
  sendFlightCommand,
  type DeviceCommandRequest,
  type FlightDevice,
  type FlightDeviceStatus,
  type LiveStreamSession,
} from "@/api/flight";

type ViewMode = "map" | "video" | "mixed";
type VideoLayout = "1" | "4" | "9";

const COMMAND_BY_KEY: Partial<Record<string, DeviceCommandRequest["commandType"]>> = {
  W: "MOVE_FORWARD",
  A: "MOVE_LEFT",
  S: "MOVE_BACKWARD",
  D: "MOVE_RIGHT",
  Q: "ROTATE_CCW",
  E: "ROTATE_CW",
  R: "MOVE_UP",
  F: "MOVE_DOWN",
  SPACE: "PAUSE_MISSION",
};

// Simulated telemetry data
function useTelemetry() {
  const [telemetry, setTelemetry] = useState({
    battery: 67,
    speed: 12.0,
    altitude: 80,
    verticalSpeed: 0.5,
    heading: 242,
    windLevel: 4,
    windDirection: "NW",
    gps: 14,
    rcSignal: 4,
    remainingTime: 1450, // seconds
    latitude: 30.59396,
    longitude: 114.38508,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setTelemetry((prev) => ({
        ...prev,
        speed: Math.max(0, +(prev.speed + (Math.random() - 0.5) * 0.4).toFixed(1)),
        altitude: Math.max(0, Math.round(prev.altitude + (Math.random() - 0.5) * 2)),
        verticalSpeed: +((Math.random() - 0.5) * 1.2).toFixed(1),
        heading: (prev.heading + Math.round((Math.random() - 0.5) * 4) + 360) % 360,
        remainingTime: Math.max(0, prev.remainingTime - 1),
        rcSignal: Math.max(1, Math.min(5, prev.rcSignal + (Math.random() > 0.9 ? (Math.random() > 0.5 ? 1 : -1) : 0))),
        latitude: prev.latitude + (Math.random() - 0.5) * 0.0001,
        longitude: prev.longitude + (Math.random() - 0.5) * 0.0001,
      }));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return telemetry;
}

// Compass component
function Compass({ heading, size = 180 }: { heading: number; size?: number }) {
  const directions = ["N", "E", "S", "W"];
  const directionAngles = [0, 90, 180, 270];

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      {/* Outer ring */}
      <div
        className="absolute rounded-full border border-border-default bg-bg-primary/50"
        style={{ width: size, height: size }}
      >
        {/* Degree ticks */}
        {Array.from({ length: 72 }).map((_, i) => {
          const angle = i * 5;
          const isMajor = angle % 30 === 0;
          const isCardinal = angle % 90 === 0;
          const rad = ((angle - heading) * Math.PI) / 180;
          const r1 = size * 0.38;
          const r2 = size * 0.42;
          return (
            <div
              key={i}
              className={cn(
                "absolute left-1/2 top-1/2 origin-bottom",
                isCardinal ? "w-[2px] h-2 bg-teal-primary" : isMajor ? "w-[1px] h-1.5 bg-text-muted" : "w-[1px] h-1 bg-text-muted/50"
              )}
              style={{
                transform: `translate(-50%, -100%) rotate(${angle - heading}deg) translateY(-${size * 0.38}px)`,
              }}
            />
          );
        })}
        {/* Direction labels */}
        {directions.map((dir, i) => {
          const angle = ((directionAngles[i] - heading + 360) % 360) * (Math.PI / 180);
          const r = size * 0.32;
          const x = Math.sin(angle) * r;
          const y = -Math.cos(angle) * r;
          return (
            <span
              key={dir}
              className={cn(
                "absolute text-[10px] font-bold",
                dir === "N" ? "text-red-danger" : "text-text-secondary"
              )}
              style={{
                left: `calc(50% + ${x}px)`,
                top: `calc(50% + ${y}px)`,
                transform: "translate(-50%, -50%)",
              }}
            >
              {dir}
            </span>
          );
        })}
      </div>

      {/* Heading pointer (fixed, ring rotates) */}
      <div
        className="absolute left-1/2 -translate-x-1/2"
        style={{ top: size * 0.1 }}
      >
        <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[8px] border-l-transparent border-r-transparent border-t-red-danger" />
      </div>

      {/* Center aircraft icon */}
      <div className="absolute inset-0 flex items-center justify-center">
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#00C9A7"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transform: `rotate(${heading}deg)` }}
        >
          <path d="M12 2L2 22h20L12 2z" />
          <line x1="12" y1="10" x2="12" y2="18" />
          <line x1="8" y1="14" x2="16" y2="14" />
        </svg>
      </div>

      {/* Heading text */}
      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-center">
        <span className="font-hud text-lg text-text-primary leading-none">
          {heading}°
        </span>
      </div>
    </div>
  );
}

// Detection list item
function DetectionListItem({
  id,
  type,
  confidence,
  location,
  status,
  isViolation,
}: {
  id: string;
  type: string;
  confidence: number;
  location: string;
  status: string;
  isViolation: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer",
        "hover:bg-bg-hover transition-colors",
        isViolation && "border-l-2 border-l-red-danger bg-red-danger/5"
      )}
    >
      <span className="font-hud text-[10px] text-text-muted w-6 shrink-0">
        {id}
      </span>
      <span className="text-[11px] text-text-primary flex-1">{type}</span>
      <span
        className={cn(
          "font-hud text-[11px]",
          isViolation ? "text-red-danger" : "text-teal-primary"
        )}
      >
        {confidence.toFixed(1)}%
      </span>
      <span className="text-[10px] text-text-muted w-14 text-right">
        {location}
      </span>
      <span
        className={cn(
          "text-[10px]",
          isViolation ? "text-red-danger" : "text-green-hud"
        )}
      >
        {status}
      </span>
    </div>
  );
}

function ControlKeyButton({
  code,
  label,
  sub,
  active,
  wide = false,
}: {
  code: string;
  label: string;
  sub: string;
  active: boolean;
  wide?: boolean;
}) {
  return (
    <button
      className={cn(
        "flex h-16 flex-col items-center justify-center rounded-lg border text-center transition-colors",
        wide ? "col-span-2" : "",
        active
          ? "border-teal-primary bg-teal-primary text-text-inverse"
          : "border-border-default bg-bg-surface text-text-primary hover:border-teal-primary/50 hover:bg-bg-hover"
      )}
    >
      <span className="font-hud text-lg leading-none">{code}</span>
      <span className="mt-1 text-[11px] font-medium">{label}</span>
      <span className={cn("text-[9px]", active ? "text-text-inverse/80" : "text-text-muted")}>{sub}</span>
    </button>
  );
}

// Main Dashboard Component
export default function Dashboard() {
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get("projectId");
  const requestedDeviceId = searchParams.get("deviceId") ?? searchParams.get("droneId");
  const requestedMode = searchParams.get("mode");
  const simulatedTelemetry = useTelemetry();
  const [viewMode, setViewMode] = useState<ViewMode>("video");
  const [videoLayout, setVideoLayout] = useState<VideoLayout>("1");
  const [leftPanelOpen, setLeftPanelOpen] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [isFlying, setIsFlying] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);
  const [showControlPad, setShowControlPad] = useState(false);
  const [activeControlKey, setActiveControlKey] = useState<string | null>(null);
  const [flightDevices, setFlightDevices] = useState<FlightDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("dock3-aircraft-01");
  const [deviceStatus, setDeviceStatus] = useState<FlightDeviceStatus | null>(null);
  const [liveSession, setLiveSession] = useState<LiveStreamSession | null>(null);
  const [lastCommandStatus, setLastCommandStatus] = useState("待命");
  const [backendReady, setBackendReady] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [missionProgress] = useState({ current: 5, total: 12, distance: 3.2, totalDist: 7.8 });
  const [gimbal, setGimbal] = useState({ pitch: -15, yaw: 0, zoom: 1 });
  const [activeDetections, setActiveDetections] = useState(demoDetections);
  const [layerVisibility, setLayerVisibility] = useState({
    satellite: true,
    route: true,
    waypoints: true,
    aiHeatmap: true,
    terrain3d: false,
    weather: false,
  });
  const [recordingTime, setRecordingTime] = useState(872); // seconds
  const selectedDevice = flightDevices.find((device) => device.deviceId === selectedDeviceId);
  const telemetry = deviceStatus
    ? {
        battery: deviceStatus.batteryPercent,
        speed: deviceStatus.speedMetersPerSecond,
        altitude: Math.round(deviceStatus.altitudeMeters),
        verticalSpeed: simulatedTelemetry.verticalSpeed,
        heading: deviceStatus.heading,
        windLevel: deviceStatus.windLevel,
        windDirection: simulatedTelemetry.windDirection,
        gps: deviceStatus.gpsSignal,
        rcSignal: deviceStatus.videoTransmission,
        remainingTime: deviceStatus.remainingFlightTime,
        latitude: deviceStatus.latitude,
        longitude: deviceStatus.longitude,
      }
    : simulatedTelemetry;
  const djiControl = {
    workspace: "uav-inspection-prod",
    project: projectId ?? "未绑定项目",
    dock: selectedDevice?.dockId ?? "Dock 3-麻阳北TJ02",
    aircraft: selectedDevice?.displayName ?? "Matrice 4D-01",
    live: liveSession?.protocol?.toUpperCase() ?? "WebRTC",
    flightAuthority: true,
    payloadAuthority: true,
  };

  useEffect(() => {
    if (requestedDeviceId) {
      setSelectedDeviceId(requestedDeviceId);
    }
  }, [requestedDeviceId]);

  useEffect(() => {
    if (requestedMode === "control") {
      setViewMode("mixed");
      setShowControlPad(true);
    }
  }, [requestedMode]);
  const djiDemoModules = [
    { name: "设备/机场", api: "manage", state: backendReady ? selectedDevice?.status ?? "在线" : "离线兜底" },
    { name: "直播流", api: "live-stream", state: liveSession ? djiControl.live : "待打开" },
    { name: "DRC控制", api: "drc", state: backendReady ? "已连接" : "未连接" },
    { name: "飞行指令", api: "drone-control", state: lastCommandStatus },
    { name: "负载控制", api: "payload", state: "已授权" },
    { name: "指令结果", api: "cmd/result", state: "回传中" },
  ];

  const refreshFlightState = useCallback(async () => {
    try {
      const devicesResponse = await listFlightDevices();
      const devices = devicesResponse.data ?? [];
      setFlightDevices(devices);
      const preferredDeviceId = requestedDeviceId ?? selectedDeviceId;
      const nextDeviceId = devices.some((device) => device.deviceId === preferredDeviceId)
        ? preferredDeviceId
        : devices[0]?.deviceId ?? preferredDeviceId;
      setSelectedDeviceId(nextDeviceId);

      if (nextDeviceId) {
        const [statusResponse, streamResponse] = await Promise.all([
          getFlightDeviceStatus(nextDeviceId),
          openLiveStream(nextDeviceId),
        ]);
        setDeviceStatus(statusResponse.data);
        setLiveSession(streamResponse.data);
      }
      setBackendReady(true);
    } catch (error) {
      setBackendReady(false);
      console.warn("Flight service unavailable, using local telemetry fallback.", error);
    }
  }, [requestedDeviceId, selectedDeviceId]);

  useEffect(() => {
    refreshFlightState();
    const timer = window.setInterval(refreshFlightState, 5000);
    return () => window.clearInterval(timer);
  }, [refreshFlightState]);

  const sendDeviceCommand = useCallback(async (commandType: DeviceCommandRequest["commandType"], reason?: string) => {
    setLastCommandStatus(`${commandType} 下发中`);
    try {
      const response = await sendFlightCommand(selectedDeviceId, {
        commandType,
        operator: "demo-operator",
        reason,
      });
      setLastCommandStatus(`${response.data.commandType} ${response.data.status}`);
    } catch (error) {
      setLastCommandStatus(`${commandType} 失败`);
      console.warn("Failed to send flight command.", error);
    }
  }, [selectedDeviceId]);

  const handleEmergencyConfirm = useCallback(() => {
    sendDeviceCommand("EMERGENCY_LAND", "emergency-slider");
    setIsFlying(false);
    setShowEmergency(false);
  }, [sendDeviceCommand]);

  const normalizeControlKey = useCallback((key: string) => {
    if (key === " " || key === "Spacebar") return "SPACE";
    return key.length === 1 ? key.toUpperCase() : key.toUpperCase();
  }, []);

  useEffect(() => {
    if (!showControlPad) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = normalizeControlKey(event.key);
      if (["W", "A", "S", "D", "Q", "E", "R", "F", "SPACE"].includes(key)) {
        event.preventDefault();
        setActiveControlKey(key);
        const commandType = COMMAND_BY_KEY[key];
        if (commandType) {
          sendDeviceCommand(commandType, `keyboard:${key}`);
        }
      }
    };
    const handleKeyUp = () => setActiveControlKey(null);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [normalizeControlKey, sendDeviceCommand, showControlPad]);

  // Simulated detection updates
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveDetections((prev) =>
        prev.map((d) => ({
          ...d,
          confidence: Math.min(99.9, Math.max(80, d.confidence + (Math.random() - 0.5) * 3)),
        }))
      );
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // Recording timer
  useEffect(() => {
    const interval = setInterval(() => setRecordingTime((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    const h = Math.floor(m / 60);
    return `${h.toString().padStart(2, "0")}:${(m % 60).toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const copyGPS = useCallback(() => {
    navigator.clipboard?.writeText(
      `${telemetry.latitude.toFixed(5)}, ${telemetry.longitude.toFixed(5)}`
    );
  }, [telemetry.latitude, telemetry.longitude]);

  // Waypoint data
  const waypoints = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    lat: 30.59 + Math.sin(i * 0.5) * 0.01,
    lng: 114.38 + Math.cos(i * 0.5) * 0.01,
    status: i < 4 ? "completed" : i === 4 ? "current" : "pending",
    name: `WP-${(i + 1).toString().padStart(2, "0")}`,
  }));

  const cesiumWaypoints: CesiumMapPoint[] = waypoints.map((wp) => ({
    id: wp.id,
    name: wp.name,
    longitude: wp.lng,
    latitude: wp.lat,
    altitude: 0,
    status: wp.status,
    color: wp.status === "completed" ? "#00C9A7" : wp.status === "current" ? "#F5B841" : "#25D0FF",
  }));
  const cesiumPoints: CesiumMapPoint[] = [
    ...cesiumWaypoints,
    {
      id: "aircraft",
      name: selectedDevice?.aircraftSn || djiControl.aircraft,
      longitude: telemetry.longitude,
      latitude: telemetry.latitude,
      altitude: telemetry.altitude,
      type: "aircraft",
      color: "#00C9A7",
    },
  ];

  const dockStatus = {
    doorStatus: "closed" as const,
    charging: 78,
    temperature: 24,
    windSpeed: 3.2,
    weather: "晴",
    humidity: 62,
    ready: true,
  };

  return (
    <div className="min-h-[100dvh] bg-bg-primary text-text-primary overflow-hidden">
      <Navbar />

      {/* Main HUD area */}
      <div
        className="relative flex"
        style={{ height: "calc(100dvh - 44px - 72px)", marginTop: 44 }}
      >
        {/* ===== LEFT PANEL ===== */}
        <AnimatePresence>
          {leftPanelOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 280, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] }}
              className="shrink-0 overflow-hidden border-r border-border-default bg-bg-panel flex flex-col"
            >
              <div className="w-[280px] h-full overflow-y-auto p-3 space-y-3">
                {/* Aircraft Telemetry Card */}
                <HUDCard
                  title="飞行器遥测"
                  icon={<Plane className="w-4 h-4" />}
                  rightAction={
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-green-hud">在线</span>
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-hud opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-hud" />
                      </span>
                    </div>
                  }
                >
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <CircularGauge
                      value={telemetry.battery}
                      label="电量"
                      size={56}
                      strokeWidth={5}
                    />
                    <div className="space-y-0.5">
                      <TelemetryItem label="航速" value={telemetry.speed.toFixed(1)} unit="m/s" compact />
                      <TelemetryItem label="高度" value={telemetry.altitude} unit="m" compact />
                      <TelemetryItem label="垂直速度" value={`${telemetry.verticalSpeed > 0 ? "+" : ""}${telemetry.verticalSpeed.toFixed(1)}`} unit="m/s" compact />
                    </div>
                  </div>
                  <div className="mt-2 space-y-0.5 pt-2 border-t border-border-default">
                    <TelemetryItem
                      label="航向"
                      value={telemetry.heading}
                      unit="°"
                      compact
                      icon={<Navigation className="w-3 h-3" />}
                    />
                    <TelemetryItem
                      label="风速"
                      value={telemetry.windLevel}
                      unit="级"
                      compact
                      icon={<Wind className="w-3 h-3" />}
                    />
                    <TelemetryItem
                      label="风向"
                      value={telemetry.windDirection}
                      compact
                      icon={<Wind className="w-3 h-3" />}
                    />
                    <div className="flex items-center justify-between py-0.5">
                      <div className="flex items-center gap-1.5">
                        <Signal className="w-3 h-3 text-text-muted" />
                        <span className="text-[10px] text-text-secondary">GPS</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-hud text-sm text-text-primary">{telemetry.gps}</span>
                        <SignalBars level={4} max={5} />
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-0.5">
                      <div className="flex items-center gap-1.5">
                        <Signal className="w-3 h-3 text-text-muted" />
                        <span className="text-[10px] text-text-secondary">图传</span>
                      </div>
                      <SignalBars level={telemetry.rcSignal} max={5} />
                    </div>
                  </div>

                  {/* Remaining flight time */}
                  <div className="mt-3 pt-2 border-t border-border-default">
                    <div className="text-center">
                      <span className="font-hud text-3xl text-text-primary tracking-tight">
                        {formatTime(telemetry.remainingTime)}
                      </span>
                      <p className="text-[10px] text-text-secondary mt-0.5">剩余飞行时间</p>
                    </div>
                    <div className="mt-1.5 h-1 rounded-full bg-bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-primary transition-all duration-500"
                        style={{ width: `${(telemetry.remainingTime / 2160) * 100}%` }}
                      />
                    </div>
                  </div>

                  {/* GPS Coordinates */}
                  <div className="mt-2 flex items-center justify-between bg-bg-surface rounded px-2 py-1">
                    <span className="font-mono text-[10px] text-text-secondary">
                      {telemetry.latitude.toFixed(5)}, {telemetry.longitude.toFixed(5)}
                    </span>
                    <button
                      onClick={copyGPS}
                      className="p-0.5 rounded hover:bg-bg-hover text-text-muted hover:text-text-primary transition-colors"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </HUDCard>

                {/* Compass */}
                <div className="rounded-lg border border-border-default bg-bg-panel p-3 flex flex-col items-center">
                  <div className="flex items-center justify-between w-full mb-2">
                    <span className="text-sm font-semibold text-text-primary">罗盘</span>
                    <span className="font-hud text-[11px] text-text-secondary">
                      {telemetry.heading}°
                    </span>
                  </div>
                  <Compass heading={telemetry.heading} size={170} />
                  <span className="text-[10px] text-text-secondary mt-1">
                    {["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(telemetry.heading / 22.5) % 16]}
                  </span>
                </div>

                {/* Dock Quick Status */}
                <DockStatusPanel status={dockStatus} compact />

                {/* Mission Overview */}
                <HUDCard title="当前任务" icon={<Map className="w-4 h-4" />}>
                  <div className="space-y-2">
                    <p className="text-sm text-text-primary font-medium">
                      K15-K20常规巡检
                    </p>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-text-secondary">航点</span>
                      <span className="font-hud text-teal-primary">
                        {missionProgress.current}/{missionProgress.total}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-primary transition-all duration-500"
                        style={{
                          width: `${(missionProgress.current / missionProgress.total) * 100}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-text-secondary">已飞距离</span>
                      <span className="font-hud text-text-primary">
                        {missionProgress.distance}km / {missionProgress.totalDist}km
                      </span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => setIsPaused(!isPaused)}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-1 py-1.5 rounded text-xs font-medium transition-colors",
                          isPaused
                            ? "bg-teal-primary text-text-inverse"
                            : "bg-amber-alert/20 text-amber-alert hover:bg-amber-alert/30"
                        )}
                      >
                        {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                        {isPaused ? "继续" : "暂停"}
                      </button>
                      <button className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded text-xs font-medium bg-bg-surface text-red-danger hover:bg-red-danger/10 transition-colors">
                        <AlertTriangle className="w-3 h-3" />
                        取消
                      </button>
                    </div>
                  </div>
                </HUDCard>

                {/* Layer Controls */}
                <HUDCard title="地图图层" icon={<Layers className="w-4 h-4" />}>
                  <div className="space-y-1.5">
                    {[
                      { key: "satellite" as const, label: "卫星影像" },
                      { key: "route" as const, label: "航线轨迹" },
                      { key: "waypoints" as const, label: "航点标记" },
                      { key: "aiHeatmap" as const, label: "AI检测热点" },
                      { key: "terrain3d" as const, label: "三维地形" },
                      { key: "weather" as const, label: "气象图层" },
                    ].map(({ key, label }) => (
                      <label
                        key={key}
                        className="flex items-center gap-2 cursor-pointer hover:bg-bg-surface rounded px-1 py-0.5 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={layerVisibility[key]}
                          onChange={(e) =>
                            setLayerVisibility((prev) => ({
                              ...prev,
                              [key]: e.target.checked,
                            }))
                          }
                          className="rounded border-border-default bg-bg-surface text-teal-primary focus:ring-teal-primary"
                        />
                        <span className="text-[11px] text-text-secondary">{label}</span>
                      </label>
                    ))}
                  </div>
                </HUDCard>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Left panel toggle */}
        <button
          onClick={() => setLeftPanelOpen(!leftPanelOpen)}
          className="absolute left-0 top-3 z-40 p-1 bg-bg-panel border border-l-0 border-border-default rounded-r-md hover:bg-bg-surface transition-colors"
        >
          {leftPanelOpen ? (
            <PanelLeftClose className="w-3.5 h-3.5 text-text-muted" />
          ) : (
            <PanelLeftOpen className="w-3.5 h-3.5 text-text-muted" />
          )}
        </button>

        {/* ===== MAIN VIEWPORT ===== */}
        <main className="flex-1 relative overflow-hidden bg-bg-primary">
          <div className="absolute left-12 right-12 top-3 z-30 rounded-lg border border-border-default bg-bg-panel/95 px-3 py-2 backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-teal-primary" />
                <span className="text-xs font-semibold text-text-primary">DJI Cloud API 控制工作台</span>
                {projectId && (
                  <Link
                    to={`/project?projectId=${projectId}`}
                    className="rounded border border-border-default bg-bg-surface px-2 py-0.5 text-[10px] text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                  >
                    返回项目
                  </Link>
                )}
                <span className="rounded border border-teal-primary/30 bg-teal-primary/10 px-2 py-0.5 text-[10px] text-teal-primary">
                  {djiControl.workspace}
                </span>
                <span className="rounded border border-border-default bg-bg-surface px-2 py-0.5 text-[10px] text-text-secondary">
                  参考 Cloud-API-Demo-Web
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] text-text-secondary">
                <span>项目：{djiControl.project}</span>
                <span>机场：{djiControl.dock}</span>
                <span>飞行器：{djiControl.aircraft}</span>
                <span>直播：{djiControl.live}</span>
                <span className={djiControl.flightAuthority ? "text-teal-primary" : "text-amber-alert"}>
                  飞控权：{djiControl.flightAuthority ? "已获取" : "未获取"}
                </span>
                <span className={djiControl.payloadAuthority ? "text-teal-primary" : "text-amber-alert"}>
                  负载权：{djiControl.payloadAuthority ? "已获取" : "未获取"}
                </span>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5 lg:grid-cols-6">
              {djiDemoModules.map((item) => (
                <div key={item.api} className="rounded-md border border-border-default bg-bg-surface px-2 py-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-medium text-text-primary">{item.name}</span>
                    <span className="text-[9px] text-teal-primary">{item.state}</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[9px] text-text-muted">{item.api}</div>
                </div>
              ))}
            </div>
          </div>

          {viewMode === "map" && (
            <>
              {/* Map background */}
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: "url(./map-placeholder.jpg)" }}
              >
                {/* Dark overlay for HUD readability */}
                <div className="absolute inset-0 bg-bg-primary/30" />
              </div>

              <div className="absolute inset-0">
                <CesiumMap
                  className="h-full w-full"
                  routePoints={layerVisibility.route ? cesiumWaypoints : []}
                  points={layerVisibility.waypoints ? cesiumPoints : cesiumPoints.filter((point) => point.type === "aircraft")}
                  focus={{ longitude: telemetry.longitude, latitude: telemetry.latitude, height: 3200 }}
                />
              </div>
              <div className="absolute inset-0 bg-bg-primary/15 pointer-events-none" />

              {/* Grid crosshair */}
              <div className="absolute inset-0 grid-crosshair pointer-events-none" />

              {/* Route path overlay */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {/* Flight path - completed (solid) */}
                <polyline
                  points={waypoints
                    .filter((w) => w.status === "completed" || w.status === "current")
                    .map((w) => `${((w.lng - 114.37) / 0.02) * 100},${100 - ((w.lat - 30.58) / 0.02) * 100}`)
                    .join(" ")}
                  fill="none"
                  stroke="#00C9A7"
                  strokeWidth="0.3"
                  opacity="0.8"
                />
                {/* Flight path - pending (dashed) */}
                <polyline
                  points={waypoints
                    .filter((w) => w.status !== "completed")
                    .map((w) => `${((w.lng - 114.37) / 0.02) * 100},${100 - ((w.lat - 30.58) / 0.02) * 100}`)
                    .join(" ")}
                  fill="none"
                  stroke="#00C9A7"
                  strokeWidth="0.3"
                  strokeDasharray="1 1"
                  opacity="0.5"
                />
                {/* Ant line animation */}
                <polyline
                  points={waypoints.map((w) => `${((w.lng - 114.37) / 0.02) * 100},${100 - ((w.lat - 30.58) / 0.02) * 100}`).join(" ")}
                  fill="none"
                  stroke="#00C9A7"
                  strokeWidth="0.15"
                  strokeDasharray="2 4"
                  opacity="0.4"
                  className="animate-dash-flow"
                />
              </svg>

              {/* Waypoint markers */}
              {waypoints.map((wp) => {
                const px = ((wp.lng - 114.37) / 0.02) * 100;
                const py = 100 - ((wp.lat - 30.58) / 0.02) * 100;
                return (
                  <div
                    key={wp.id}
                    className="absolute"
                    style={{
                      left: `${px}%`,
                      top: `${py}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                  >
                    {wp.status === "current" ? (
                      <div className="relative">
                        <div className="w-4 h-4 rounded-full bg-teal-primary/40 animate-pulse-waypoint" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-2 h-2 rounded-full bg-teal-primary" />
                        </div>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "w-2 h-2 rounded-full border-2",
                          wp.status === "completed"
                            ? "bg-teal-primary border-teal-primary"
                            : "bg-transparent border-teal-primary/60"
                        )}
                      />
                    )}
                    <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 text-[8px] text-text-primary whitespace-nowrap font-mono">
                      {wp.name}
                    </span>
                  </div>
                );
              })}

              {/* Drone position */}
              <div
                className="absolute"
                style={{
                  left: "48%",
                  top: "45%",
                  transform: `translate(-50%, -50%) rotate(${telemetry.heading}deg)`,
                }}
              >
                <Plane className="w-6 h-6 text-teal-primary drop-shadow-lg" />
              </div>

              {/* Map HUD overlays - corners */}
              {/* Top-left: Current waypoint info */}
              <div className="absolute top-3 left-12 bg-overlay-hud backdrop-blur-sm rounded-lg px-3 py-2 pointer-events-none">
                <div className="text-[11px] text-teal-primary font-medium">
                  WP-05 悬停拍照
                </div>
                <div className="text-[10px] text-text-secondary flex items-center gap-1">
                  <ChevronRight className="w-3 h-3" />
                  WP-06 直飞
                </div>
              </div>

              {/* Top-right: Map controls */}
              <div className="absolute top-3 right-3 flex flex-col gap-1">
                <button className="p-1.5 rounded bg-bg-panel border border-border-default hover:bg-bg-surface transition-colors">
                  <ZoomIn className="w-3.5 h-3.5 text-text-secondary" />
                </button>
                <button className="p-1.5 rounded bg-bg-panel border border-border-default hover:bg-bg-surface transition-colors">
                  <ZoomOut className="w-3.5 h-3.5 text-text-secondary" />
                </button>
                <button
                  onClick={() => setShowFullscreen(!showFullscreen)}
                  className="p-1.5 rounded bg-bg-panel border border-border-default hover:bg-bg-surface transition-colors"
                >
                  {showFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5 text-text-secondary" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 text-text-secondary" />
                  )}
                </button>
              </div>

              {/* Bottom-left: Scale */}
              <div className="absolute bottom-3 left-12 pointer-events-none">
                <div className="flex items-center gap-2">
                  <div className="w-16 h-[2px] bg-text-secondary" />
                  <span className="text-[10px] text-text-secondary">500m</span>
                </div>
              </div>
            </>
          )}

          {viewMode === "video" && (
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url(./fpv-feed-placeholder.jpg)" }}>
              {/* Video scanline overlay */}
              <div className="absolute inset-0 video-scanline pointer-events-none" />
              <div className="absolute inset-0 pointer-events-none" style={{ background: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,201,167,0.03) 2px, rgba(0,201,167,0.03) 4px)" }} />

              {/* Video HUD */}
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 relative">
                    <span className="animate-pulse absolute inline-flex h-full w-full rounded-full bg-red-danger" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-danger" />
                  </span>
                  <span className="font-hud text-xs text-red-danger">REC {formatTime(recordingTime)}</span>
                </div>
                <span className="font-mono text-[10px] text-text-secondary">ISO400 f/2.8 1/1000s</span>
                <span className="font-mono text-[10px] text-text-secondary">SD1 45.2GB/128GB</span>
              </div>

              {/* AI detections on video */}
              {aiEnabled && activeDetections.map((d, i) => (
                <AIOverlay key={i} {...d} />
              ))}
            </div>
          )}

          {viewMode === "mixed" && (
            <>
              <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url(./map-placeholder.jpg)" }}>
                <div className="absolute inset-0 bg-bg-primary/30" />
              </div>
              <div className="absolute inset-0">
                <CesiumMap
                  className="h-full w-full"
                  routePoints={layerVisibility.route ? cesiumWaypoints : []}
                  points={layerVisibility.waypoints ? cesiumPoints : cesiumPoints.filter((point) => point.type === "aircraft")}
                  focus={{ longitude: telemetry.longitude, latitude: telemetry.latitude, height: 3200 }}
                />
              </div>
              <div className="absolute inset-0 bg-bg-primary/15 pointer-events-none" />
              {/* PIP video */}
              <div className="absolute bottom-3 right-3 w-80 aspect-video rounded-lg overflow-hidden border border-border-default shadow-xl bg-bg-panel">
                <div className="w-full h-full bg-cover bg-center" style={{ backgroundImage: "url(./fpv-feed-placeholder.jpg)" }}>
                  <div className="absolute inset-0 pointer-events-none" style={{ background: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,201,167,0.03) 2px, rgba(0,201,167,0.03) 4px)" }} />
                  <div className="absolute top-1 left-1.5 flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-danger animate-pulse" />
                    <span className="text-[8px] text-red-danger font-hud">REC</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </main>

        {/* ===== RIGHT PANEL ===== */}
        <AnimatePresence>
          {rightPanelOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 360, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] }}
              className="shrink-0 overflow-hidden border-l border-border-default bg-bg-panel flex flex-col"
            >
              <div className="w-[360px] h-full overflow-y-auto p-3 space-y-3">
                {/* Video Stream Card */}
                <HUDCard
                  title="实时图传"
                  icon={<Video className="w-4 h-4" />}
                  rightAction={
                    <div className="flex items-center gap-1">
                      <div className="flex items-center gap-1 mr-1">
                        {(["1", "4", "9"] as const).map((n) => (
                          <button
                            key={n}
                            onClick={() => setVideoLayout(n)}
                            className={cn(
                              "px-1.5 py-0.5 rounded text-[9px] font-medium transition-colors",
                              videoLayout === n
                                ? "bg-teal-primary text-text-inverse"
                                : "bg-bg-surface text-text-muted hover:text-text-primary"
                            )}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-danger opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-danger" />
                      </span>
                    </div>
                  }
                >
                  <div className="relative rounded-md overflow-hidden bg-bg-primary aspect-video">
                    <img
                      src="./fpv-feed-placeholder.jpg"
                      alt="FPV Feed"
                      className="w-full h-full object-cover"
                    />
                    {/* Scanline overlay */}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,201,167,0.03) 2px, rgba(0,201,167,0.03) 4px)",
                      }}
                    />
                    {/* AI detection overlay on video */}
                    {aiEnabled && (
                      <div className="absolute inset-0">
                        {activeDetections.slice(0, 3).map((d, i) => (
                          <AIOverlay key={i} {...d} />
                        ))}
                      </div>
                    )}
                    {/* Telemetry bar overlay */}
                    <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-2 py-1 bg-bg-primary/60 backdrop-blur-sm">
                      <span className="font-hud text-[9px] text-text-primary">
                        ALT {telemetry.altitude}m
                      </span>
                      <span className="font-hud text-[9px] text-text-primary">
                        SPD {telemetry.speed.toFixed(1)}m/s
                      </span>
                      <span className="font-hud text-[9px] text-text-primary">
                        HDG {telemetry.heading}°
                      </span>
                    </div>
                  </div>

                  {/* Gimbal controls */}
                  <div className="mt-3 pt-2 border-t border-border-default space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-text-secondary">云台控制</span>
                      <span className="font-hud text-[11px] text-teal-primary">
                        P{gimbal.pitch}° Y{gimbal.yaw}° Z{gimbal.zoom}x
                      </span>
                    </div>
                    {[
                      { label: "俯仰", key: "pitch" as const, min: -90, max: 30 },
                      { label: "偏航", key: "yaw" as const, min: -180, max: 180 },
                      { label: "变焦", key: "zoom" as const, min: 1, max: 32 },
                    ].map(({ label, key, min, max }) => (
                      <div key={key} className="flex items-center gap-2">
                        <span className="text-[10px] text-text-muted w-8">{label}</span>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          value={gimbal[key]}
                          onChange={(e) =>
                            setGimbal((prev) => ({
                              ...prev,
                              [key]: Number(e.target.value),
                            }))
                          }
                          className="flex-1 h-1 accent-teal-primary bg-bg-surface rounded-lg appearance-none cursor-pointer"
                        />
                        <span className="font-hud text-[10px] text-text-primary w-8 text-right">
                          {gimbal[key]}
                          {key === "zoom" ? "x" : "°"}
                        </span>
                      </div>
                    ))}
                    {/* Preset buttons */}
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((n) => (
                        <button
                          key={n}
                          className="flex-1 py-1 rounded bg-bg-surface border border-border-default text-[10px] text-text-secondary hover:bg-bg-hover hover:text-text-primary transition-colors"
                        >
                          预设{n}
                        </button>
                      ))}
                    </div>
                  </div>
                </HUDCard>

                {/* AI Detection Card */}
                <HUDCard
                  title="AI实时检测"
                  icon={<Eye className="w-4 h-4" />}
                  rightAction={
                    <div className="flex items-center gap-2">
                      <select className="bg-bg-surface border border-border-default rounded text-[10px] text-text-secondary px-1 py-0.5">
                        <option>高精度识别模型</option>
                        <option>轻量识别模型</option>
                      </select>
                      <button
                        onClick={() => setAiEnabled(!aiEnabled)}
                        className={cn(
                          "p-0.5 rounded transition-colors",
                          aiEnabled ? "text-teal-primary" : "text-text-muted"
                        )}
                      >
                        {aiEnabled ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  }
                >
                  {/* Detection stats grid */}
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    {[
                      { label: "人员", value: 3, sub: "安全帽✓2 ✗1", color: "text-cyan-info" },
                      { label: "车辆", value: 2, sub: "工程车识别", color: "text-amber-alert" },
                      { label: "违规", value: 1, sub: "未戴安全帽", color: "text-red-danger" },
                      { label: "远端", value: 0, sub: "无异常", color: "text-green-hud" },
                    ].map(({ label, value, sub, color }) => (
                      <div
                        key={label}
                        className="rounded bg-bg-surface p-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-text-secondary">{label}</span>
                          <span className={cn("font-hud text-lg", color)}>
                            {value}
                          </span>
                        </div>
                        <span className={cn("text-[9px]", color, "opacity-80")}>{sub}</span>
                      </div>
                    ))}
                  </div>

                  {/* Detection target list */}
                  <div className="border border-border-default rounded overflow-hidden">
                    <div className="bg-bg-surface px-2 py-1 flex items-center gap-1 text-[9px] text-text-muted">
                      <span className="w-6">ID</span>
                      <span className="flex-1">类型</span>
                      <span className="w-12 text-right">置信度</span>
                      <span className="w-14 text-right">位置</span>
                      <span className="w-10 text-right">状态</span>
                    </div>
                    <div className="max-h-[180px] overflow-y-auto">
                      <DetectionListItem
                        id="#01"
                        type="人员"
                        confidence={97.3}
                        location="K15+200"
                        status="安全帽✗"
                        isViolation
                      />
                      <DetectionListItem
                        id="#02"
                        type="工程车"
                        confidence={94.1}
                        location="K15+350"
                        status="正常"
                        isViolation={false}
                      />
                      <DetectionListItem
                        id="#03"
                        type="人员"
                        confidence={91.8}
                        location="K16+100"
                        status="安全帽✓"
                        isViolation={false}
                      />
                      <DetectionListItem
                        id="#04"
                        type="人员"
                        confidence={89.2}
                        location="K15+800"
                        status="安全帽✓"
                        isViolation={false}
                      />
                      <DetectionListItem
                        id="#05"
                        type="工程车"
                        confidence={87.6}
                        location="K16+500"
                        status="正常"
                        isViolation={false}
                      />
                    </div>
                  </div>

                  {/* AI processing performance */}
                  <div className="mt-2 flex items-center justify-between">
                    <StatusBadge status="normal" text="<30ms" />
                    <span className="font-hud text-[10px] text-cyan-info">30 FPS</span>
                    <div className="flex items-center gap-1">
                      <Cpu className="w-3 h-3 text-text-muted" />
                      <span className="text-[9px] text-text-secondary">GPU</span>
                      <div className="w-12 h-1 rounded-full bg-bg-surface overflow-hidden">
                        <div
                          className="h-full rounded-full bg-teal-primary"
                          style={{ width: "67%" }}
                        />
                      </div>
                    </div>
                  </div>
                </HUDCard>

                {/* AI assistant card */}
                <HUDCard
                  title="AI助手分析"
                  icon={<Sparkles className="w-4 h-4" />}
                  rightAction={
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-text-secondary">AI助手</span>
                      <span className="h-1.5 w-1.5 rounded-full bg-teal-primary animate-pulse" />
                    </div>
                  }
                  glow
                  glowColor="teal"
                >
                  <div className="space-y-2">
                    <StatusBadge status="cyan" text="路面病害检测" className="text-[9px]" />
                    <div className="space-y-1">
                      {[
                        "发现纵向裂缝 2处",
                        "横向裂缝 1处",
                        "坑槽 1处（中度）",
                      ].map((item, i) => (
                        <p key={i} className="text-xs text-text-primary flex items-center gap-1.5">
                          <span className="h-1 w-1 rounded-full bg-teal-primary shrink-0" />
                          {item}
                        </p>
                      ))}
                    </div>

                    {/* Defect detail card */}
                    <div className="rounded bg-bg-surface p-2 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-text-secondary">位置</span>
                        <span className="text-[10px] text-text-primary">K15+320 左幅</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-text-secondary">类型</span>
                        <span className="text-[10px] text-text-primary">纵向裂缝</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-text-secondary">严重程度</span>
                        <StatusBadge status="warning" text="中度" className="text-[9px]" />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-text-secondary">尺寸</span>
                        <span className="font-hud text-[10px] text-text-primary">
                          2.3m x 3mm
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-text-secondary">发展趋势</span>
                        <span className="text-[10px] text-red-danger">较上月新增 ↑</span>
                      </div>
                      <div className="pt-1 border-t border-border-default">
                        <span className="text-[9px] text-text-muted">JTG H20-2024 §5.2.1</span>
                      </div>
                      <p className="text-[10px] text-teal-primary leading-relaxed">
                        建议30天内安排灌缝处理，防止雨水渗透扩大
                      </p>
                    </div>

                    {/* Mini trend chart placeholder */}
                    <div className="pt-1">
                      <span className="text-[10px] text-text-secondary block mb-1">
                        近30天病害趋势
                      </span>
                      <div className="h-12 flex items-end gap-1">
                        {[12, 8, 15, 10, 18, 14, 20, 16, 22, 19, 25, 21, 18, 24, 28, 22, 26, 30, 24, 27, 32, 28, 35, 30, 33, 38, 34, 40, 36, 42].map(
                          (v, i) => (
                            <div
                              key={i}
                              className="flex-1 rounded-sm bg-teal-primary/40 hover:bg-teal-primary transition-colors"
                              style={{ height: `${(v / 45) * 100}%` }}
                            />
                          )
                        )}
                      </div>
                      <div className="flex justify-between mt-1">
                        <span className="text-[8px] text-text-muted">30天前</span>
                        <span className="text-[8px] text-text-muted">今天</span>
                      </div>
                    </div>
                  </div>
                </HUDCard>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Right panel toggle */}
        <button
          onClick={() => setRightPanelOpen(!rightPanelOpen)}
          className="absolute right-0 top-3 z-40 p-1 bg-bg-panel border border-r-0 border-border-default rounded-l-md hover:bg-bg-surface transition-colors"
        >
          {rightPanelOpen ? (
            <PanelRightClose className="w-3.5 h-3.5 text-text-muted" />
          ) : (
            <PanelRightOpen className="w-3.5 h-3.5 text-text-muted" />
          )}
        </button>
      </div>

      {/* ===== BOTTOM CONTROL BAR ===== */}
      <div className="fixed bottom-0 left-0 right-0 h-[72px] z-50 bg-bg-secondary/95 backdrop-blur-sm border-t border-border-default flex items-center px-4 gap-4">
        {/* Left: View Controls */}
        <div className="flex items-center gap-1.5 shrink-0" style={{ width: 180 }}>
          <QuickActionButton
            icon={<Map className="w-4 h-4" />}
            label="地图"
            variant={viewMode === "map" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setViewMode("map")}
          />
          <QuickActionButton
            icon={<Video className="w-4 h-4" />}
            label="视频"
            variant={viewMode === "video" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setViewMode("video")}
          />
          <QuickActionButton
            icon={<Layers className="w-4 h-4" />}
            label="混合"
            variant={viewMode === "mixed" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setViewMode("mixed")}
          />
        </div>

        {/* Center: Control entry */}
        <div className="flex-1 flex items-center justify-center gap-3">
          <div className="hidden lg:flex flex-col text-[10px] text-text-muted leading-tight">
            <span>默认观看视频和状态</span>
            <span>需要控制时打开 DRC 控制键盘</span>
          </div>

          <div className="w-px h-10 bg-border-default mx-1" />

          {/* Flight buttons */}
          <div className="flex items-center gap-2">
            <QuickActionButton
              icon={djiControl.flightAuthority ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              label={djiControl.flightAuthority ? "DRC已取权" : "DRC取权"}
              variant={djiControl.flightAuthority ? "secondary" : "primary"}
              size="md"
              active={djiControl.flightAuthority}
            />
            <QuickActionButton
              icon={<Crosshair className="w-4 h-4" />}
              label="控制键盘"
              variant="primary"
              size="md"
              onClick={() => setShowControlPad(true)}
              shortcut="K"
            />
          </div>

          <div className="w-px h-10 bg-border-default mx-1" />

          {/* Mission dropdown */}
          <div className="relative">
            <button className="h-10 px-3 rounded-lg bg-bg-surface border border-border-default text-xs font-medium text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors">
              任务
            </button>
          </div>
        </div>

        {/* Right: Telemetry dashboard + emergency */}
        <div className="flex items-center gap-4 shrink-0" style={{ width: 500 }}>
          {/* Compact telemetry bar */}
          <div className="flex-1 flex items-center gap-3 px-3 py-2 rounded-lg bg-bg-panel border border-border-default">
            <div className="flex items-center gap-1">
              <Battery
                className={cn(
                  "w-3.5 h-3.5",
                  telemetry.battery > 30
                    ? "text-green-hud"
                    : telemetry.battery > 15
                    ? "text-amber-alert"
                    : "text-red-danger"
                )}
              />
              <span
                className={cn(
                  "font-hud text-[11px]",
                  telemetry.battery > 30
                    ? "text-green-hud"
                    : telemetry.battery > 15
                    ? "text-amber-alert"
                    : "text-red-danger"
                )}
              >
                {telemetry.battery}%
              </span>
            </div>
            <div className="w-px h-4 bg-border-default" />
            <span className="font-hud text-[11px] text-text-primary">
              SPD {telemetry.speed.toFixed(1)}
            </span>
            <div className="w-px h-4 bg-border-default" />
            <span className="font-hud text-[11px] text-text-primary">
              ALT {telemetry.altitude}m
            </span>
            <div className="w-px h-4 bg-border-default" />
            <span className="font-hud text-[11px] text-text-primary">
              HDG {telemetry.heading}°
            </span>
            <div className="w-px h-4 bg-border-default" />
            <SignalBars level={4} max={5} className="h-3" />
            <div className="w-px h-4 bg-border-default" />
            <span className="font-hud text-[11px] text-teal-primary">
              {formatTime(telemetry.remainingTime)}
            </span>
          </div>

          {/* Emergency button */}
          <div className="relative">
            <QuickActionButton
              icon={<AlertTriangle className="w-4 h-4" />}
              label="急停"
              variant="danger"
              size="md"
              onClick={() => setShowEmergency(!showEmergency)}
            />
            {/* Emergency slider popup */}
            <AnimatePresence>
              {showEmergency && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className="absolute bottom-full right-0 mb-2 w-72 p-3 rounded-lg bg-bg-panel border border-red-danger/30 shadow-xl shadow-red-danger/10"
                >
                  <EmergencySlider onConfirm={handleEmergencyConfirm} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showControlPad && (
          <motion.div
            className="fixed inset-0 z-[80] bg-bg-primary/92 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="absolute inset-5 flex flex-col overflow-hidden rounded-xl border border-border-default bg-bg-panel shadow-2xl">
              <div className="flex min-h-16 items-center justify-between border-b border-border-default px-5">
                <div className="flex items-center gap-3">
                  <Crosshair className="h-5 w-5 text-teal-primary" />
                  <div>
                    <div className="text-sm font-semibold text-text-primary">DRC 虚拟座舱</div>
                    <div className="text-[11px] text-text-secondary">
                      参考司空 2 / DJI Cloud API Demo：先取权，再控制，所有指令记录回执
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[10px]">
                  {[
                    ["DRC", backendReady ? "已连接" : "未连接", backendReady],
                    ["飞控权", djiControl.flightAuthority ? "已获取" : "未获取", djiControl.flightAuthority],
                    ["负载权", djiControl.payloadAuthority ? "已获取" : "未获取", djiControl.payloadAuthority],
                    ["直播", liveSession ? djiControl.live : "待打开", Boolean(liveSession)],
                  ].map(([label, value, ok]) => (
                    <span
                      key={String(label)}
                      className={`rounded border px-2 py-1 ${
                        ok
                          ? "border-teal-primary/30 bg-teal-primary/10 text-teal-primary"
                          : "border-amber-alert/30 bg-amber-alert/10 text-amber-alert"
                      }`}
                    >
                      {label}: {value}
                    </span>
                  ))}
                  <button
                    onClick={() => setShowControlPad(false)}
                    className="rounded-md border border-border-default bg-bg-surface p-2 text-text-secondary hover:text-text-primary"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-[minmax(520px,1fr)_400px] gap-4 p-4">
                <section className="grid min-h-0 grid-rows-[minmax(0,1fr)_130px] gap-3">
                  <div className="relative min-h-0 overflow-hidden rounded-lg border border-border-default bg-bg-primary">
                    <img
                      src="./fpv-feed-placeholder.jpg"
                      alt="DJI live stream"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-bg-primary/25 via-transparent to-bg-primary/40" />
                    <div className="absolute left-4 top-4 rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                      <div className="text-xs font-medium text-text-primary">{djiControl.aircraft} / {djiControl.dock}</div>
                      <div className="mt-1 flex flex-wrap gap-3 font-mono text-[10px] text-text-secondary">
                        <span>ALT {telemetry.altitude}m</span>
                        <span>SPD {telemetry.speed.toFixed(1)}m/s</span>
                        <span>HDG {telemetry.heading}°</span>
                        <span>BAT {telemetry.battery}%</span>
                        <span>GPS {telemetry.gps}</span>
                      </div>
                    </div>
                    <div className="absolute right-4 top-4 rounded-md border border-teal-primary/30 bg-teal-primary/10 px-3 py-2 text-[10px] text-teal-primary backdrop-blur">
                      虚拟座舱 · {activeControlKey ? `${activeControlKey} 控制中` : lastCommandStatus}
                    </div>
                    <div className="absolute bottom-4 left-4 right-4 grid grid-cols-4 gap-2">
                      {[
                        ["DRC通道", backendReady ? "已连接" : "待接入"],
                        ["直播流", djiControl.live],
                        ["飞控权", djiControl.flightAuthority ? "已获取" : "未获取"],
                        ["审计", "记录中"],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-md border border-border-default bg-bg-primary/82 px-3 py-2 backdrop-blur">
                          <div className="text-[10px] text-text-muted">{label}</div>
                          <div className="mt-0.5 truncate text-xs font-medium text-text-primary">{value}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    {[
                      ["电量", `${telemetry.battery}%`, "text-green-hud"],
                      ["高度", `${telemetry.altitude}m`, "text-text-primary"],
                      ["速度", `${telemetry.speed.toFixed(1)}m/s`, "text-text-primary"],
                      ["剩余", formatTime(telemetry.remainingTime), "text-teal-primary"],
                      ["图传", `${telemetry.rcSignal}/5`, "text-cyan-info"],
                    ].map(([label, value, color]) => (
                      <div key={label} className="rounded-lg border border-border-default bg-bg-secondary p-3">
                        <div className="text-[10px] text-text-muted">{label}</div>
                        <div className={`mt-1 font-hud text-lg ${color}`}>{value}</div>
                      </div>
                    ))}
                  </div>
                </section>

                <aside className="grid min-h-0 grid-rows-[auto_auto_auto_minmax(0,1fr)] gap-3 overflow-hidden">
                  <div className="rounded-lg border border-border-default bg-bg-secondary p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="text-xs font-semibold text-text-primary">控制权</div>
                      <span className="rounded border border-teal-primary/30 bg-teal-primary/10 px-2 py-1 text-[10px] text-teal-primary">
                        司空式取权流程
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button className="h-9 rounded-md border border-teal-primary/30 bg-teal-primary/10 text-xs font-medium text-teal-primary">
                        获取飞控权
                      </button>
                      <button className="h-9 rounded-md border border-teal-primary/30 bg-teal-primary/10 text-xs font-medium text-teal-primary">
                        获取负载权
                      </button>
                      <button className="h-9 rounded-md border border-border-default bg-bg-panel text-xs text-text-secondary hover:bg-bg-hover">
                        释放飞控权
                      </button>
                      <button className="h-9 rounded-md border border-border-default bg-bg-panel text-xs text-text-secondary hover:bg-bg-hover">
                        释放负载权
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border-default bg-bg-secondary p-3">
                    <div className="mb-3">
                      <div className="text-xs font-semibold text-text-primary">DRC 方向控制</div>
                      <div className="mt-1 text-[10px] text-text-muted">长按键盘时高亮，接入后由 Java 后端转发 DJI DRC 指令</div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div />
                      <ControlKeyButton code="W" label="前进" sub="pitch +" active={activeControlKey === "W"} />
                      <div />
                      <ControlKeyButton code="A" label="左移" sub="roll -" active={activeControlKey === "A"} />
                      <ControlKeyButton code="S" label="后退" sub="pitch -" active={activeControlKey === "S"} />
                      <ControlKeyButton code="D" label="右移" sub="roll +" active={activeControlKey === "D"} />
                      <ControlKeyButton code="Q" label="左转" sub="yaw -" active={activeControlKey === "Q"} />
                      <ControlKeyButton code="R" label="上升" sub="throttle +" active={activeControlKey === "R"} />
                      <ControlKeyButton code="E" label="右转" sub="yaw +" active={activeControlKey === "E"} />
                      <div />
                      <ControlKeyButton code="F" label="下降" sub="throttle -" active={activeControlKey === "F"} />
                      <div />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-border-default bg-bg-secondary p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-text-primary">负载控制</span>
                        <span className="font-hud text-[10px] text-teal-primary">
                          P{gimbal.pitch}° Y{gimbal.yaw}° Z{gimbal.zoom}x
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button onClick={() => sendDeviceCommand("GIMBAL_UP", "payload")} className="h-8 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">云台上</button>
                        <button onClick={() => sendDeviceCommand("GIMBAL_DOWN", "payload")} className="h-8 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">云台下</button>
                        <button onClick={() => sendDeviceCommand("GIMBAL_LEFT", "payload")} className="h-8 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">左偏航</button>
                        <button onClick={() => sendDeviceCommand("GIMBAL_RIGHT", "payload")} className="h-8 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">右偏航</button>
                        <button onClick={() => sendDeviceCommand("ZOOM_IN", "payload")} className="h-8 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">变焦 +</button>
                        <button onClick={() => sendDeviceCommand("ZOOM_OUT", "payload")} className="h-8 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">变焦 -</button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-border-default bg-bg-secondary p-3">
                      <div className="mb-2 text-xs font-semibold text-text-primary">飞行指令</div>
                      <div className="grid grid-cols-2 gap-2">
                        <button onClick={() => { setIsFlying(true); sendDeviceCommand("TAKEOFF", "control-pad"); }} className="h-9 rounded bg-teal-primary text-[10px] font-medium text-text-inverse">起飞</button>
                        <button onClick={() => { const nextPaused = !isPaused; setIsPaused(nextPaused); sendDeviceCommand(nextPaused ? "PAUSE_MISSION" : "RESUME_MISSION", "control-pad"); }} className="h-9 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">{isPaused ? "继续" : "暂停"}</button>
                        <button onClick={() => sendDeviceCommand("RETURN_HOME", "control-pad")} className="h-9 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">返航</button>
                        <button onClick={() => sendDeviceCommand("LAND", "control-pad")} className="h-9 rounded border border-border-default bg-bg-panel text-[10px] text-text-primary hover:bg-bg-hover">降落</button>
                        <button onClick={() => { setShowEmergency(true); sendDeviceCommand("EMERGENCY_LAND", "control-pad"); }} className="col-span-2 h-10 rounded bg-red-danger text-[10px] font-semibold text-white">急停 / 强制降落</button>
                      </div>
                    </div>
                  </div>

                  <div className="min-h-0 overflow-hidden rounded-lg border border-border-default bg-bg-secondary">
                    <div className="flex items-center justify-between border-b border-border-default px-3 py-2">
                      <span className="text-xs font-semibold text-text-primary">指令回执与审计日志</span>
                      <span className="font-mono text-[10px] text-text-muted">device={selectedDeviceId}</span>
                    </div>
                    <div className="max-h-full space-y-1 overflow-y-auto p-2">
                      {[
                        ["INFO", "DRC_AUTH", djiControl.flightAuthority ? "飞控权已获取" : "等待飞控权"],
                        ["INFO", "LIVE", liveSession ? `直播会话 ${liveSession.sessionId}` : "直播待打开"],
                        ["CMD", "LAST", lastCommandStatus],
                        ["AUDIT", "OPERATOR", "demo-operator / 当前会话记录中"],
                      ].map(([level, type, message]) => (
                        <div key={`${level}-${type}`} className="grid grid-cols-[52px_80px_1fr] rounded bg-bg-panel px-2 py-1.5 text-[10px]">
                          <span className={level === "CMD" ? "text-amber-alert" : "text-cyan-info"}>{level}</span>
                          <span className="font-mono text-text-muted">{type}</span>
                          <span className="truncate text-text-secondary">{message}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
