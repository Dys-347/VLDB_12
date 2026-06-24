import { useState, useRef, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";

interface VirtualJoystickProps {
  size?: number;
  onMove?: (x: number, y: number) => void;
  onEnd?: () => void;
  labelX?: string;
  labelY?: string;
  className?: string;
}

export default function VirtualJoystick({
  size = 120,
  onMove,
  onEnd,
  labelX = "",
  labelY = "",
  className,
}: VirtualJoystickProps) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const center = useRef({ x: 0, y: 0 });
  const maxRadius = size * 0.35;

  const updatePosition = useCallback(
    (clientX: number, clientY: number) => {
      const dx = clientX - center.current.x;
      const dy = clientY - center.current.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const clamped = Math.min(distance, maxRadius);
      const angle = Math.atan2(dy, dx);
      const x = Math.cos(angle) * clamped;
      const y = Math.sin(angle) * clamped;
      setPos({ x, y });
      onMove?.(x / maxRadius, -y / maxRadius);
    },
    [maxRadius, onMove]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      center.current = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      setDragging(true);
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      updatePosition(e.clientX, e.clientY);
    },
    [updatePosition]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragging) return;
      updatePosition(e.clientX, e.clientY);
    },
    [dragging, updatePosition]
  );

  const handlePointerUp = useCallback(() => {
    setDragging(false);
    setPos({ x: 0, y: 0 });
    onEnd?.();
  }, [onEnd]);

  // Auto-return animation
  useEffect(() => {
    if (!dragging) {
      const timer = setTimeout(() => {
        setPos({ x: 0, y: 0 });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [dragging]);

  const capSize = size * 0.3;

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative rounded-full touch-none select-none",
        "bg-gradient-radial from-bg-surface to-bg-primary",
        "border border-border-default",
        className
      )}
      style={{
        width: size,
        height: size,
        background:
          "radial-gradient(circle, #1A2230 0%, #111820 50%, #0D1117 100%)",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Direction labels */}
      {labelY && (
        <>
          <span
            className="absolute text-[8px] text-text-muted font-medium"
            style={{ top: 4, left: "50%", transform: "translateX(-50%)" }}
          >
            {labelY}+
          </span>
          <span
            className="absolute text-[8px] text-text-muted font-medium"
            style={{ bottom: 4, left: "50%", transform: "translateX(-50%)" }}
          >
            {labelY}-
          </span>
        </>
      )}
      {labelX && (
        <>
          <span
            className="absolute text-[8px] text-text-muted font-medium"
            style={{ right: 4, top: "50%", transform: "translateY(-50%)" }}
          >
            {labelX}+
          </span>
          <span
            className="absolute text-[8px] text-text-muted font-medium"
            style={{ left: 4, top: "50%", transform: "translateY(-50%)" }}
          >
            {labelX}-
          </span>
        </>
      )}

      {/* Crosshair lines */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-full h-[1px] bg-border-default/50" />
      </div>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="h-full w-[1px] bg-border-default/50" />
      </div>

      {/* Center dot */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-teal-primary/50" />

      {/* Joystick cap */}
      <div
        className={cn(
          "absolute rounded-full shadow-lg pointer-events-none",
          "bg-gradient-to-b from-bg-surface to-bg-hover",
          "border border-teal-primary/30",
          dragging && "border-teal-primary/80"
        )}
        style={{
          width: capSize,
          height: capSize,
          left: "50%",
          top: "50%",
          transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
          transition: dragging ? "none" : "transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1)",
          boxShadow: dragging
            ? "0 0 12px rgba(0, 201, 167, 0.3)"
            : "0 2px 8px rgba(0,0,0,0.3)",
        }}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-1.5 h-1.5 rounded-full bg-teal-primary" />
        </div>
      </div>
    </div>
  );
}


