import { useState, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";

interface EmergencySliderProps {
  onConfirm: () => void;
  className?: string;
}

export default function EmergencySlider({
  onConfirm,
  className,
}: EmergencySliderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const startX = useRef(0);

  const THRESHOLD = 0.8;

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (confirmed) return;
      setIsDragging(true);
      startX.current = e.clientX;
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [confirmed]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging || !containerRef.current || confirmed) return;
      const rect = containerRef.current.getBoundingClientRect();
      const delta = e.clientX - startX.current;
      const maxDelta = rect.width - 48; // handle width
      const p = Math.max(0, Math.min(delta / maxDelta, 1));
      setProgress(p);

      if (p >= THRESHOLD) {
        setConfirmed(true);
        setProgress(1);
        onConfirm();
      }
    },
    [isDragging, confirmed, onConfirm]
  );

  const handlePointerUp = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);
    if (!confirmed) {
      setProgress(0);
    }
  }, [isDragging, confirmed]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative h-12 w-full rounded-lg border-2 border-red-danger/50 bg-red-danger/10 overflow-hidden select-none",
        confirmed && "border-red-danger bg-red-danger/30 animate-pulse-green",
        className
      )}
    >
      {/* Background text */}
      <div className="absolute inset-0 flex items-center justify-center">
        <span
          className={cn(
            "text-xs font-medium tracking-wide transition-opacity",
            confirmed
              ? "text-red-danger"
              : "text-red-danger/60"
          )}
        >
          {confirmed ? "急停已触发" : "滑动以确认急停"}
        </span>
      </div>

      {/* Slide handle */}
      {!confirmed && (
        <div
          className="absolute top-1 bottom-1 w-10 rounded-md bg-red-danger shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing"
          style={{
            left: `calc(${progress * 100}% * 0.85)`,
            transition: isDragging ? "none" : "left 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </div>
      )}
    </div>
  );
}

