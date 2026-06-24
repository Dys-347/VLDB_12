import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface HUDCardProps {
  title: ReactNode;
  icon?: ReactNode;
  rightAction?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  glow?: boolean;
  glowColor?: "teal" | "red" | "amber" | "cyan";
}

export default function HUDCard({
  title,
  icon,
  rightAction,
  children,
  className,
  contentClassName,
  glow = false,
  glowColor = "teal",
}: HUDCardProps) {
  const glowMap = {
    teal: "shadow-teal-glow border-teal-primary/20",
    red: "shadow-red-glow border-red-danger/20",
    amber: "shadow-amber-glow border-amber-alert/20",
    cyan: "border-cyan-info/20",
  };

  return (
    <div
      className={cn(
        "rounded-lg border border-border-default bg-bg-panel",
        "transition-colors duration-150 hover:border-border-hover",
        glow && glowMap[glowColor],
        className
      )}
    >
      {/* Title bar */}
      <div className="flex h-9 items-center justify-between border-b border-border-default px-4">
        <div className="flex items-center gap-2">
          {icon && <span className="text-text-muted">{icon}</span>}
          <span className="text-sm font-semibold text-text-primary tracking-wide">
            {title}
          </span>
        </div>
        {rightAction && <div>{rightAction}</div>}
      </div>
      {/* Content area */}
      <div className={cn("p-3", contentClassName)}>{children}</div>
    </div>
  );
}


