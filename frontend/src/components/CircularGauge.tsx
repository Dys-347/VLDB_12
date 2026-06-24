import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface CircularGaugeProps {
  value: number; // 0-100
  max?: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  unit?: string;
  className?: string;
  colorFn?: (v: number) => string;
}

function defaultColorFn(v: number): string {
  if (v <= 15) return "#FF3B30";
  if (v <= 30) return "#FFB800";
  return "#00C9A7";
}

export default function CircularGauge({
  value,
  max = 100,
  size = 60,
  strokeWidth = 6,
  label,
  unit = "%",
  className,
  colorFn = defaultColorFn,
}: CircularGaugeProps) {
  const [animatedValue, setAnimatedValue] = useState(0);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const percentage = Math.min((value / max) * 100, 100);
  const strokeDashoffset = circumference - (animatedValue / 100) * circumference;
  const color = colorFn(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAnimatedValue(percentage);
    }, 50);
    return () => clearTimeout(timer);
  }, [percentage]);

  return (
    <div className={cn("flex flex-col items-center", className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          className="-rotate-90"
          style={{ transform: "rotate(-90deg)" }}
        >
          {/* Background circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#1A2230"
            strokeWidth={strokeWidth}
          />
          {/* Fill circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{
              transition: "stroke-dashoffset 600ms ease-out, stroke 300ms ease",
              filter: `drop-shadow(0 0 3px ${color}40)`,
            }}
          />
        </svg>
        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="font-hud text-base leading-none tracking-tight"
            style={{ color }}
          >
            {Math.round(value)}
          </span>
          {unit && (
            <span className="text-[8px] text-text-muted mt-0.5">{unit}</span>
          )}
        </div>
      </div>
      {label && (
        <span className="text-[10px] text-text-secondary mt-1 tracking-wide">{label}</span>
      )}
    </div>
  );
}


