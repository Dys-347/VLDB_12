import HUDCard from "./HUDCard";
import StatusBadge from "./StatusBadge";
import { Lock, BatteryCharging, Thermometer, Wind, Sun } from "lucide-react";

interface DockStatus {
  doorStatus: "open" | "closed";
  charging: number; // 0-100
  temperature: number;
  windSpeed: number;
  weather: string;
  humidity: number;
  ready: boolean;
}

interface DockStatusPanelProps {
  status: DockStatus;
  compact?: boolean;
  className?: string;
}

export default function DockStatusPanel({
  status,
  compact = false,
  className,
}: DockStatusPanelProps) {
  if (compact) {
    return (
      <div className={`rounded-lg border border-border-default bg-bg-panel p-3 ${className}`}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold text-text-primary">Dock 3 机场</span>
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-hud opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-green-hud" />
          </span>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <Lock className="w-3 h-3" />
              舱门
            </span>
            <span className={status.doorStatus === "closed" ? "text-green-hud" : "text-amber-alert"}>
              {status.doorStatus === "closed" ? "关闭" : "开启"}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <BatteryCharging className="w-3 h-3" />
              充电
            </span>
            <span className="text-teal-primary">{status.charging}%</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <Thermometer className="w-3 h-3" />
              温度
            </span>
            <span className="text-text-primary">{status.temperature}°C</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <Wind className="w-3 h-3" />
              风速
            </span>
            <span className="text-text-primary">{status.windSpeed} m/s</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <Sun className="w-3 h-3" />
              天气
            </span>
            <span className="text-text-primary">{status.weather} {status.humidity}%</span>
          </div>
        </div>
        <div className="mt-2 pt-2 border-t border-border-default">
          <StatusBadge
            status={status.ready ? "normal" : "warning"}
            text={status.ready ? "就绪" : "未就绪"}
            className="w-full justify-center"
          />
        </div>
      </div>
    );
  }

  return (
    <HUDCard title="Dock 3 机场状态" icon={<Sun className="w-4 h-4" />} className={className}>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm text-text-secondary">舱门状态</span>
          <div className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-text-muted" />
            <span
              className={
                status.doorStatus === "closed"
                  ? "text-green-hud text-sm"
                  : "text-amber-alert text-sm"
              }
            >
              {status.doorStatus === "closed" ? "关闭" : "开启"}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-text-secondary">充电进度</span>
          <div className="flex items-center gap-2">
            <BatteryCharging className="w-3.5 h-3.5 text-teal-primary" />
            <span className="text-sm font-hud text-teal-primary">
              {status.charging}%
            </span>
          </div>
        </div>
        <div className="h-1.5 w-full rounded-full bg-bg-surface">
          <div
            className="h-full rounded-full bg-teal-primary transition-all duration-500"
            style={{ width: `${status.charging}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <Thermometer className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-xs text-text-primary">{status.temperature}°C</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Wind className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-xs text-text-primary">{status.windSpeed} m/s</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-xs text-text-primary">{status.weather}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-text-muted">湿度</span>
            <span className="text-xs text-text-primary">{status.humidity}%</span>
          </div>
        </div>
        <div className="pt-2">
          <StatusBadge
            status={status.ready ? "normal" : "warning"}
            text={status.ready ? "全部就绪" : "未就绪"}
            className="w-full justify-center"
          />
        </div>
      </div>
    </HUDCard>
  );
}


