import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface TelemetryItemProps {
  icon?: React.ReactNode;
  label: string;
  value: string | number;
  unit?: string;
  className?: string;
  valueClassName?: string;
  compact?: boolean;
  flashOnChange?: boolean;
}

export default function TelemetryItem({
  icon,
  label,
  value,
  unit,
  className,
  valueClassName,
  compact = false,
  flashOnChange = true,
}: TelemetryItemProps) {
  const [flash, setFlash] = useState(false);
  const prevValue = useRef(value);

  useEffect(() => {
    if (flashOnChange && prevValue.current !== value) {
      setFlash(true);
      const timer = setTimeout(() => setFlash(false), 300);
      prevValue.current = value;
      return () => clearTimeout(timer);
    }
    prevValue.current = value;
  }, [value, flashOnChange]);

  return (
    <div
      className={cn(
        "flex items-center justify-between",
        compact ? "gap-1 py-0.5" : "gap-2 py-1",
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        {icon && (
          <span className={cn("text-text-muted", compact ? "w-3 h-3" : "w-4 h-4")}>
            {icon}
          </span>
        )}
        <span
          className={cn(
            "text-text-secondary tracking-wide",
            compact ? "text-[10px]" : "text-[11px]"
          )}
        >
          {label}
        </span>
      </div>
      <div className="flex items-baseline gap-0.5">
        <span
          className={cn(
            "font-hud leading-none tracking-tight transition-colors duration-300",
            compact ? "text-sm" : "text-2xl",
            flash ? "text-teal-primary" : "text-text-primary",
            valueClassName
          )}
        >
          {value}
        </span>
        {unit && (
          <span className="text-[10px] text-text-muted ml-0.5">{unit}</span>
        )}
      </div>
    </div>
  );
}


