import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type DetectionCategory = "person" | "vehicle" | "violation" | "defect";

interface AIOverlayProps {
  category: DetectionCategory;
  label: string;
  confidence: number;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  width: number; // percentage 0-100
  height: number; // percentage 0-100
  className?: string;
}

const categoryColors: Record<DetectionCategory, string> = {
  person: "#00D4FF",
  vehicle: "#FFB800",
  violation: "#FF3B30",
  defect: "#A855F7",
};

const categoryLabels: Record<DetectionCategory, string> = {
  person: "人员",
  vehicle: "车辆",
  violation: "违规",
  defect: "病害",
};

export default function AIOverlay({
  category,
  label,
  confidence,
  x,
  y,
  width,
  height,
  className,
}: AIOverlayProps) {
  const [show, setShow] = useState(false);
  const color = categoryColors[category];

  useEffect(() => {
    requestAnimationFrame(() => setShow(true));
  }, []);

  return (
    <motion.div
      className={cn("absolute pointer-events-none", className)}
      style={{
        left: `${x}%`,
        top: `${y}%`,
        width: `${width}%`,
        height: `${height}%`,
      }}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: show ? 1 : 0, scale: show ? 1 : 0.95 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] }}
    >
      {/* Bounding box */}
      <div
        className="absolute inset-0 rounded-sm"
        style={{
          border: `2px solid ${color}`,
          boxShadow: `0 0 8px ${color}40, inset 0 0 8px ${color}20`,
        }}
      />
      {/* Corner brackets for tech look */}
      <div
        className="absolute -top-1 -left-1 w-2 h-2 border-t-2 border-l-2"
        style={{ borderColor: color }}
      />
      <div
        className="absolute -top-1 -right-1 w-2 h-2 border-t-2 border-r-2"
        style={{ borderColor: color }}
      />
      <div
        className="absolute -bottom-1 -left-1 w-2 h-2 border-b-2 border-l-2"
        style={{ borderColor: color }}
      />
      <div
        className="absolute -bottom-1 -right-1 w-2 h-2 border-b-2 border-r-2"
        style={{ borderColor: color }}
      />
      {/* Label tag */}
      <div
        className="absolute -top-6 left-0 px-1.5 py-0.5 rounded text-[9px] font-medium whitespace-nowrap"
        style={{
          backgroundColor: `${color}E6`,
          color: "#080A0E",
        }}
      >
        {categoryLabels[category]} {label} {confidence.toFixed(1)}%
      </div>
    </motion.div>
  );
}

// Detection data for demo
export const demoDetections: Omit<AIOverlayProps, "className">[] = [
  {
    category: "person",
    label: "#01",
    confidence: 97.3,
    x: 15,
    y: 35,
    width: 8,
    height: 20,
  },
  {
    category: "person",
    label: "#02",
    confidence: 95.1,
    x: 55,
    y: 40,
    width: 7,
    height: 18,
  },
  {
    category: "vehicle",
    label: "#03",
    confidence: 94.1,
    x: 72,
    y: 55,
    width: 18,
    height: 15,
  },
  {
    category: "violation",
    label: "安全帽",
    confidence: 91.2,
    x: 32,
    y: 30,
    width: 9,
    height: 22,
  },
  {
    category: "defect",
    label: "裂缝",
    confidence: 87.6,
    x: 45,
    y: 78,
    width: 15,
    height: 4,
  },
];


