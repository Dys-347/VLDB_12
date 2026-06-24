import { cn } from "@/lib/utils";

export type StatusType = "normal" | "warning" | "danger" | "info" | "cyan";

interface StatusBadgeProps {
  status: StatusType;
  text: string;
  className?: string;
  showDot?: boolean;
  animate?: boolean;
}

const statusStyles: Record<StatusType, string> = {
  normal: "border border-green-hud text-green-hud bg-transparent",
  warning: "border border-amber-alert text-amber-alert bg-amber-alert/10",
  danger: "border border-red-danger text-red-danger bg-red-danger/10 animate-pulse-green",
  info: "border border-cyan-info text-cyan-info bg-cyan-info/10",
  cyan: "border border-teal-primary text-teal-primary bg-teal-primary/10",
};

const dotColors: Record<StatusType, string> = {
  normal: "bg-green-hud",
  warning: "bg-amber-alert",
  danger: "bg-red-danger",
  info: "bg-cyan-info",
  cyan: "bg-teal-primary",
};

export default function StatusBadge({
  status,
  text,
  className,
  showDot = true,
  animate = false,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider",
        statusStyles[status],
        animate && status === "danger" && "animate-pulse-green",
        className
      )}
    >
      {showDot && (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            dotColors[status],
            status === "danger" && "animate-pulse-green"
          )}
        />
      )}
      {text}
    </span>
  );
}


