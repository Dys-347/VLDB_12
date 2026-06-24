import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import type { FC, ReactNode } from "react";
import { useSearchParams } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "@/components/Layout";
import HUDCard from "@/components/HUDCard";
import StatusBadge from "@/components/StatusBadge";
import CesiumMap, { type CesiumMapPoint } from "@/components/CesiumMap";
import {
  Search,
  Plus,
  Upload,
  Download,
  Play,
  Pause,
  Square,
  Save,
  Send,
  FileText,
  X,
  MapPin,
  Camera,
  Video,
  ChevronDown,
  Trash2,
  Edit3,
  Copy,
  Navigation,
  Route,
  Clock,
  Zap,
  CheckCircle2,
  AlertTriangle,
  CornerDownLeft,
  Settings2,
  GripVertical,
  Eye,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { listBusinessProjects, type BusinessProject } from "@/api/business";

// ─── Types ───────────────────────────────────────────────

interface Waypoint {
  id: number;
  index: number;
  lat: number;
  lng: number;
  altitude: number;
  speed: number;
  action: WaypointAction;
  hoverTime?: number;
  gimbalPitch: number;
  gimbalYaw: number;
  zoom: number;
  type: "home" | "waypoint" | "land";
  markerX: number;
  markerY: number;
}

type WaypointAction =
  | "GO"
  | "HOVER"
  | "HOVER_PHOTO"
  | "HOVER_RECORD"
  | "PANORAMA_PHOTO"
  | "START_RECORD"
  | "STOP_RECORD"
  | "CHANGE_SPEED"
  | "CHANGE_ALT"
  | "POI_ORBIT";

interface RouteItem {
  id: string;
  name: string;
  waypointCount: number;
  distance: number;
  duration: number;
  type: "routine" | "emergency" | "special";
  status: "flyable" | "editing" | "completed" | "inactive";
  section: string;
  progress: number;
  lastFlown?: string;
  updatedAt: string;
  waypoints: Waypoint[];
}

// ─── Constants ───────────────────────────────────────────

const MAP_WIDTH = 1200;
const MAP_HEIGHT = 800;

const WAYPOINT_ACTIONS: { value: WaypointAction; label: string; icon: ReactNode }[] = [
  { value: "GO", label: "直飞通过", icon: <Navigation className="w-3 h-3" /> },
  { value: "HOVER", label: "悬停", icon: <Pause className="w-3 h-3" /> },
  { value: "HOVER_PHOTO", label: "悬停拍照", icon: <Camera className="w-3 h-3" /> },
  { value: "HOVER_RECORD", label: "悬停录像", icon: <Video className="w-3 h-3" /> },
  { value: "PANORAMA_PHOTO", label: "全景拍照", icon: <Camera className="w-3 h-3" /> },
  { value: "START_RECORD", label: "开始录像", icon: <Video className="w-3 h-3" /> },
  { value: "STOP_RECORD", label: "停止录像", icon: <Square className="w-3 h-3" /> },
  { value: "CHANGE_SPEED", label: "改变速度", icon: <Zap className="w-3 h-3" /> },
  { value: "CHANGE_ALT", label: "改变高度", icon: <CornerDownLeft className="w-3 h-3" /> },
  { value: "POI_ORBIT", label: "兴趣点环绕", icon: <Route className="w-3 h-3" /> },
];

const ACTION_MAP: Record<WaypointAction, string> = {
  GO: "直飞",
  HOVER: "悬停",
  HOVER_PHOTO: "悬停拍照",
  HOVER_RECORD: "悬停录像",
  PANORAMA_PHOTO: "全景拍照",
  START_RECORD: "开始录像",
  STOP_RECORD: "停止录像",
  CHANGE_SPEED: "变速",
  CHANGE_ALT: "变高",
  POI_ORBIT: "环绕",
};

const TYPE_LABELS: Record<string, string> = {
  routine: "常规巡检",
  emergency: "应急巡查",
  special: "特殊巡检",
};

// ─── Helper: Generate waypoints on a line ───────────────

function generateWaypoints(
  id: number,
  startX: number,
  startY: number,
  segments: number,
  dx: number,
  dy: number,
  altitudes: number[],
  speeds: number[],
  actions: WaypointAction[],
  types: ("home" | "waypoint" | "land")[]
): Waypoint[] {
  const baseLat = 30.5;
  const baseLng = 114.3;
  const wps: Waypoint[] = [];
  for (let i = 0; i <= segments; i++) {
    wps.push({
      id: id * 100 + i,
      index: i + 1,
      lat: baseLat + (startY + dy * i) * 0.001,
      lng: baseLng + (startX + dx * i) * 0.001,
      altitude: altitudes[i] ?? 80,
      speed: speeds[i] ?? 10,
      action: actions[i] ?? "GO",
      gimbalPitch: -45,
      gimbalYaw: 0,
      zoom: 1,
      type: types[i] ?? "waypoint",
      markerX: startX + dx * i,
      markerY: startY + dy * i,
    });
  }
  return wps;
}

// ─── Mock Data: 12 Routes ────────────────────────────────

const MOCK_ROUTES: RouteItem[] = [
  {
    id: "r1",
    name: "K15-K20常规巡检航线",
    waypointCount: 12,
    distance: 7.8,
    duration: 18,
    type: "routine",
    status: "flyable",
    section: "武黄一标",
    progress: 80,
    lastFlown: "2025-01-14",
    updatedAt: "2025-01-14",
    waypoints: generateWaypoints(
      1, 200, 200, 11, 60, 20,
      [0, 80, 80, 100, 80, 80, 100, 80, 80, 100, 80, 80],
      [0, 10, 10, 8, 12, 10, 8, 10, 12, 8, 10, 5],
      ["GO", "GO", "HOVER_PHOTO", "GO", "GO", "HOVER_PHOTO", "GO", "GO", "HOVER_PHOTO", "GO", "GO", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r2",
    name: "K20-K25右幅巡检航线",
    waypointCount: 15,
    distance: 9.2,
    duration: 22,
    type: "routine",
    status: "flyable",
    section: "武黄一标",
    progress: 65,
    lastFlown: "2025-01-13",
    updatedAt: "2025-01-13",
    waypoints: generateWaypoints(
      2, 400, 180, 14, 45, 25,
      [0, 80, 80, 80, 100, 80, 80, 100, 80, 80, 100, 80, 80, 80, 80, 80],
      [0, 10, 10, 10, 8, 12, 10, 8, 10, 12, 8, 10, 10, 10, 10, 5],
      ["GO", "GO", "GO", "HOVER_PHOTO", "GO", "GO", "HOVER_PHOTO", "GO", "GO", "HOVER_PHOTO", "GO", "GO", "GO", "GO", "GO", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r3",
    name: "K10-K15应急巡查",
    waypointCount: 8,
    distance: 5.1,
    duration: 12,
    type: "emergency",
    status: "editing",
    section: "武黄一标",
    progress: 30,
    updatedAt: "2025-01-15",
    waypoints: generateWaypoints(
      3, 150, 400, 7, 70, -15,
      [0, 100, 100, 80, 100, 80, 100, 100],
      [0, 12, 12, 10, 12, 10, 12, 5],
      ["GO", "HOVER_PHOTO", "HOVER_PHOTO", "GO", "HOVER_RECORD", "GO", "HOVER_PHOTO", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r4",
    name: "K0-K5左幅日常巡检",
    waypointCount: 18,
    distance: 11.5,
    duration: 28,
    type: "routine",
    status: "completed",
    section: "武黄一标",
    progress: 100,
    lastFlown: "2025-01-12",
    updatedAt: "2025-01-12",
    waypoints: generateWaypoints(
      4, 100, 100, 17, 55, 18,
      Array(19).fill(80),
      [0, ...Array(17).fill(10), 5],
      ["GO", ...Array(16).fill("GO"), "HOVER_PHOTO", "GO"],
      ["home", ...Array(17).fill("waypoint"), "land"]
    ),
  },
  {
    id: "r5",
    name: "K25-K30夜间巡检",
    waypointCount: 20,
    distance: 12.8,
    duration: 32,
    type: "special",
    status: "flyable",
    section: "武黄二标",
    progress: 45,
    lastFlown: "2025-01-10",
    updatedAt: "2025-01-10",
    waypoints: generateWaypoints(
      5, 600, 250, 19, 35, -10,
      [0, ...Array(18).fill(100), 100],
      [0, ...Array(18).fill(8), 5],
      ["GO", ...Array(17).fill("GO"), "HOVER_PHOTO", "GO"],
      ["home", ...Array(19).fill("waypoint"), "land"]
    ),
  },
  {
    id: "r6",
    name: "标段交界重点区",
    waypointCount: 6,
    distance: 3.2,
    duration: 8,
    type: "emergency",
    status: "flyable",
    section: "武黄一标",
    progress: 90,
    lastFlown: "2025-01-15",
    updatedAt: "2025-01-15",
    waypoints: generateWaypoints(
      6, 350, 350, 5, 40, 30,
      [0, 80, 100, 80, 100, 80],
      [0, 10, 8, 10, 8, 5],
      ["GO", "HOVER_PHOTO", "HOVER_RECORD", "HOVER_PHOTO", "HOVER_RECORD", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r7",
    name: "K5-K10桥梁巡检航线",
    waypointCount: 10,
    distance: 6.5,
    duration: 16,
    type: "routine",
    status: "flyable",
    section: "武黄一标",
    progress: 70,
    lastFlown: "2025-01-11",
    updatedAt: "2025-01-11",
    waypoints: generateWaypoints(
      7, 250, 300, 9, 50, -20,
      [0, 80, 100, 80, 100, 120, 100, 80, 100, 80],
      [0, 10, 10, 10, 8, 8, 10, 10, 10, 5],
      ["GO", "GO", "HOVER_PHOTO", "GO", "HOVER_PHOTO", "POI_ORBIT", "GO", "GO", "HOVER_PHOTO", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r8",
    name: "K30-K35边坡巡检航线",
    waypointCount: 9,
    distance: 5.8,
    duration: 14,
    type: "routine",
    status: "flyable",
    section: "武黄二标",
    progress: 55,
    lastFlown: "2025-01-09",
    updatedAt: "2025-01-09",
    waypoints: generateWaypoints(
      8, 500, 150, 8, 55, 20,
      [0, 80, 80, 100, 80, 100, 80, 80, 80],
      [0, 10, 10, 8, 10, 8, 10, 10, 5],
      ["GO", "GO", "HOVER_PHOTO", "GO", "HOVER_PHOTO", "GO", "GO", "GO", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r9",
    name: "收费站区域巡查",
    waypointCount: 7,
    distance: 2.8,
    duration: 10,
    type: "special",
    status: "flyable",
    section: "武黄一标",
    progress: 60,
    lastFlown: "2025-01-08",
    updatedAt: "2025-01-08",
    waypoints: generateWaypoints(
      9, 300, 500, 6, 30, -20,
      [0, 60, 80, 60, 80, 60, 60],
      [0, 8, 8, 8, 8, 8, 5],
      ["GO", "POI_ORBIT", "HOVER_PHOTO", "POI_ORBIT", "HOVER_PHOTO", "POI_ORBIT", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r10",
    name: "隧道口巡检航线",
    waypointCount: 5,
    distance: 2.2,
    duration: 8,
    type: "routine",
    status: "inactive",
    section: "武黄二标",
    progress: 0,
    updatedAt: "2025-01-07",
    waypoints: generateWaypoints(
      10, 450, 450, 4, 40, 10,
      [0, 80, 100, 80, 80],
      [0, 10, 8, 10, 5],
      ["GO", "GO", "HOVER_PHOTO", "GO", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r11",
    name: "互通立交巡查航线",
    waypointCount: 11,
    distance: 4.6,
    duration: 14,
    type: "routine",
    status: "flyable",
    section: "武黄一标",
    progress: 75,
    lastFlown: "2025-01-06",
    updatedAt: "2025-01-06",
    waypoints: generateWaypoints(
      11, 200, 550, 10, 35, -25,
      [0, 80, 80, 100, 80, 100, 80, 100, 80, 80, 80],
      [0, 10, 10, 8, 10, 8, 10, 8, 10, 10, 5],
      ["GO", "GO", "HOVER_PHOTO", "GO", "HOVER_PHOTO", "GO", "HOVER_PHOTO", "GO", "GO", "GO", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
  {
    id: "r12",
    name: "服务区周边巡检",
    waypointCount: 8,
    distance: 4.1,
    duration: 12,
    type: "routine",
    status: "flyable",
    section: "武黄二标",
    progress: 50,
    lastFlown: "2025-01-05",
    updatedAt: "2025-01-05",
    waypoints: generateWaypoints(
      12, 700, 400, 7, -30, -20,
      [0, 80, 80, 100, 80, 100, 80, 80],
      [0, 10, 10, 8, 10, 8, 10, 5],
      ["GO", "GO", "HOVER_PHOTO", "GO", "HOVER_RECORD", "GO", "HOVER_PHOTO", "GO"],
      ["home", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "waypoint", "land"]
    ),
  },
];

// ─── Utility Functions ───────────────────────────────────

function getRouteStatusDot(status: string): string {
  switch (status) {
    case "flyable": return "bg-green-hud";
    case "editing": return "bg-amber-alert";
    case "completed": return "bg-cyan-info";
    default: return "bg-text-muted";
  }
}

function getRouteStatusBadge(status: string): "normal" | "warning" | "info" | "cyan" {
  switch (status) {
    case "flyable": return "normal";
    case "editing": return "warning";
    case "completed": return "info";
    default: return "cyan";
  }
}

function getActionIcon(action: WaypointAction): ReactNode {
  const found = WAYPOINT_ACTIONS.find((a) => a.value === action);
  return found?.icon ?? <Navigation className="w-3 h-3" />;
}

// ─── Waypoint Marker Component ───────────────────────────

interface WaypointMarkerProps {
  wp: Waypoint;
  isSelected: boolean;
  isEditing: boolean;
  onClick: () => void;
  onDelete: () => void;
  onDrag: (newX: number, newY: number) => void;
}

const WaypointMarker: FC<WaypointMarkerProps> = ({ wp, isSelected, onClick, onDelete, onDrag }) => {
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, mx: 0, my: 0 });

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, mx: wp.markerX, my: wp.markerY };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    onDrag(dragStart.current.mx + dx, dragStart.current.my + dy);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const size = wp.type === "home" || wp.type === "land" ? 20 : 24;
  const label = wp.type === "home" ? "H" : wp.type === "land" ? "L" : String(wp.index).padStart(2, "0");
  const isPhoto = wp.action === "HOVER_PHOTO" || wp.action === "PANORAMA_PHOTO";
  const isHover = wp.action === "HOVER" || wp.action === "HOVER_RECORD" || wp.action === "START_RECORD" || wp.action === "STOP_RECORD";

  return (
    <g
      transform={`translate(${wp.markerX},${wp.markerY})`}
      className="cursor-pointer"
      onClick={(e) => {
        if (!isDragging) onClick();
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDelete();
      }}
      style={{ touchAction: "none" }}
    >
      {/* Glow when selected */}
      {isSelected && (
        <circle r={size / 2 + 6} fill="rgba(0, 201, 167, 0.15)" className="animate-pulse-green" />
      )}
      {/* Main circle */}
      <circle
        r={isSelected ? size / 2 + 2 : size / 2}
        fill={wp.type === "home" ? "#39FF14" : wp.type === "land" ? "#FF3B30" : "#00C9A7"}
        stroke={isSelected ? "#00C9A7" : "#080A0E"}
        strokeWidth={isSelected ? 2 : 1.5}
      />
      {/* Inner icon indicator */}
      {(isPhoto || isHover) && (
        <text y={1} textAnchor="middle" dominantBaseline="central" fill="#080A0E" fontSize={10} fontWeight="bold">
          {isPhoto ? "C" : "P"}
        </text>
      )}
      {/* Label below */}
      <text y={size / 2 + 12} textAnchor="middle" dominantBaseline="central" fill="#E8ECF1" fontSize={9} fontFamily="JetBrains Mono, monospace">
        {label}
      </text>
    </g>
  );
};

// ─── Main Mission Component ──────────────────────────────

export default function Mission() {
  const [searchParams] = useSearchParams();
  const [routes, setRoutes] = useState<RouteItem[]>(MOCK_ROUTES);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedWaypointId, setSelectedWaypointId] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "routine" | "emergency" | "completed">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isDispatchOpen, setIsDispatchOpen] = useState(false);
  const [dispatchStep, setDispatchStep] = useState<"confirm" | "progress" | "success" | "error">("confirm");
  const [dispatchProgress, setDispatchProgress] = useState(0);
  const [simulating, setSimulating] = useState(false);
  const [simPaused, setSimPaused] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1);
  const [businessProjects, setBusinessProjects] = useState<BusinessProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("all");
  const [newRouteForm, setNewRouteForm] = useState({
    name: "",
    type: "routine" as "routine" | "emergency" | "special",
    routeMode: "area" as "area" | "waypoint",
    section: "武黄一标",
    altitude: 80,
    firstWaypointAlt: 90,
    speed: 10,
    returnAlt: 100,
    autoModeling: true,
    resumeFromBreakpoint: true,
    note: "",
  });

  useEffect(() => {
    let cancelled = false;
    listBusinessProjects()
      .then((result) => {
        if (cancelled) return;
        setBusinessProjects(result.data);
      })
      .catch(() => {
        if (cancelled) return;
        setBusinessProjects([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const projectId = searchParams.get("projectId");
    if (projectId) {
      setSelectedProjectId(projectId);
    }
  }, [searchParams]);

  const selectedBusinessProject = businessProjects.find((project) => project.projectId === selectedProjectId) ?? null;

  useEffect(() => {
    if (!selectedBusinessProject) return;
    setNewRouteForm((current) => ({
      ...current,
      section: `${selectedBusinessProject.name} / ${selectedBusinessProject.section}`,
    }));
  }, [selectedBusinessProject]);

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? null,
    [routes, selectedRouteId]
  );

  const selectedWaypoint = useMemo(
    () => selectedRoute?.waypoints.find((w) => w.id === selectedWaypointId) ?? null,
    [selectedRoute, selectedWaypointId]
  );

  const filteredRoutes = useMemo(() => {
    let result = routes;
    if (selectedBusinessProject) {
      result = result.filter((r) => r.section.includes(selectedBusinessProject.section) || r.section.includes(selectedBusinessProject.name));
    }
    if (filter === "routine") result = result.filter((r) => r.type === "routine");
    else if (filter === "emergency") result = result.filter((r) => r.type === "emergency");
    else if (filter === "completed") result = result.filter((r) => r.status === "completed");
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((r) => r.name.toLowerCase().includes(q) || r.section.includes(q));
    }
    return result;
  }, [routes, filter, searchQuery, selectedBusinessProject]);

  const stats = useMemo(() => {
    const totalRoutes = routes.length;
    const totalWaypoints = routes.reduce((s, r) => s + r.waypointCount, 0);
    const totalDist = routes.reduce((s, r) => s + r.distance, 0);
    return { totalRoutes, totalWaypoints, totalDist };
  }, [routes]);

  // ─── Handlers ───────────────────────────────────────────

  const handleSelectRoute = useCallback((id: string) => {
    setSelectedRouteId(id);
    setSelectedWaypointId(null);
  }, []);

  const handleWaypointDrag = useCallback(
    (routeId: string, wpId: number, newX: number, newY: number) => {
      setRoutes((prev) =>
        prev.map((r) =>
          r.id === routeId
            ? {
                ...r,
                waypoints: r.waypoints.map((w) =>
                  w.id === wpId
                    ? { ...w, markerX: newX, markerY: newY, lat: 30.5 + newY * 0.001, lng: 114.3 + newX * 0.001 }
                    : w
                ),
              }
            : r
        )
      );
    },
    []
  );

  const handleUpdateWaypoint = useCallback((routeId: string, wpId: number, updates: Partial<Waypoint>) => {
    setRoutes((prev) =>
      prev.map((r) =>
        r.id === routeId
          ? { ...r, waypoints: r.waypoints.map((w) => (w.id === wpId ? { ...w, ...updates } : w)) }
          : r
      )
    );
  }, []);

  const handleDeleteWaypoint = useCallback((routeId: string, wpId: number) => {
    setRoutes((prev) =>
      prev.map((r) => {
        if (r.id !== routeId) return r;
        const newWps = r.waypoints.filter((w) => w.id !== wpId).map((w, i) => ({ ...w, index: i + 1 }));
        return { ...r, waypoints: newWps, waypointCount: newWps.length };
      })
    );
    setSelectedWaypointId(null);
  }, []);

  const handleCreateRoute = useCallback(() => {
    if (!newRouteForm.name.trim()) return;
    const newRoute: RouteItem = {
      id: `r${Date.now()}`,
      name: newRouteForm.name,
      waypointCount: 0,
      distance: 0,
      duration: 0,
      type: newRouteForm.type,
      status: "editing",
      section: newRouteForm.section,
      progress: 0,
      updatedAt: new Date().toISOString().split("T")[0],
      waypoints: [],
    };
    setRoutes((prev) => [newRoute, ...prev]);
    setSelectedRouteId(newRoute.id);
    setSelectedWaypointId(null);
    setIsCreateOpen(false);
    setNewRouteForm({
      name: "",
      type: "routine",
      routeMode: "area",
      section: "武黄一标",
      altitude: 80,
      firstWaypointAlt: 90,
      speed: 10,
      returnAlt: 100,
      autoModeling: true,
      resumeFromBreakpoint: true,
      note: "",
    });
  }, [newRouteForm]);

  const handleDispatch = useCallback(() => {
    if (!selectedRoute) return;
    setDispatchStep("progress");
    setDispatchProgress(0);
    const steps = [20, 50, 80, 100];
    let i = 0;
    const timer = setInterval(() => {
      if (i < steps.length) {
        setDispatchProgress(steps[i]);
        i++;
      } else {
        clearInterval(timer);
        setDispatchStep("success");
      }
    }, 800);
  }, [selectedRoute]);

  const handleSimulate = useCallback(() => {
    if (simulating) {
      setSimulating(false);
      setSimPaused(false);
    } else {
      setSimulating(true);
      setSimPaused(false);
    }
  }, [simulating]);

  const handleDeleteRoute = useCallback((routeId: string) => {
    setRoutes((prev) => prev.filter((r) => r.id !== routeId));
    if (selectedRouteId === routeId) {
      setSelectedRouteId(null);
      setSelectedWaypointId(null);
    }
  }, [selectedRouteId]);

  // ─── Build path string for selected route ───────────────
  const routePath = useMemo(() => {
    if (!selectedRoute || selectedRoute.waypoints.length < 2) return "";
    return selectedRoute.waypoints.map((w, i) => `${i === 0 ? "M" : "L"} ${w.markerX} ${w.markerY}`).join(" ");
  }, [selectedRoute]);

  const cesiumRoutePoints = useMemo<CesiumMapPoint[]>(() => {
    if (!selectedRoute) return [];
    return selectedRoute.waypoints.map((wp) => ({
      id: wp.id,
      name: `WP-${wp.index}`,
      longitude: wp.lng,
      latitude: wp.lat,
      altitude: wp.altitude,
      status: wp.type,
      color: wp.type === "home" ? "#F5B841" : "#00C9A7",
      raw: wp,
    }));
  }, [selectedRoute]);

  const totalWp = selectedRoute?.waypoints.length ?? 0;
  const currentWpIndex = selectedWaypoint
    ? (selectedRoute?.waypoints.findIndex((w) => w.id === selectedWaypoint.id) ?? -1)
    : -1;

  // ─── Render ─────────────────────────────────────────────

  return (
    <Layout>
      <div className="flex h-[calc(100dvh-44px)] bg-bg-primary overflow-hidden">
        {/* ═══════════════════════════════════════════
            LEFT PANEL — Route List (300px)
            ═══════════════════════════════════════════ */}
        <aside className="w-[300px] shrink-0 bg-bg-panel border-r border-border-default flex flex-col overflow-hidden">
          {/* Stats Overview */}
          <div className="p-3 border-b border-border-default">
            <HUDCard
              title={<span className="text-xs font-semibold">DJI 航线统计</span>}
              icon={<Eye className="w-4 h-4" />}
              contentClassName="p-2"
            >
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="font-hud text-2xl text-teal-primary leading-none">{stats.totalRoutes}</div>
                  <div className="text-[10px] text-text-secondary mt-1">WPML</div>
                </div>
                <div>
                  <div className="font-hud text-2xl text-teal-primary leading-none">{stats.totalWaypoints}</div>
                  <div className="text-[10px] text-text-secondary mt-1">航点</div>
                </div>
                <div>
                  <div className="font-hud text-2xl text-teal-primary leading-none">{stats.totalDist.toFixed(1)}km</div>
                  <div className="text-[10px] text-text-secondary mt-1">总里程</div>
                </div>
              </div>
            </HUDCard>
            <div className="mt-2 rounded-lg border border-border-default bg-bg-surface/55 p-2">
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium text-text-primary">
                <MapPin className="h-3 w-3 text-teal-primary" />
                项目范围
              </div>
              <select
                value={selectedProjectId}
                onChange={(event) => {
                  const projectId = event.target.value;
                  setSelectedProjectId(projectId);
                  const project = businessProjects.find((item) => item.projectId === projectId);
                  if (project) {
                    setNewRouteForm((current) => ({ ...current, section: `${project.name} / ${project.section}` }));
                  }
                }}
                className="h-8 w-full rounded-md border border-border-default bg-bg-panel px-2 text-[11px] text-text-primary focus:border-teal-primary focus:outline-none"
              >
                <option value="all">全部项目</option>
                {businessProjects.map((project) => (
                  <option key={project.projectId} value={project.projectId}>
                    {project.province} / {project.city} / {project.name}
                  </option>
                ))}
              </select>
              {selectedBusinessProject && (
                <div className="mt-1.5 text-[10px] leading-5 text-text-muted">
                  {selectedBusinessProject.section} · {selectedBusinessProject.mileage}
                </div>
              )}
            </div>
            <div className="mt-2 rounded-lg border border-cyan-info/20 bg-cyan-dim p-2">
              <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-cyan-info">
                <FileText className="h-3 w-3" />
                DJI Cloud API 链路
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px] text-text-secondary">
                <span>1. 生成 WPML</span>
                <span>2. 任务准备</span>
                <span>3. 执行下发</span>
                <span>4. 状态回传</span>
              </div>
            </div>
          </div>

          {/* Search & Filter */}
          <div className="p-3 border-b border-border-default space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted" />
              <Input
                placeholder="搜索 DJI 航线/WPML..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 pl-8 bg-bg-surface border-border-default text-xs text-text-primary placeholder:text-text-muted"
              />
            </div>
            <div className="flex gap-1">
              {(["all", "routine", "emergency", "completed"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                    filter === f
                      ? "bg-teal-primary/15 text-teal-primary border border-teal-primary/30"
                      : "bg-bg-surface text-text-secondary border border-border-default hover:bg-bg-hover"
                  )}
                >
                  {f === "all" ? "全部" : f === "routine" ? "常规" : f === "emergency" ? "应急" : "已完成"}
                </button>
              ))}
            </div>
          </div>

          {/* Route List */}
          <div className="flex-1 overflow-y-auto">
            <AnimatePresence mode="popLayout">
              {filteredRoutes.map((route) => (
                <motion.div
                  key={route.id}
                  layout
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => handleSelectRoute(route.id)}
                  className={cn(
                    "px-3 py-2.5 border-b border-border-default cursor-pointer transition-all duration-150 group",
                    selectedRouteId === route.id
                      ? "bg-bg-active border-l-[3px] border-l-teal-primary translate-x-1"
                      : "border-l-[3px] border-l-transparent hover:bg-bg-hover hover:translate-x-0.5"
                  )}
                >
                  {/* Route name + status dot */}
                  <div className="flex items-center gap-2 mb-1">
                    <span className={cn("w-2 h-2 rounded-full shrink-0", getRouteStatusDot(route.status))} />
                    <span className="text-[13px] font-medium text-text-primary truncate">{route.name}</span>
                  </div>
                  {/* Stats line */}
                  <div className="flex items-center gap-2 text-[11px] text-text-secondary mb-1">
                    <span>{route.waypointCount}航点</span>
                    <span>|</span>
                    <span>{route.distance}km</span>
                    <span>|</span>
                    <span className="flex items-center gap-0.5"><Clock className="w-3 h-3" />~{route.duration}分钟</span>
                  </div>
                  {/* Tags + Progress */}
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-teal-primary/10 text-teal-primary border border-teal-primary/20">
                      {TYPE_LABELS[route.type]}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-bg-surface text-text-secondary border border-border-default">
                      {route.section}
                    </span>
                  </div>
                  {/* Progress bar */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1 bg-bg-surface rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-primary rounded-full transition-all duration-300"
                        style={{ width: `${route.progress}%` }}
                      />
                    </div>
                    <span className="text-[9px] text-text-muted w-6 text-right">{route.progress}%</span>
                  </div>
                  {/* Last flown */}
                  {route.lastFlown && (
                    <div className="text-[9px] text-text-muted mt-1">最近飞行: {route.lastFlown}</div>
                  )}
                  {/* Action buttons on hover */}
                  <div className="flex items-center gap-1 mt-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => { e.stopPropagation(); }}
                      className="p-1 rounded hover:bg-bg-surface text-text-muted hover:text-teal-primary transition-colors"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteRoute(route.id); }}
                      className="p-1 rounded hover:bg-bg-surface text-text-muted hover:text-red-danger transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedRouteId(route.id); setIsDispatchOpen(true); setDispatchStep("confirm"); }}
                      className="p-1 rounded hover:bg-bg-surface text-text-muted hover:text-teal-primary transition-colors"
                    >
                      <Send className="w-3 h-3" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {filteredRoutes.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-text-muted">
                <Route className="w-8 h-8 mb-2 opacity-30" />
                <span className="text-xs">未找到航线</span>
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="p-3 border-t border-border-default space-y-1.5">
            <button
              onClick={() => setIsCreateOpen(true)}
              className="w-full flex items-center justify-center gap-2 h-9 rounded-md bg-teal-primary text-text-inverse text-xs font-medium hover:opacity-90 transition-opacity"
            >
              <Plus className="w-4 h-4" />
              新建 DJI 航线
            </button>
            <button
              onClick={() => setIsImportOpen(true)}
              className="w-full flex items-center justify-center gap-2 h-9 rounded-md bg-bg-surface text-text-primary text-xs font-medium border border-border-default hover:bg-bg-hover transition-colors"
            >
              <Upload className="w-4 h-4" />
              导入 WPML
            </button>
          </div>
        </aside>

        {/* ═══════════════════════════════════════════
            CENTER — Map Waypoint Editor
            ═══════════════════════════════════════════ */}
        <section className="flex-1 relative bg-bg-primary overflow-hidden">
          {/* Map Background */}
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: "url(/map-placeholder.jpg)",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          />

          <div className="absolute inset-0">
            <CesiumMap
              className="h-full w-full"
              routePoints={cesiumRoutePoints}
              points={cesiumRoutePoints}
              focus={cesiumRoutePoints[0] || { longitude: 114.38508, latitude: 30.59396, height: 3200 }}
            />
          </div>
          {/* Dark overlay for HUD feel */}
          <div className="absolute inset-0 bg-overlay-hud pointer-events-none" />

          {/* SVG Overlay — Route lines & Waypoints */}
          <svg
            className="absolute inset-0 w-full h-full"
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            preserveAspectRatio="xMidYMid slice"
            style={{ pointerEvents: selectedRoute ? "auto" : "none" }}
          >
            {/* Route line (dashed for other routes) */}
            {routes.map((r) => {
              if (r.id === selectedRouteId || r.waypoints.length < 2) return null;
              const path = r.waypoints.map((w, i) => `${i === 0 ? "M" : "L"} ${w.markerX} ${w.markerY}`).join(" ");
              return (
                <path
                  key={r.id}
                  d={path}
                  fill="none"
                  stroke="#4A5568"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                  opacity={0.4}
                  style={{ pointerEvents: "none" }}
                />
              );
            })}

            {/* Selected route line */}
            {routePath && (
              <>
                <path
                  d={routePath}
                  fill="none"
                  stroke="#00C9A7"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={simulating ? "animate-dash-flow" : ""}
                  style={{ pointerEvents: "none" }}
                />
                {/* Distance labels on segments */}
                {selectedRoute && selectedRoute.waypoints.length >= 2 &&
                  selectedRoute.waypoints.slice(0, -1).map((w, i) => {
                    const next = selectedRoute.waypoints[i + 1];
                    const mx = (w.markerX + next.markerX) / 2;
                    const my = (w.markerY + next.markerY) / 2;
                    const dist = Math.sqrt((next.markerX - w.markerX) ** 2 + (next.markerY - w.markerY) ** 2) * 0.01;
                    return (
                      <g key={`dist-${w.id}`}>
                        <rect x={mx - 16} y={my - 8} width={32} height={14} rx={3} fill="rgba(8,10,14,0.7)" />
                        <text x={mx} y={my + 3} textAnchor="middle" fill="#8B95A5" fontSize={7} fontFamily="JetBrains Mono, monospace">
                          {dist.toFixed(2)}km
                        </text>
                      </g>
                    );
                  })}
              </>
            )}

            {/* Waypoint markers */}
            {selectedRoute?.waypoints.map((wp) => (
              <WaypointMarker
                key={wp.id}
                wp={wp}
                isSelected={selectedWaypointId === wp.id}
                isEditing={selectedRoute.status === "editing"}
                onClick={() => setSelectedWaypointId(wp.id)}
                onDelete={() => handleDeleteWaypoint(selectedRoute.id, wp.id)}
                onDrag={(nx, ny) => handleWaypointDrag(selectedRoute.id, wp.id, nx, ny)}
              />
            ))}
          </svg>

          {/* Route Info Card (floating) */}
          <AnimatePresence>
            {selectedRoute && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.2 }}
                className="absolute top-3 left-1/2 -translate-x-1/2 bg-bg-panel/90 backdrop-blur-sm border border-border-default rounded-lg px-4 py-2.5 shadow-lg z-10 min-w-[280px]"
              >
                <div className="text-sm font-semibold text-text-primary text-center">{selectedRoute.name}</div>
                <div className="flex items-center justify-center gap-4 text-[11px] text-text-secondary mt-1">
                  <span>总里程: {selectedRoute.distance}km</span>
                  <span>飞行时间: ~{selectedRoute.duration}min</span>
                </div>
                <div className="flex items-center justify-center gap-4 text-[11px] text-text-secondary">
                  <span>航点数: {selectedRoute.waypointCount}</span>
                  <span>最大高度: {Math.max(...selectedRoute.waypoints.map((w) => w.altitude))}m</span>
                </div>
                {/* Action buttons */}
                <div className="flex items-center justify-center gap-2 mt-2">
                  <button
                    onClick={handleSimulate}
                    className={cn(
                      "flex items-center gap-1 px-3 py-1 rounded text-[11px] font-medium transition-colors",
                      simulating ? "bg-amber-alert/15 text-amber-alert border border-amber-alert/30" : "bg-teal-primary text-text-inverse"
                    )}
                  >
                    {simulating ? <><Pause className="w-3 h-3" />停止预演</> : <><Play className="w-3 h-3" />航线预演</>}
                  </button>
                  <button
                    onClick={() => { setIsDispatchOpen(true); setDispatchStep("confirm"); }}
                    className="flex items-center gap-1 px-3 py-1 rounded text-[11px] font-medium bg-teal-primary text-text-inverse hover:opacity-90 transition-colors"
                  >
                    <Send className="w-3 h-3" />DJI 任务下发
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Simulation controls */}
          <AnimatePresence>
            {simulating && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{ duration: 0.2 }}
                className="absolute top-3 right-3 bg-bg-panel/90 backdrop-blur-sm border border-border-default rounded-lg px-3 py-2 z-10"
              >
                <div className="flex items-center gap-2 mb-2">
                  <button onClick={() => setSimPaused(!simPaused)} className="p-1.5 rounded bg-bg-surface text-teal-primary hover:bg-bg-hover transition-colors">
                    {simPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={handleSimulate} className="p-1.5 rounded bg-bg-surface text-red-danger hover:bg-bg-hover transition-colors">
                    <Square className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 4].map((s) => (
                    <button
                      key={s}
                      onClick={() => setSimSpeed(s)}
                      className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                        simSpeed === s ? "bg-teal-primary text-text-inverse" : "bg-bg-surface text-text-secondary hover:bg-bg-hover"
                      )}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
                <div className="text-[10px] text-text-muted mt-1.5 font-hud">
                  {selectedRoute && `航点 ${Math.floor((currentWpIndex + 1) / 2) + 1}/${totalWp}`}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Empty state */}
          <AnimatePresence>
            {!selectedRoute && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex flex-col items-center justify-center z-10"
              >
                <div className="bg-bg-panel/80 backdrop-blur-sm border border-border-default rounded-xl px-8 py-6 text-center">
                  <MapPin className="w-10 h-10 text-text-muted mx-auto mb-3" />
                  <h3 className="text-sm font-semibold text-text-primary mb-1">选择一条航线</h3>
                  <p className="text-xs text-text-secondary">从左侧面板选择航线以查看航点和编辑</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* ═══════════════════════════════════════════
            RIGHT PANEL — Waypoint Editor (340px)
            ═══════════════════════════════════════════ */}
        <AnimatePresence>
          {selectedRoute && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] }}
              className="shrink-0 bg-bg-panel border-l border-border-default flex flex-col overflow-hidden"
            >
              {/* Panel Header */}
              <div className="h-9 flex items-center justify-between px-3 border-b border-border-default">
                <span className="text-sm font-semibold text-text-primary">航点编辑</span>
                <button
                  onClick={() => { setSelectedRouteId(null); setSelectedWaypointId(null); }}
                  className="p-1 rounded hover:bg-bg-surface text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Waypoint List (scrollable) */}
              <div className="h-[180px] overflow-y-auto border-b border-border-default">
                {selectedRoute.waypoints.map((wp) => (
                  <div
                    key={wp.id}
                    onClick={() => setSelectedWaypointId(wp.id)}
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 border-b border-border-default cursor-pointer transition-colors text-[11px]",
                      selectedWaypointId === wp.id ? "bg-bg-active" : "hover:bg-bg-hover"
                    )}
                  >
                    <GripVertical className="w-3 h-3 text-text-muted shrink-0" />
                    <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0",
                      wp.type === "home" ? "bg-green-hud text-text-inverse" : wp.type === "land" ? "bg-red-danger text-text-inverse" : "bg-teal-primary text-text-inverse"
                    )}>
                      {String(wp.index).padStart(2, "0")}
                    </span>
                    <span className="w-10 text-text-secondary truncate">{wp.altitude}m</span>
                    <span className="w-10 text-text-secondary">{wp.speed}m/s</span>
                    <span className="flex items-center gap-0.5 text-text-secondary flex-1 truncate">
                      {getActionIcon(wp.action)}
                      <span className="truncate">{ACTION_MAP[wp.action]}</span>
                    </span>
                    {selectedWaypointId === wp.id && <div className="w-1.5 h-1.5 rounded-full bg-teal-primary" />}
                  </div>
                ))}
              </div>

              {/* Waypoint Parameters Form */}
              <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {selectedWaypoint ? (
                  <>
                    {/* Title */}
                    <div className="flex items-center gap-2 mb-2">
                      <span className={cn("w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold",
                        selectedWaypoint.type === "home" ? "bg-green-hud text-text-inverse" : selectedWaypoint.type === "land" ? "bg-red-danger text-text-inverse" : "bg-teal-primary text-text-inverse"
                      )}>
                        {String(selectedWaypoint.index).padStart(2, "0")}
                      </span>
                      <span className="text-xs font-semibold text-text-primary">
                        {selectedWaypoint.type === "home" ? "起飞点" : selectedWaypoint.type === "land" ? "降落点" : "航点 #" + String(selectedWaypoint.index).padStart(2, "0")}
                      </span>
                      <span className="ml-auto text-[10px] text-text-muted">
                        {currentWpIndex + 1}/{totalWp}
                      </span>
                    </div>

                    {/* Coordinates */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px] text-text-secondary uppercase tracking-wider">GPS经度</Label>
                        <Input
                          value={selectedWaypoint.lng.toFixed(5)}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            if (!isNaN(v)) handleUpdateWaypoint(selectedRoute.id, selectedWaypoint.id, { lng: v });
                          }}
                          className="h-8 mt-1 bg-bg-surface border-border-default font-mono text-xs text-text-primary"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-text-secondary uppercase tracking-wider">GPS纬度</Label>
                        <Input
                          value={selectedWaypoint.lat.toFixed(5)}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            if (!isNaN(v)) handleUpdateWaypoint(selectedRoute.id, selectedWaypoint.id, { lat: v });
                          }}
                          className="h-8 mt-1 bg-bg-surface border-border-default font-mono text-xs text-text-primary"
                        />
                      </div>
                    </div>

                    {/* Altitude */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <Label className="text-[10px] text-text-secondary uppercase tracking-wider">飞行高度</Label>
                        <span className="font-hud text-xs text-teal-primary">{selectedWaypoint.altitude}m</span>
                      </div>
                      <Slider
                        value={[selectedWaypoint.altitude]}
                        onValueChange={(v) => handleUpdateWaypoint(selectedRoute.id, selectedWaypoint.id, { altitude: v[0] })}
                        min={20}
                        max={500}
                        step={5}
                        className="my-1"
                      />
                    </div>

                    {/* Speed */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <Label className="text-[10px] text-text-secondary uppercase tracking-wider">飞行速度</Label>
                        <span className="font-hud text-xs text-teal-primary">{selectedWaypoint.speed}m/s</span>
                      </div>
                      <Slider
                        value={[selectedWaypoint.speed]}
                        onValueChange={(v) => handleUpdateWaypoint(selectedRoute.id, selectedWaypoint.id, { speed: v[0] })}
                        min={3}
                        max={15}
                        step={0.5}
                        className="my-1"
                      />
                    </div>

                    {/* Action */}
                    <div>
                      <Label className="text-[10px] text-text-secondary uppercase tracking-wider">航点动作</Label>
                      <div className="grid grid-cols-2 gap-1 mt-1">
                        {WAYPOINT_ACTIONS.map((act) => (
                          <button
                            key={act.value}
                            onClick={() => handleUpdateWaypoint(selectedRoute.id, selectedWaypoint.id, { action: act.value })}
                            className={cn(
                              "flex items-center gap-1 px-2 py-1.5 rounded text-[10px] font-medium transition-colors border",
                              selectedWaypoint.action === act.value
                                ? "bg-teal-primary/15 text-teal-primary border-teal-primary/40"
                                : "bg-bg-surface text-text-secondary border-border-default hover:border-border-hover"
                            )}
                          >
                            {act.icon}
                            {act.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Hover time (if hover action) */}
                    {selectedWaypoint.action.includes("HOVER") && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <Label className="text-[10px] text-text-secondary uppercase tracking-wider">悬停时间</Label>
                          <span className="font-hud text-xs text-teal-primary">{selectedWaypoint.hoverTime ?? 3}s</span>
                        </div>
                        <Slider
                          value={[selectedWaypoint.hoverTime ?? 3]}
                          onValueChange={(v) => handleUpdateWaypoint(selectedRoute.id, selectedWaypoint.id, { hoverTime: v[0] })}
                          min={1}
                          max={30}
                          step={1}
                          className="my-1"
                        />
                      </div>
                    )}

                    {/* Gimbal Pitch */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <Label className="text-[10px] text-text-secondary uppercase tracking-wider">云台俯仰</Label>
                        <span className="font-hud text-xs text-teal-primary">{selectedWaypoint.gimbalPitch}°</span>
                      </div>
                      <Slider
                        value={[selectedWaypoint.gimbalPitch]}
                        onValueChange={(v) => handleUpdateWaypoint(selectedRoute.id, selectedWaypoint.id, { gimbalPitch: v[0] })}
                        min={-90}
                        max={30}
                        step={1}
                        className="my-1"
                      />
                    </div>

                    {/* Zoom */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <Label className="text-[10px] text-text-secondary uppercase tracking-wider">变焦倍率</Label>
                        <span className="font-hud text-xs text-teal-primary">{selectedWaypoint.zoom}x</span>
                      </div>
                      <Slider
                        value={[selectedWaypoint.zoom]}
                        onValueChange={(v) => handleUpdateWaypoint(selectedRoute.id, selectedWaypoint.id, { zoom: v[0] })}
                        min={1}
                        max={32}
                        step={0.5}
                        className="my-1"
                      />
                    </div>

                    {/* Action buttons */}
                    <div className="flex gap-2 pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDeleteWaypoint(selectedRoute.id, selectedWaypoint.id)}
                        className="flex-1 h-8 bg-transparent border-red-danger/30 text-red-danger hover:bg-red-danger/10 text-xs"
                      >
                        <Trash2 className="w-3 h-3 mr-1" />
                        删除航点
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const newWp: Waypoint = {
                            id: Date.now(),
                            index: selectedRoute.waypoints.length + 1,
                            lat: selectedWaypoint.lat + 0.001,
                            lng: selectedWaypoint.lng + 0.001,
                            altitude: selectedWaypoint.altitude,
                            speed: selectedWaypoint.speed,
                            action: "GO",
                            gimbalPitch: -45,
                            gimbalYaw: 0,
                            zoom: 1,
                            type: "waypoint",
                            markerX: selectedWaypoint.markerX + 30,
                            markerY: selectedWaypoint.markerY + 20,
                          };
                          setRoutes((prev) =>
                            prev.map((r) =>
                              r.id === selectedRoute.id
                                ? { ...r, waypoints: [...r.waypoints, newWp], waypointCount: r.waypointCount + 1 }
                                : r
                            )
                          );
                        }}
                        className="flex-1 h-8 bg-transparent border-teal-primary/30 text-teal-primary hover:bg-teal-primary/10 text-xs"
                      >
                        <Plus className="w-3 h-3 mr-1" />
                        添加航点
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-text-muted">
                    <Navigation className="w-8 h-8 mb-2 opacity-30" />
                    <span className="text-xs">点击航点以编辑参数</span>
                  </div>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* ═══════════════════════════════════════════
          BOTTOM ACTION BAR (56px)
          ═══════════════════════════════════════════ */}
      <div className="fixed bottom-0 left-0 right-0 h-14 bg-bg-secondary border-t border-border-default z-50 flex items-center justify-between px-4">
        {/* Left: Create / Import / Export */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            className="h-8 bg-teal-primary text-text-inverse hover:opacity-90 text-xs gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            新建 DJI 航线
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsImportOpen(true)}
            className="h-8 bg-transparent border-border-default text-text-primary hover:bg-bg-surface text-xs gap-1"
          >
            <Upload className="w-3.5 h-3.5" />
            导入 WPML
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 bg-transparent border-border-default text-text-primary hover:bg-bg-surface text-xs gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            导出 WPML
          </Button>
        </div>

        {/* Center: Simulation controls */}
        <div className="flex items-center gap-2">
          {simulating && (
            <>
              <div className="h-1.5 w-32 bg-bg-surface rounded-full overflow-hidden">
                <div className="h-full bg-amber-alert rounded-full animate-pulse" style={{ width: "60%" }} />
              </div>
              <span className="text-[10px] text-text-muted font-hud">模拟中 {simSpeed}x</span>
            </>
          )}
          <Button
            size="sm"
            onClick={handleSimulate}
            disabled={!selectedRoute}
            className={cn(
              "h-8 text-xs gap-1",
              simulating
                ? "bg-red-danger/15 text-red-danger border border-red-danger/30 hover:bg-red-danger/25"
                : "bg-amber-alert/15 text-amber-alert border border-amber-alert/30 hover:bg-amber-alert/25"
            )}
            variant="outline"
          >
            {simulating ? <><Square className="w-3.5 h-3.5" />停止预演</> : <><Play className="w-3.5 h-3.5" />航线预演</>}
          </Button>
        </div>

        {/* Right: Save / Dispatch */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!selectedRoute}
            className="h-8 bg-transparent border-teal-primary/30 text-teal-primary hover:bg-teal-primary/10 text-xs gap-1"
          >
            <Save className="w-3.5 h-3.5" />
            保存 WPML
          </Button>
          <Button
            size="sm"
            disabled={!selectedRoute}
            onClick={() => { setIsDispatchOpen(true); setDispatchStep("confirm"); }}
            className="h-8 bg-teal-primary text-text-inverse hover:opacity-90 text-xs gap-1"
          >
            <Send className="w-3.5 h-3.5" />
            DJI 下发任务
          </Button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════
          MODAL: Create Route
          ═══════════════════════════════════════════ */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="bg-bg-panel border-border-default text-text-primary max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold text-text-primary">新建 DJI 航线</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-[11px] text-text-secondary">DJI 航线名称 *</Label>
              <Input
                value={newRouteForm.name}
                onChange={(e) => setNewRouteForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="输入 DJI 航线名称"
                className="h-9 mt-1 bg-bg-surface border-border-default text-xs text-text-primary"
              />
            </div>
            <div>
              <Label className="text-[11px] text-text-secondary">航线形态 *</Label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {[
                  { value: "area" as const, label: "面状航线" },
                  { value: "waypoint" as const, label: "航点航线" },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setNewRouteForm((p) => ({ ...p, routeMode: item.value }))}
                    className={cn(
                      "h-9 rounded-md border text-xs transition-colors",
                      newRouteForm.routeMode === item.value
                        ? "border-teal-primary bg-teal-primary/10 text-teal-primary"
                        : "border-border-default bg-bg-surface text-text-secondary hover:text-text-primary"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-text-secondary">航线类型 *</Label>
                <select
                  value={newRouteForm.type}
                  onChange={(e) => setNewRouteForm((p) => ({ ...p, type: e.target.value as "routine" | "emergency" | "special" }))}
                  className="w-full h-9 mt-1 bg-bg-surface border border-border-default rounded-md px-2 text-xs text-text-primary outline-none focus:border-teal-primary"
                >
                  <option value="routine">常规巡检</option>
                  <option value="emergency">应急巡查</option>
                  <option value="special">特殊巡检</option>
                </select>
              </div>
              <div>
                <Label className="text-[11px] text-text-secondary">所属标段 *</Label>
                <select
                  value={newRouteForm.section}
                  onChange={(e) => setNewRouteForm((p) => ({ ...p, section: e.target.value }))}
                  className="w-full h-9 mt-1 bg-bg-surface border border-border-default rounded-md px-2 text-xs text-text-primary outline-none focus:border-teal-primary"
                >
                  <option>武黄一标</option>
                  <option>武黄二标</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-text-secondary">默认起飞高度 (m)</Label>
                <Input
                  type="number"
                  value={newRouteForm.altitude}
                  onChange={(e) => setNewRouteForm((p) => ({ ...p, altitude: Number(e.target.value) }))}
                  className="h-9 mt-1 bg-bg-surface border-border-default font-mono text-xs text-text-primary"
                />
              </div>
              <div>
                <Label className="text-[11px] text-text-secondary">首航点到达高度 (m)</Label>
                <Input
                  type="number"
                  value={newRouteForm.firstWaypointAlt}
                  onChange={(e) => setNewRouteForm((p) => ({ ...p, firstWaypointAlt: Number(e.target.value) }))}
                  className="h-9 mt-1 bg-bg-surface border-border-default font-mono text-xs text-text-primary"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-text-secondary">默认飞行速度 (m/s)</Label>
                <Input
                  type="number"
                  value={newRouteForm.speed}
                  onChange={(e) => setNewRouteForm((p) => ({ ...p, speed: Number(e.target.value) }))}
                  className="h-9 mt-1 bg-bg-surface border-border-default font-mono text-xs text-text-primary"
                />
              </div>
              <div>
                <Label className="text-[11px] text-text-secondary">返航高度 (m)</Label>
                <Input
                  type="number"
                  value={newRouteForm.returnAlt}
                  onChange={(e) => setNewRouteForm((p) => ({ ...p, returnAlt: Number(e.target.value) }))}
                  className="h-9 mt-1 bg-bg-surface border-border-default font-mono text-xs text-text-primary"
                />
              </div>
            </div>
            {newRouteForm.routeMode === "area" && (
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2 rounded-md border border-border-default bg-bg-surface px-3 py-2 text-[11px] text-text-secondary">
                  <input
                    type="checkbox"
                    checked={newRouteForm.autoModeling}
                    onChange={(e) => setNewRouteForm((p) => ({ ...p, autoModeling: e.target.checked }))}
                    className="accent-teal-primary"
                  />
                  自动建模
                </label>
                <label className="flex items-center gap-2 rounded-md border border-border-default bg-bg-surface px-3 py-2 text-[11px] text-text-secondary">
                  <input
                    type="checkbox"
                    checked={newRouteForm.resumeFromBreakpoint}
                    onChange={(e) => setNewRouteForm((p) => ({ ...p, resumeFromBreakpoint: e.target.checked }))}
                    className="accent-teal-primary"
                  />
                  断点续飞
                </label>
              </div>
            )}
            <div>
              <Label className="text-[11px] text-text-secondary">备注</Label>
              <textarea
                value={newRouteForm.note}
                onChange={(e) => setNewRouteForm((p) => ({ ...p, note: e.target.value }))}
                placeholder="可选备注..."
                rows={2}
                className="w-full mt-1 bg-bg-surface border border-border-default rounded-md px-2 py-1.5 text-xs text-text-primary outline-none focus:border-teal-primary resize-none"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsCreateOpen(false)} className="bg-transparent border-border-default text-text-secondary hover:bg-bg-surface text-xs">
              取消
            </Button>
            <Button onClick={handleCreateRoute} className="bg-teal-primary text-text-inverse hover:opacity-90 text-xs">
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════
          MODAL: Import Route
          ═══════════════════════════════════════════ */}
      <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
        <DialogContent className="bg-bg-panel border-border-default text-text-primary max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold text-text-primary">导入 DJI WPML 航线</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="border-2 border-dashed border-border-default rounded-lg p-8 text-center hover:border-border-hover transition-colors cursor-pointer">
              <Upload className="w-8 h-8 text-text-muted mx-auto mb-2" />
              <p className="text-xs text-text-secondary mb-1">拖放 DJI WPML / KMZ 文件到此处</p>
              <p className="text-[10px] text-text-muted">或点击选择文件</p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input type="checkbox" defaultChecked className="accent-teal-primary w-3.5 h-3.5" />
                <span className="text-[11px] text-text-secondary">覆盖同名 WPML 航线</span>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" defaultChecked className="accent-teal-primary w-3.5 h-3.5" />
                <span className="text-[11px] text-text-secondary">按 DJI 机场能力校验航点</span>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" className="accent-teal-primary w-3.5 h-3.5" />
                <span className="text-[11px] text-text-secondary">导入为 DJI 航线模板</span>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsImportOpen(false)} className="bg-transparent border-border-default text-text-secondary hover:bg-bg-surface text-xs">
              取消
            </Button>
            <Button onClick={() => setIsImportOpen(false)} className="bg-teal-primary text-text-inverse hover:opacity-90 text-xs">
              导入 WPML
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════
          MODAL: Dispatch Mission
          ═══════════════════════════════════════════ */}
      <Dialog open={isDispatchOpen} onOpenChange={setIsDispatchOpen}>
        <DialogContent className="bg-bg-panel border-border-default text-text-primary max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold text-text-primary">DJI 航线任务下发</DialogTitle>
          </DialogHeader>

          {dispatchStep === "confirm" && (
            <>
              <div className="space-y-3 py-2">
                {/* Route summary */}
                {selectedRoute && (
                  <div className="bg-bg-surface rounded-lg p-3 border border-border-default">
                    <div className="text-xs font-medium text-text-primary mb-1">{selectedRoute.name}</div>
                    <div className="flex items-center gap-3 text-[10px] text-text-secondary">
                      <span>{selectedRoute.waypointCount}个航点</span>
                      <span>{selectedRoute.distance}km</span>
                      <span>~{selectedRoute.duration}分钟</span>
                    </div>
                  </div>
                )}

                {/* Device selection */}
                <div>
                  <Label className="text-[11px] text-text-secondary">选择 DJI 机场/无人机</Label>
                  <div className="space-y-1.5 mt-1.5">
                    <label className="flex items-center gap-2 p-2 rounded-md bg-bg-surface border border-teal-primary/40 cursor-pointer">
                      <input type="radio" name="device" defaultChecked className="accent-teal-primary" />
                      <div className="flex-1">
                        <div className="text-xs text-text-primary">Dock 3 + Matrice 4D-01</div>
                        <div className="text-[10px] text-green-hud">在线</div>
                      </div>
                    </label>
                    <label className="flex items-center gap-2 p-2 rounded-md bg-bg-surface border border-border-default cursor-pointer">
                      <input type="radio" name="device" className="accent-teal-primary" />
                      <div className="flex-1">
                        <div className="text-xs text-text-primary">Dock 3 + Matrice 4D-02</div>
                        <div className="text-[10px] text-amber-alert">待机</div>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Options */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input type="checkbox" defaultChecked className="accent-teal-primary w-3.5 h-3.5" />
                    <span className="text-[11px] text-text-secondary">flighttask_prepare 后自动执行</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" defaultChecked className="accent-teal-primary w-3.5 h-3.5" />
                    <span className="text-[11px] text-text-secondary">返航后由 DJI 机场自动回收</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" className="accent-teal-primary w-3.5 h-3.5" />
                    <span className="text-[11px] text-text-secondary">按计划循环执行</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" defaultChecked className="accent-teal-primary w-3.5 h-3.5" />
                    <span className="text-[11px] text-text-secondary">沿用 DJI 低电量返航策略</span>
                  </div>
                </div>

                <div className="rounded-lg border border-border-default bg-bg-surface p-2.5">
                  <div className="mb-2 text-[11px] font-medium text-text-primary">下发前校验</div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] text-text-secondary">
                    <span>Workspace: uav-inspection-prod</span>
                    <span>航线格式: WPML</span>
                    <span>接口: flighttask_prepare</span>
                    <span>执行: flighttask_execute</span>
                  </div>
                </div>

                {/* Estimated info */}
                {selectedRoute && (
                  <div className="bg-cyan-dim rounded-lg p-2.5 border border-cyan-info/20">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <div className="font-hud text-xs text-cyan-info">~{selectedRoute.duration}min</div>
                        <div className="text-[9px] text-text-secondary">飞行时间</div>
                      </div>
                      <div>
                        <div className="font-hud text-xs text-cyan-info">~{Math.round(selectedRoute.duration * 0.8)}%</div>
                        <div className="text-[9px] text-text-secondary">电量消耗</div>
                      </div>
                      <div>
                        <div className="font-hud text-xs text-cyan-info">{new Date(Date.now() + selectedRoute.duration * 60000).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}</div>
                        <div className="text-[9px] text-text-secondary">预计完成</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setIsDispatchOpen(false)} className="bg-transparent border-border-default text-text-secondary hover:bg-bg-surface text-xs">
                  取消
                </Button>
                <Button onClick={handleDispatch} className="bg-teal-primary text-text-inverse hover:opacity-90 text-xs">
                  <Send className="w-3.5 h-3.5 mr-1" />
                  确认 DJI 下发
                </Button>
              </DialogFooter>
            </>
          )}

          {dispatchStep === "progress" && (
            <div className="py-8">
              <div className="h-2 bg-bg-surface rounded-full overflow-hidden mb-4">
                <motion.div
                  className="h-full bg-teal-primary rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${dispatchProgress}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
              <div className="text-center">
                <div className="text-xs text-text-primary mb-1">
                  {dispatchProgress < 30 && "正在连接 DJI 机场..."}
                  {dispatchProgress >= 30 && dispatchProgress < 60 && "正在上传 WPML 航线..."}
                  {dispatchProgress >= 60 && dispatchProgress < 90 && "DJI Cloud API 校验航线..."}
                  {dispatchProgress >= 90 && "flighttask_prepare 已就绪"}
                </div>
                <div className="font-hud text-lg text-teal-primary">{dispatchProgress}%</div>
              </div>
            </div>
          )}

          {dispatchStep === "success" && (
            <div className="py-8 text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 200, damping: 15 }}
              >
                <CheckCircle2 className="w-12 h-12 text-green-hud mx-auto mb-3" />
              </motion.div>
              <div className="text-sm font-semibold text-text-primary mb-1">DJI 任务下发成功</div>
              <div className="text-xs text-text-secondary">航线任务已通过 DJI Cloud API 下发，可前往 DJI 云端飞控工作台查看</div>
              <Button
                onClick={() => setIsDispatchOpen(false)}
                className="mt-4 bg-teal-primary text-text-inverse hover:opacity-90 text-xs"
                size="sm"
              >
                确定
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
