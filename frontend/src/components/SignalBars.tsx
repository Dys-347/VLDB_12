import { cn } from "@/lib/utils";

interface SignalBarsProps {
  level: number; // 0-5
  max?: number;
  className?: string;
  barClassName?: string;
  color?: string;
}

export default function SignalBars({
  level,
  max = 5,
  className,
  barClassName,
  color = "#00C9A7",
}: SignalBarsProps) {
  const bars = Array.from({ length: max }, (_, i) => i + 1);
  const heights = bars.map((i) => 4 + i * 3); // increasing heights

  return (
    <div className={cn("flex items-end gap-[2px]", className)}>
      {bars.map((i) => {
        const isActive = i <= level;
        return (
          <div
            key={i}
            className={cn(
              "w-[3px] rounded-sm transition-all duration-200",
              barClassName
            )}
            style={{
              height: heights[i - 1],
              backgroundColor: isActive ? color : "#1A2230",
              boxShadow: isActive ? `0 0 4px ${color}60` : "none",
              transitionDelay: `${i * 30}ms`,
            }}
          />
        );
      })}
    </div>
  );
}


