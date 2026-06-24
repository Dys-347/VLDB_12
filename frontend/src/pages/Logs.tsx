import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import Layout from "@/components/Layout";
import StatusBadge from "@/components/StatusBadge";
import HUDCard from "@/components/HUDCard";
import {
  Terminal,
  FileText,
  ScrollText,
  Calendar as CalendarIcon,
  Search,
  Download,
  Filter,
  ChevronRight,
  ChevronDown,
  X,
  RefreshCw,
  Play,
  Pause,
  Clock,
  Plane,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Cpu,
  PenLine,
  ClipboardX,
  Plus,
  ArrowLeft,
  Eye,
  Trash2,
  Share2,
  Printer,
  MapPin,
  Zap,
  Battery,
  Navigation,
  Activity,
  Settings,
  ChevronLeft,
  ChevronDown as ChevronDownIcon,
  Wrench,
} from "lucide-react";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, isSameMonth, isSameDay, addMonths, subMonths, getDay } from "date-fns";
import { generateBusinessReport, listBusinessReports, type BusinessReport } from "@/api/business";

// ─── Types ───────────────────────────────────────────
type TabKey = "events" | "receipts" | "reports" | "schedule";
type LogLevel = "INFO" | "NOTICE" | "WARNING" | "ERROR" | "CRITICAL";
type ReceiptStatus = "completed" | "interrupted" | "abnormal";
type PlanType = "inspection" | "emergency" | "maintenance" | "special";
type ViewMode = "month" | "week";

interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  module: string;
  device: string;
  event: string;
  message: string;
  location?: string;
  detail?: Record<string, unknown>;
}

interface FlightReceipt {
  id: string;
  receiptNo: string;
  deviceName: string;
  routeName: string;
  takeoffTime: string;
  landingTime: string;
  duration: string;
  distance: string;
  maxAltitude: string;
  avgSpeed: string;
  waypointsCompleted: string;
  batteryUsed: number;
  aiDetections: { people: number; vehicles: number; diseases: number; violations: number };
  llmAnalysis: string;
  status: ReceiptStatus;
}

interface ReportTemplate {
  id: string;
  name: string;
  icon: "file" | "alert" | "clipboard" | "cpu" | "pen";
  description: string;
}

interface GeneratedReport {
  id: string;
  name: string;
  type: string;
  timeRange: string;
  generatedAt: string;
  size: string;
}

interface PlanEvent {
  id: string;
  title: string;
  date: Date;
  startTime: string;
  endTime: string;
  type: PlanType;
  device?: string;
  route?: string;
  status: "completed" | "in_progress" | "pending" | "planned";
}

// ─── Mock Data ───────────────────────────────────────

const LOG_ENTRIES: LogEntry[] = [
  { id: "e1", timestamp: "2025-01-15T14:32:18", level: "INFO", module: "飞行", device: "Matrice 4D-01", event: "flight.takeoff", message: "起飞完成", location: "K15+200" },
  { id: "e2", timestamp: "2025-01-15T14:31:05", level: "INFO", module: "机场", device: "Dock 3-01", event: "dock.charge", message: "充电完成", location: "—" },
  { id: "e3", timestamp: "2025-01-15T14:28:33", level: "WARNING", module: "AI检测", device: "Matrice 4D-01", event: "ai.violation", message: "检测到未佩戴安全帽", location: "K15+200" },
  { id: "e4", timestamp: "2025-01-15T14:25:12", level: "INFO", module: "任务", device: "系统", event: "mission.start", message: "任务开始执行", location: "K15-K20" },
  { id: "e5", timestamp: "2025-01-15T14:20:45", level: "INFO", module: "LLM", device: "Matrice 4D-01", event: "llm.detect", message: "裂缝检测结果: 2处", location: "K15+320" },
  { id: "e6", timestamp: "2025-01-15T14:18:22", level: "ERROR", module: "机场", device: "Dock 3-02", event: "dock.door", message: "舱门关闭超时", location: "—" },
  { id: "e7", timestamp: "2025-01-15T14:15:00", level: "INFO", module: "飞行", device: "Matrice 4D-01", event: "flight.landing", message: "降落完成", location: "K15+200" },
  { id: "e8", timestamp: "2025-01-15T14:10:33", level: "NOTICE", module: "AI检测", device: "Matrice 4D-01", event: "ai.vehicle", message: "检测到违规停车", location: "K15+450" },
  { id: "e9", timestamp: "2025-01-15T14:05:18", level: "INFO", module: "系统", device: "系统", event: "system.heartbeat", message: "系统心跳正常", location: "—" },
  { id: "e10", timestamp: "2025-01-15T13:58:42", level: "WARNING", module: "电池", device: "Matrice 4D-01", event: "battery.temperature", message: "电池温度偏高 45°C", location: "K15+200" },
  { id: "e11", timestamp: "2025-01-15T13:45:20", level: "INFO", module: "机场", device: "Dock 3-01", event: "dock.status", message: "机场就绪", location: "—" },
  { id: "e12", timestamp: "2025-01-15T13:30:15", level: "INFO", module: "飞行", device: "Matrice 4D-02", event: "flight.takeoff", message: "起飞完成", location: "K20+100" },
  { id: "e13", timestamp: "2025-01-15T13:15:00", level: "CRITICAL", module: "飞行", device: "Matrice 4D-01", event: "flight.rc_lost", message: "遥控器信号丢失，启动返航", location: "K18+500" },
  { id: "e14", timestamp: "2025-01-15T13:10:22", level: "INFO", module: "任务", device: "系统", event: "mission.complete", message: "任务完成", location: "K15-K20" },
  { id: "e15", timestamp: "2025-01-15T12:55:18", level: "NOTICE", module: "LLM", device: "Matrice 4D-01", event: "llm.analysis", message: "路面状况评估: 良好", location: "K15-K20" },
  { id: "e16", timestamp: "2025-01-15T12:40:33", level: "INFO", module: "AI检测", device: "Matrice 4D-01", event: "ai.disease", message: "检测到路面坑槽", location: "K16+120" },
  { id: "e17", timestamp: "2025-01-15T12:25:00", level: "WARNING", module: "系统", device: "系统", event: "system.storage", message: "存储空间不足 85%", location: "—" },
  { id: "e18", timestamp: "2025-01-15T12:10:45", level: "INFO", module: "飞行", device: "Matrice 4D-01", event: "flight.rth", message: "开始返航", location: "K20+000" },
  { id: "e19", timestamp: "2025-01-15T11:58:22", level: "INFO", module: "机场", device: "Dock 3-01", event: "dock.open", message: "舱门开启", location: "—" },
  { id: "e20", timestamp: "2025-01-15T11:45:00", level: "INFO", module: "任务", device: "系统", event: "mission.dispatch", message: "任务下发成功", location: "K15-K20" },
  { id: "e21", timestamp: "2025-01-15T11:30:18", level: "ERROR", module: "机场", device: "Dock 3-02", event: "dock.offline", message: "机场通信中断", location: "—" },
  { id: "e22", timestamp: "2025-01-15T11:15:33", level: "INFO", module: "飞行", device: "Matrice 4D-02", event: "flight.landing", message: "降落完成", location: "K20+200" },
];

const FLIGHT_RECEIPTS: FlightReceipt[] = [
  {
    id: "r1", receiptNo: "20250115-003", deviceName: "Matrice 4D-01", routeName: "K15-K20常规巡检",
    takeoffTime: "14:15:00", landingTime: "14:33:18", duration: "18min", distance: "7.8km",
    maxAltitude: "100m", avgSpeed: "8.5m/s", waypointsCompleted: "12/12", batteryUsed: 33,
    aiDetections: { people: 5, vehicles: 3, diseases: 2, violations: 1 },
    llmAnalysis: "裂缝2处 坑槽1处", status: "completed",
  },
  {
    id: "r2", receiptNo: "20250115-002", deviceName: "Matrice 4D-01", routeName: "K20-K25常规巡检",
    takeoffTime: "09:15:00", landingTime: "09:37:22", duration: "22min", distance: "9.2km",
    maxAltitude: "100m", avgSpeed: "7.8m/s", waypointsCompleted: "15/15", batteryUsed: 41,
    aiDetections: { people: 3, vehicles: 5, diseases: 1, violations: 0 },
    llmAnalysis: "路面状况良好", status: "completed",
  },
  {
    id: "r3", receiptNo: "20250115-001", deviceName: "Matrice 4D-02", routeName: "K20-K25常规巡检",
    takeoffTime: "11:00:00", landingTime: "11:20:00", duration: "20min", distance: "8.5km",
    maxAltitude: "95m", avgSpeed: "7.2m/s", waypointsCompleted: "14/14", batteryUsed: 38,
    aiDetections: { people: 2, vehicles: 4, diseases: 0, violations: 2 },
    llmAnalysis: "标线磨损检测", status: "completed",
  },
  {
    id: "r4", receiptNo: "20250114-004", deviceName: "Matrice 4D-01", routeName: "K15-K20常规巡检",
    takeoffTime: "16:00:00", landingTime: "16:18:00", duration: "18min", distance: "7.8km",
    maxAltitude: "80m", avgSpeed: "8.0m/s", waypointsCompleted: "12/12", batteryUsed: 35,
    aiDetections: { people: 4, vehicles: 2, diseases: 3, violations: 1 },
    llmAnalysis: "裂缝1处 坑槽2处", status: "completed",
  },
  {
    id: "r5", receiptNo: "20250114-003", deviceName: "Matrice 4D-01", routeName: "应急巡查",
    takeoffTime: "10:30:00", landingTime: "10:38:00", duration: "8min", distance: "3.1km",
    maxAltitude: "120m", avgSpeed: "9.5m/s", waypointsCompleted: "5/5", batteryUsed: 15,
    aiDetections: { people: 8, vehicles: 6, diseases: 0, violations: 3 },
    llmAnalysis: "交通事故现场评估", status: "completed",
  },
  {
    id: "r6", receiptNo: "20250114-002", deviceName: "Matrice 4D-01", routeName: "K15-K20常规巡检",
    takeoffTime: "15:00:00", landingTime: "15:05:00", duration: "5min", distance: "1.2km",
    maxAltitude: "50m", avgSpeed: "6.0m/s", waypointsCompleted: "2/12", batteryUsed: 8,
    aiDetections: { people: 0, vehicles: 0, diseases: 0, violations: 0 },
    llmAnalysis: "任务中断", status: "interrupted",
  },
  {
    id: "r7", receiptNo: "20250113-001", deviceName: "Matrice 4D-02", routeName: "K20-K25常规巡检",
    takeoffTime: "14:00:00", landingTime: "14:19:00", duration: "19min", distance: "8.1km",
    maxAltitude: "100m", avgSpeed: "7.5m/s", waypointsCompleted: "13/14", batteryUsed: 36,
    aiDetections: { people: 3, vehicles: 4, diseases: 1, violations: 0 },
    llmAnalysis: "路面状况良好", status: "completed",
  },
  {
    id: "r8", receiptNo: "20250112-001", deviceName: "Matrice 4D-01", routeName: "K15-K20常规巡检",
    takeoffTime: "09:30:00", landingTime: "09:48:00", duration: "18min", distance: "7.8km",
    maxAltitude: "100m", avgSpeed: "8.2m/s", waypointsCompleted: "12/12", batteryUsed: 34,
    aiDetections: { people: 6, vehicles: 2, diseases: 2, violations: 1 },
    llmAnalysis: "裂缝2处", status: "completed",
  },
  {
    id: "r9", receiptNo: "20250111-001", deviceName: "Matrice 4D-01", routeName: "K15-K20常规巡检",
    takeoffTime: "15:00:00", landingTime: "15:18:00", duration: "18min", distance: "7.8km",
    maxAltitude: "100m", avgSpeed: "8.0m/s", waypointsCompleted: "12/12", batteryUsed: 33,
    aiDetections: { people: 4, vehicles: 3, diseases: 1, violations: 2 },
    llmAnalysis: "坑槽1处", status: "abnormal",
  },
  {  id: "r10", receiptNo: "20250110-001", deviceName: "Matrice 4D-02", routeName: "标段交界巡查",
    takeoffTime: "10:00:00", landingTime: "10:25:00", duration: "25min", distance: "10.5km",
    maxAltitude: "110m", avgSpeed: "8.8m/s", waypointsCompleted: "18/18", batteryUsed: 45,
    aiDetections: { people: 2, vehicles: 8, diseases: 0, violations: 1 },
    llmAnalysis: "交通流量检测", status: "completed",
  },
];

const REPORT_TEMPLATES: ReportTemplate[] = [
  { id: "rt1", name: "测量类报告", icon: "file", description: "汇总体积、坡比、断面和设计差异测量结果" },
  { id: "rt2", name: "安全环保类报告", icon: "alert", description: "汇总安全违规、扬尘、裸土覆盖和环保风险" },
  { id: "rt3", name: "质量类报告", icon: "clipboard", description: "汇总路基、路面、桥梁等质量问题和整改建议" },
  { id: "rt4", name: "文明规范施工类报告", icon: "pen", description: "汇总围挡、标识、人员着装和现场规范情况" },
];

const GENERATED_REPORTS: GeneratedReport[] = [
  { id: "gr1", name: "武黄高速测量类报告_20250115", type: "测量类", timeRange: "01/15", generatedAt: "01-15 18:00", size: "1.8MB" },
  { id: "gr2", name: "武黄高速安全环保类报告_2025W3", type: "安全环保类", timeRange: "01/13-01/19", generatedAt: "01-15 18:00", size: "2.3MB" },
  { id: "gr3", name: "武黄高速质量类报告_202501", type: "质量类", timeRange: "01/01-01/15", generatedAt: "01-15 14:30", size: "5.1MB" },
  { id: "gr4", name: "文明规范施工类报告_20250115", type: "文明规范施工类", timeRange: "01/15", generatedAt: "01-15 14:35", size: "1.2MB" },
];

const businessReportToGenerated = (report: BusinessReport): GeneratedReport => ({
  id: report.reportId,
  name: report.title,
  type: report.type,
  timeRange: report.projectId,
  generatedAt: format(new Date(report.createdAt), "MM-dd HH:mm"),
  size: `${Math.max(1, report.issueCount + report.highRiskCount).toFixed(1)}MB`,
});

const PLAN_EVENTS: PlanEvent[] = [
  { id: "p1", title: "K15-K20巡检", date: new Date(2025, 0, 15), startTime: "09:00", endTime: "09:30", type: "inspection", device: "4D-01", route: "K15-K20", status: "completed" },
  { id: "p2", title: "K20-K25巡检", date: new Date(2025, 0, 15), startTime: "11:00", endTime: "11:30", type: "inspection", device: "4D-02", route: "K20-K25", status: "completed" },
  { id: "p3", title: "K15-K20巡检", date: new Date(2025, 0, 15), startTime: "14:00", endTime: "14:30", type: "inspection", device: "4D-01", route: "K15-K20", status: "in_progress" },
  { id: "p4", title: "标段交界巡查", date: new Date(2025, 0, 15), startTime: "16:00", endTime: "16:30", type: "inspection", device: "4D-02", route: "交界区", status: "planned" },
  { id: "p5", title: "夜间巡检", date: new Date(2025, 0, 15), startTime: "20:00", endTime: "21:00", type: "special", device: "4D-01", route: "K0-K5", status: "planned" },
  { id: "p6", title: "K15-K20巡检", date: new Date(2025, 0, 14), startTime: "09:00", endTime: "09:30", type: "inspection", device: "4D-01", route: "K15-K20", status: "completed" },
  { id: "p7", title: "K20-K25巡检", date: new Date(2025, 0, 14), startTime: "14:00", endTime: "14:30", type: "inspection", device: "4D-01", route: "K20-K25", status: "completed" },
  { id: "p8", title: "应急巡查", date: new Date(2025, 0, 14), startTime: "10:30", endTime: "10:45", type: "emergency", device: "4D-01", route: "K15-K20", status: "completed" },
  { id: "p9", title: "设备维护", date: new Date(2025, 0, 16), startTime: "10:00", endTime: "12:00", type: "maintenance", device: "Dock 3-01", status: "planned" },
  { id: "p10", title: "K15-K20巡检", date: new Date(2025, 0, 16), startTime: "09:00", endTime: "09:30", type: "inspection", device: "4D-01", route: "K15-K20", status: "planned" },
  { id: "p11", title: "K20-K25巡检", date: new Date(2025, 0, 16), startTime: "14:00", endTime: "14:30", type: "inspection", device: "4D-02", route: "K20-K25", status: "planned" },
  { id: "p12", title: "充电维护", date: new Date(2025, 0, 17), startTime: "08:00", endTime: "10:00", type: "maintenance", device: "4D-01", status: "planned" },
  { id: "p13", title: "K15-K20巡检", date: new Date(2025, 0, 17), startTime: "10:30", endTime: "11:00", type: "inspection", device: "4D-02", route: "K15-K20", status: "planned" },
  { id: "p14", title: "固件升级", date: new Date(2025, 0, 18), startTime: "09:00", endTime: "11:00", type: "maintenance", device: "全部设备", status: "planned" },
  { id: "p15", title: "K15-K20巡检", date: new Date(2025, 0, 18), startTime: "14:00", endTime: "14:30", type: "inspection", device: "4D-01", route: "K15-K20", status: "planned" },
  { id: "p16", title: "应急演练", date: new Date(2025, 0, 20), startTime: "15:00", endTime: "16:00", type: "emergency", device: "4D-01", route: "K10-K15", status: "planned" },
  { id: "p17", title: "K20-K25巡检", date: new Date(2025, 0, 21), startTime: "09:00", endTime: "09:30", type: "inspection", device: "4D-02", route: "K20-K25", status: "planned" },
  { id: "p18", title: "设备校准", date: new Date(2025, 0, 22), startTime: "10:00", endTime: "11:30", type: "maintenance", device: "4D-01", status: "planned" },
];

const receiptAltitudeData = [
  { t: "0", h: 0, s: 0, b: 100 }, { t: "2", h: 20, s: 4, b: 98 },
  { t: "4", h: 60, s: 7, b: 95 }, { t: "6", h: 80, s: 8, b: 92 },
  { t: "8", h: 100, s: 9, b: 88 }, { t: "10", h: 100, s: 8, b: 85 },
  { t: "12", h: 80, s: 7, b: 82 }, { t: "14", h: 100, s: 9, b: 78 },
  { t: "16", h: 100, s: 8, b: 75 }, { t: "18", h: 60, s: 6, b: 70 },
  { t: "20", h: 20, s: 3, b: 68 }, { t: "22", h: 0, s: 0, b: 67 },
];

// ─── Helpers ─────────────────────────────────────────
const levelConfig: Record<LogLevel, { color: string; bg: string; border: string }> = {
  INFO: { color: "text-cyan-info", bg: "bg-cyan-info/10", border: "border-cyan-info" },
  NOTICE: { color: "text-teal-primary", bg: "bg-teal-primary/10", border: "border-teal-primary" },
  WARNING: { color: "text-amber-alert", bg: "bg-amber-alert/10", border: "border-amber-alert" },
  ERROR: { color: "text-red-danger", bg: "bg-red-danger/10", border: "border-red-danger" },
  CRITICAL: { color: "text-red-danger", bg: "bg-red-danger/20", border: "border-red-danger" },
};

const receiptStatusConfig: Record<ReceiptStatus, { label: string; color: string; borderColor: string }> = {
  completed: { label: "完成", color: "text-green-hud", borderColor: "border-t-green-hud" },
  interrupted: { label: "中断", color: "text-amber-alert", borderColor: "border-t-amber-alert" },
  abnormal: { label: "异常", color: "text-red-danger", borderColor: "border-t-red-danger" },
};

const planTypeConfig: Record<PlanType, { label: string; color: string; bg: string }> = {
  inspection: { label: "常规巡检", color: "text-teal-primary", bg: "bg-teal-primary/10 border-l-teal-primary" },
  emergency: { label: "应急巡查", color: "text-amber-alert", bg: "bg-amber-alert/10 border-l-amber-alert" },
  maintenance: { label: "设备维护", color: "text-cyan-info", bg: "bg-cyan-info/10 border-l-cyan-info" },
  special: { label: "特殊任务", color: "text-purple-400", bg: "bg-purple-400/10 border-l-purple-400" },
};

const planStatusConfig: Record<string, { label: string; dot: string }> = {
  completed: { label: "已完成", dot: "bg-green-hud" },
  in_progress: { label: "进行中", dot: "bg-cyan-info" },
  pending: { label: "待执行", dot: "bg-amber-alert" },
  planned: { label: "已计划", dot: "bg-text-muted" },
};

const tabs: { key: TabKey; label: string; icon: React.ReactNode; badge: number }[] = [
  { key: "events", label: "事件日志", icon: <Terminal className="w-3.5 h-3.5" />, badge: 47 },
  { key: "receipts", label: "飞行回执", icon: <FileText className="w-3.5 h-3.5" />, badge: 10 },
  { key: "reports", label: "报告中心", icon: <ScrollText className="w-3.5 h-3.5" />, badge: 4 },
  { key: "schedule", label: "计划管理", icon: <CalendarIcon className="w-3.5 h-3.5" />, badge: 18 },
];

const moduleOptions = ["全部", "飞行", "机场", "AI检测", "LLM", "任务", "系统", "电池"];
const deviceOptions = ["全部设备", "Matrice 4D-01", "Matrice 4D-02", "备用机-01", "备用机-02", "Dock 3-01", "Dock 3-02"];
const algorithmOptions = ["安全环保类", "质量类", "文明规范施工类"];

interface LogsProps {
  initialTab?: TabKey;
  visibleTabs?: TabKey[];
}

// ─── Main Component ──────────────────────────────────
export default function Logs({ initialTab = "events", visibleTabs }: LogsProps = {}) {
  const [searchParams] = useSearchParams();
  const currentProjectId = searchParams.get("projectId") || "mayangbei";
  const reportAction = searchParams.get("action");
  const requestedDeviceId = searchParams.get("deviceId");
  const requestedWorkPoint = searchParams.get("workPoint");
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [logLevelFilter, setLogLevelFilter] = useState<LogLevel | "all">("all");
  const [logModuleFilter, setLogModuleFilter] = useState("全部");
  const [logDeviceFilter, setLogDeviceFilter] = useState("全部设备");
  const [logSearch, setLogSearch] = useState("");
  const [timeRange, setTimeRange] = useState("今天");
  const [realtimeEnabled, setRealtimeEnabled] = useState(true);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [generatedReportName, setGeneratedReportName] = useState("");
  const [showReportPreview, setShowReportPreview] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [calendarDate, setCalendarDate] = useState(new Date(2025, 0, 15));
  const [calendarView, setCalendarView] = useState<ViewMode>("month");
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [businessReports, setBusinessReports] = useState<GeneratedReport[]>([]);
  const [reportDataSource, setReportDataSource] = useState<'backend' | 'fallback'>('fallback');
  const [planForm, setPlanForm] = useState({
    title: "", date: "2025-01-15", startTime: "09:00", endTime: "09:30",
    repeat: "不重复", device: "Matrice 4D-01", route: "K15-K20", priority: "普通", note: "",
    algorithms: ["安全环保类", "质量类"] as string[],
  });
  const [events, setEvents] = useState<PlanEvent[]>(PLAN_EVENTS);
  const planDeviceOptions = useMemo(() => {
    const options = deviceOptions.filter((item) => item !== "全部设备");
    return planForm.device && !options.includes(planForm.device) ? [planForm.device, ...options] : options;
  }, [planForm.device]);
  const planRouteOptions = useMemo(() => {
    const options = ["K15-K20", "K20-K25", "K0-K5", "标段交界"];
    return planForm.route && !options.includes(planForm.route) ? [planForm.route, ...options] : options;
  }, [planForm.route]);

  const logContainerRef = useRef<HTMLDivElement>(null);
  const visibleTabItems = visibleTabs ? tabs.filter((tab) => visibleTabs.includes(tab.key)) : tabs;
  const headerTitle = activeTab === "schedule" ? "计划管理" : activeTab === "reports" ? "报告中心" : "日志报告";
  const displayReports = businessReports.length > 0 ? businessReports : GENERATED_REPORTS;

  useEffect(() => {
    setActiveTab(initialTab);
    setSelectedReceiptId(null);
    setSelectedLogId(null);
  }, [initialTab]);

  useEffect(() => {
    let cancelled = false;
    listBusinessReports(currentProjectId)
      .then((result) => {
        if (cancelled) return;
        const reports = result.data.map(businessReportToGenerated);
        setBusinessReports(reports);
        setReportDataSource(reports.length > 0 ? 'backend' : 'fallback');
      })
      .catch(() => {
        if (cancelled) return;
        setBusinessReports([]);
        setReportDataSource('fallback');
      });
    return () => {
      cancelled = true;
    };
  }, [currentProjectId]);

  useEffect(() => {
    if (initialTab !== "reports") return;
    if (reportAction === "generate") {
      setSelectedTemplateId((current) => current ?? REPORT_TEMPLATES[0]?.id ?? null);
    }
  }, [initialTab, reportAction]);

  useEffect(() => {
    if (initialTab !== "schedule") return;
    if (reportAction !== "create") return;
    setShowPlanModal(true);
    setPlanForm((current) => ({
      ...current,
      title: current.title || `${requestedWorkPoint || currentProjectId} 巡检采集任务`,
      device: requestedDeviceId || current.device,
      route: requestedWorkPoint || current.route,
      note: current.note || `项目：${currentProjectId}${requestedWorkPoint ? `；工点：${requestedWorkPoint}` : ""}`,
    }));
  }, [currentProjectId, initialTab, reportAction, requestedDeviceId, requestedWorkPoint]);

  // Auto-scroll logs
  useEffect(() => {
    if (realtimeEnabled && logContainerRef.current && activeTab === "events") {
      logContainerRef.current.scrollTop = 0;
    }
  }, [realtimeEnabled, activeTab]);

  // Filter logs
  const filteredLogs = LOG_ENTRIES.filter((l) => {
    if (logLevelFilter !== "all" && l.level !== logLevelFilter) return false;
    if (logModuleFilter !== "全部" && l.module !== logModuleFilter) return false;
    if (logDeviceFilter !== "全部设备" && l.device !== logDeviceFilter) return false;
    if (logSearch && !l.message.toLowerCase().includes(logSearch.toLowerCase()) && !l.event.toLowerCase().includes(logSearch.toLowerCase())) return false;
    return true;
  });

  const selectedLog = LOG_ENTRIES.find((l) => l.id === selectedLogId);
  const selectedReceipt = FLIGHT_RECEIPTS.find((r) => r.id === selectedReceiptId);

  const handleGenerateReport = useCallback(async () => {
    setGeneratingReport(true);
    try {
      const result = await generateBusinessReport(currentProjectId);
      const generated = businessReportToGenerated(result.data);
      setBusinessReports((prev) => [generated, ...prev.filter((report) => report.id !== generated.id)]);
      setReportDataSource('backend');
      setGeneratedReportName(generated.name);
      setShowReportPreview(true);
    } catch {
      setGeneratedReportName("测量类报告_20250115_001");
      setShowReportPreview(true);
    } finally {
      setGeneratingReport(false);
    }
  }, [currentProjectId]);

  const handleSavePlan = useCallback(() => {
    if (!planForm.title) return;
    const newEvent: PlanEvent = {
      id: `p${Date.now()}`,
      title: planForm.title,
      date: new Date(planForm.date + "T00:00:00"),
      startTime: planForm.startTime,
      endTime: planForm.endTime,
      type: "inspection",
      device: planForm.device,
      route: planForm.route,
      status: "planned",
    };
    setEvents((prev) => [...prev, newEvent]);
    setShowPlanModal(false);
    setPlanForm({
      title: "", date: "2025-01-15", startTime: "09:00", endTime: "09:30",
      repeat: "不重复", device: "Matrice 4D-01", route: "K15-K20", priority: "普通", note: "",
      algorithms: ["安全环保类", "质量类"],
    });
  }, [planForm]);

  // Calendar helpers
  const calendarDays = (() => {
    const monthStart = startOfMonth(calendarDate);
    const monthEnd = endOfMonth(calendarDate);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });
    const days: Date[] = [];
    let day = startDate;
    while (day <= endDate) {
      days.push(day);
      day = addDays(day, 1);
    }
    return days;
  })();

  const weekDays = ["一", "二", "三", "四", "五", "六", "日"];

  const getEventsForDate = (date: Date) => events.filter((e) => isSameDay(e.date, date));

  return (
    <Layout>
      {/* ── Top Bar ── */}
      <div className="h-10 bg-bg-secondary border-b border-border-default flex items-center justify-between px-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <ScrollText className="w-3.5 h-3.5 text-teal-primary" />
            <span className="text-[12px] font-semibold text-text-primary">{headerTitle}</span>
          </div>
          <div className="w-px h-4 bg-border-default" />
          <div className="flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-teal-primary" />
            <span className="text-[11px] text-text-secondary">
              今日事件:<span className="text-text-primary font-medium ml-1">47条</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-alert" />
            <span className="text-[11px] text-text-secondary">
              待处理:<span className="text-amber-alert font-medium ml-1">3条</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 text-red-danger" />
            <span className="text-[11px] text-text-secondary">
              告警:<span className="text-red-danger font-medium ml-1">2条</span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-bg-surface rounded-md border border-border-default overflow-hidden">
            {["今天", "本周", "本月"].map((r) => (
              <button
                key={r}
                onClick={() => setTimeRange(r)}
                className={cn(
                  "px-2.5 py-1 text-[10px] transition-colors",
                  timeRange === r ? "bg-teal-primary/10 text-teal-primary" : "text-text-secondary hover:text-text-primary"
                )}
              >
                {r}
              </button>
            ))}
          </div>
          <button className="h-7 px-2.5 rounded-md bg-bg-surface border border-border-default text-text-secondary text-[11px] flex items-center gap-1 hover:text-text-primary hover:border-border-hover transition-colors">
            <Download className="w-3 h-3" />
            导出
          </button>
        </div>
      </div>

      {/* ── Tab Bar ── */}
      <div className="h-10 bg-bg-primary border-b border-border-default flex items-center justify-center px-4">
        <div className="flex items-center gap-1">
          {visibleTabItems.map((tab) => (
            <button
              key={tab.key}
              onClick={() => { setActiveTab(tab.key); setSelectedReceiptId(null); setSelectedLogId(null); }}
              className={cn(
                "relative flex items-center gap-1.5 px-4 py-2 rounded-md text-[12px] font-medium transition-colors",
                activeTab === tab.key ? "text-teal-primary" : "text-text-secondary hover:text-text-primary"
              )}
            >
              {tab.icon}
              {tab.label}
              <span className={cn(
                "ml-0.5 text-[9px] px-1 py-0 rounded-full",
                activeTab === tab.key ? "bg-teal-primary/20 text-teal-primary" : "bg-bg-surface text-text-muted"
              )}>
                {tab.badge}
              </span>
              {activeTab === tab.key && (
                <motion.div
                  layoutId="logTabIndicator"
                  className="absolute bottom-0 left-2 right-2 h-[2px] bg-teal-primary rounded-full"
                  transition={{ duration: 0.2, ease: "easeOut" }}
                />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab Content ── */}
      <div className="p-4 overflow-auto" style={{ height: "calc(100dvh - 44px - 40px - 40px)" }}>
        <AnimatePresence mode="wait">
          {/* ====== TAB 1: Event Logs ====== */}
          {activeTab === "events" && (
            <motion.div
              key="events"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="space-y-3"
            >
              {/* Filter Bar */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1">
                  {(["all", "INFO", "NOTICE", "WARNING", "ERROR", "CRITICAL"] as const).map((l) => (
                    <button
                      key={l}
                      onClick={() => setLogLevelFilter(l === logLevelFilter ? "all" : l)}
                      className={cn(
                        "flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-colors",
                        logLevelFilter === l
                          ? l === "all" ? "bg-bg-surface text-text-primary" : levelConfig[l].bg + " " + levelConfig[l].color
                          : "text-text-muted hover:text-text-secondary"
                      )}
                    >
                      {l !== "all" && (
                        <span className={cn("w-1.5 h-1.5 rounded-full", l === "INFO" ? "bg-cyan-info" : l === "NOTICE" ? "bg-teal-primary" : l === "WARNING" ? "bg-amber-alert" : "bg-red-danger")} />
                      )}
                      {l === "all" ? "全部" : l}
                    </button>
                  ))}
                </div>
                <div className="w-px h-4 bg-border-default" />
                <select
                  value={logModuleFilter}
                  onChange={(e) => setLogModuleFilter(e.target.value)}
                  className="h-7 px-2 rounded-md bg-bg-surface border border-border-default text-[10px] text-text-primary focus:outline-none focus:border-teal-primary"
                >
                  {moduleOptions.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
                <select
                  value={logDeviceFilter}
                  onChange={(e) => setLogDeviceFilter(e.target.value)}
                  className="h-7 px-2 rounded-md bg-bg-surface border border-border-default text-[10px] text-text-primary focus:outline-none focus:border-teal-primary"
                >
                  {deviceOptions.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <div className="flex-1" />
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-text-muted" />
                  <input
                    type="text"
                    placeholder="搜索事件关键词..."
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    className="h-7 w-44 pl-7 pr-3 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-teal-primary"
                  />
                </div>
                <button
                  onClick={() => setRealtimeEnabled(!realtimeEnabled)}
                  className={cn(
                    "h-7 px-2.5 rounded-md text-[10px] font-medium flex items-center gap-1.5 transition-colors",
                    realtimeEnabled ? "bg-green-hud/10 text-green-hud" : "bg-bg-surface text-text-muted"
                  )}
                >
                  <span className={cn("w-1.5 h-1.5 rounded-full", realtimeEnabled ? "bg-green-hud animate-pulse" : "bg-text-muted")} />
                  实时更新
                </button>
              </div>

              {/* Log Table */}
              <div className="rounded-lg border border-border-default bg-bg-panel overflow-hidden">
                {/* Header */}
                <div className="grid grid-cols-[100px_60px_70px_110px_130px_1fr_80px_50px] gap-0 bg-bg-secondary px-3 py-2 text-[10px] font-medium text-text-muted border-b border-border-default">
                  <div>时间</div>
                  <div>级别</div>
                  <div>模块</div>
                  <div>设备</div>
                  <div>事件</div>
                  <div>消息</div>
                  <div>位置</div>
                  <div className="text-center">操作</div>
                </div>
                {/* Rows */}
                <div ref={logContainerRef} className="overflow-y-auto" style={{ maxHeight: "calc(100dvh - 44px - 40px - 40px - 60px - 40px)" }}>
                  {filteredLogs.map((log) => {
                    const cfg = levelConfig[log.level];
                    return (
                      <div
                        key={log.id}
                        className={cn(
                          "grid grid-cols-[100px_60px_70px_110px_130px_1fr_80px_50px] gap-0 px-3 py-2 border-b border-border-default/50 transition-colors hover:bg-bg-hover",
                          log.level === "ERROR" && "bg-red-danger/5",
                          log.level === "CRITICAL" && "bg-red-danger/10",
                          log.level === "WARNING" && "bg-amber-alert/5",
                        )}
                      >
                        <div className="text-[11px] font-mono text-text-secondary self-center">{format(new Date(log.timestamp), "HH:mm:ss")}</div>
                        <div className="self-center">
                          <span className={cn("text-[9px] px-1 py-0.5 rounded font-semibold", cfg.bg, cfg.color)}>
                            {log.level}
                          </span>
                        </div>
                        <div className="text-[10px] text-text-muted self-center">{log.module}</div>
                        <div className="text-[10px] text-text-primary truncate self-center">{log.device}</div>
                        <div className="text-[10px] font-mono text-text-secondary truncate self-center">{log.event}</div>
                        <div className="text-[11px] text-text-primary truncate self-center">{log.message}</div>
                        <div className="text-[10px] font-mono text-text-muted truncate self-center">{log.location}</div>
                        <div className="text-center self-center">
                          <button
                            onClick={() => setSelectedLogId(log.id)}
                            className="text-[10px] text-cyan-info hover:underline"
                          >
                            详情
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {realtimeEnabled && (
                  <div className="px-3 py-1.5 bg-bg-secondary border-t border-border-default flex items-center gap-1.5">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-hud opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-green-hud" />
                    </span>
                    <span className="text-[10px] text-text-secondary">实时接收中...</span>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ====== TAB 2: Flight Receipts ====== */}
          {activeTab === "receipts" && !selectedReceiptId && (
            <motion.div
              key="receipts"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="space-y-3"
            >
              {/* Filter */}
              <div className="flex items-center gap-2">
                {["全部", "完成", "中断", "异常"].map((s) => (
                  <button
                    key={s}
                    className="px-2.5 py-1 rounded-md bg-bg-surface text-[10px] text-text-secondary hover:text-text-primary transition-colors border border-border-default hover:border-border-hover"
                  >
                    {s}
                  </button>
                ))}
                <div className="flex-1" />
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-text-muted" />
                  <input
                    type="text"
                    placeholder="搜索飞行回执..."
                    className="h-7 w-40 pl-7 pr-3 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-teal-primary"
                  />
                </div>
              </div>

              {/* Receipt Cards Grid */}
              <div className="grid grid-cols-2 gap-3">
                {FLIGHT_RECEIPTS.map((receipt) => {
                  const st = receiptStatusConfig[receipt.status];
                  return (
                    <motion.div
                      key={receipt.id}
                      layoutId={`receipt-${receipt.id}`}
                      onClick={() => setSelectedReceiptId(receipt.id)}
                      className={cn(
                        "rounded-lg border border-border-default bg-bg-panel p-4 cursor-pointer transition-all duration-150 hover:translate-y-[-2px] hover:shadow-lg",
                        "border-t-2",
                        st.borderColor
                      )}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Plane className="w-4 h-4 text-teal-primary" />
                          <span className="text-sm font-semibold text-text-primary">飞行回执 #{receipt.receiptNo}</span>
                        </div>
                        <span className={cn("text-[10px] font-medium", st.color)}>{st.label}</span>
                      </div>
                      <div className="text-[11px] text-text-secondary mb-3">
                        {receipt.deviceName} | {receipt.routeName}
                      </div>
                      <div className="h-px bg-border-default mb-3" />
                      <div className="grid grid-cols-3 gap-y-2 gap-x-4 mb-3">
                        <div>
                          <div className="text-[9px] text-text-muted">起飞</div>
                          <div className="text-[11px] font-mono text-text-primary">{receipt.takeoffTime}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-text-muted">降落</div>
                          <div className="text-[11px] font-mono text-text-primary">{receipt.landingTime}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-text-muted">飞行时长</div>
                          <div className="text-[11px] font-mono text-text-primary">{receipt.duration}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-text-muted">里程</div>
                          <div className="text-[11px] font-mono text-text-primary">{receipt.distance}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-text-muted">最大高度</div>
                          <div className="text-[11px] font-mono text-text-primary">{receipt.maxAltitude}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-text-muted">航点</div>
                          <div className="text-[11px] font-mono text-text-primary">{receipt.waypointsCompleted}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-[10px] text-text-secondary mb-3">
                        <span className="flex items-center gap-1">
                          <Zap className="w-3 h-3 text-cyan-info" />
                          电量消耗 {receipt.batteryUsed}%
                        </span>
                      </div>
                      <div className="text-[10px] text-text-secondary mb-3">
                        <span className="text-text-muted">AI检测:</span> 人员{receipt.aiDetections.people} 车辆{receipt.aiDetections.vehicles} 病害{receipt.aiDetections.diseases} 违规{receipt.aiDetections.violations}
                        <span className="mx-2 text-text-muted">|</span>
                        <span className="text-text-muted">LLM:</span> {receipt.llmAnalysis}
                      </div>
                      <div className="flex items-center gap-2">
                        <button className="h-7 px-3 rounded-md bg-teal-primary/10 text-teal-primary text-[10px] font-medium flex items-center gap-1 hover:bg-teal-primary/20 transition-colors">
                          <Eye className="w-3 h-3" />
                          查看详情
                        </button>
                        <button className="h-7 px-3 rounded-md bg-bg-surface border border-border-default text-text-secondary text-[10px] flex items-center gap-1 hover:text-text-primary hover:border-border-hover transition-colors">
                          <Download className="w-3 h-3" />
                          导出报告
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Receipt Detail */}
          {activeTab === "receipts" && selectedReceiptId && selectedReceipt && (
            <motion.div
              key="receipt-detail"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div className="flex items-center gap-2 mb-2">
                <button
                  onClick={() => setSelectedReceiptId(null)}
                  className="h-8 px-3 rounded-md bg-bg-surface border border-border-default text-text-secondary text-[11px] flex items-center gap-1 hover:text-text-primary hover:border-border-hover transition-colors"
                >
                  <ArrowLeft className="w-3 h-3" />
                  返回
                </button>
                <span className="text-sm font-semibold text-text-primary">飞行回执 #{selectedReceipt.receiptNo}</span>
                <StatusBadge status={selectedReceipt.status === "completed" ? "normal" : selectedReceipt.status === "interrupted" ? "warning" : "danger"} text={receiptStatusConfig[selectedReceipt.status].label} />
              </div>

              {/* Overview */}
              <div className="grid grid-cols-4 gap-3">
                <div className="rounded-lg bg-bg-panel border border-border-default p-3 text-center">
                  <div className="font-hud text-2xl text-text-primary">{selectedReceipt.duration}</div>
                  <div className="text-[10px] text-text-secondary mt-0.5">飞行时长</div>
                </div>
                <div className="rounded-lg bg-bg-panel border border-border-default p-3 text-center">
                  <div className="font-hud text-2xl text-teal-primary">{selectedReceipt.distance}</div>
                  <div className="text-[10px] text-text-secondary mt-0.5">飞行里程</div>
                </div>
                <div className="rounded-lg bg-bg-panel border border-border-default p-3 text-center">
                  <div className="font-hud text-2xl text-cyan-info">{selectedReceipt.maxAltitude}</div>
                  <div className="text-[10px] text-text-secondary mt-0.5">最大高度</div>
                </div>
                <div className="rounded-lg bg-bg-panel border border-border-default p-3 text-center">
                  <div className="font-hud text-2xl text-text-primary">{selectedReceipt.avgSpeed}</div>
                  <div className="text-[10px] text-text-secondary mt-0.5">平均速度</div>
                </div>
              </div>

              {/* Telemetry Charts */}
              <div className="space-y-3">
                <HUDCard title="飞行高度" icon={<Activity className="w-3.5 h-3.5" />}>
                  <div className="h-[120px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={receiptAltitudeData}>
                        <defs>
                          <linearGradient id="rAlt" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#00C9A7" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#00C9A7" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#4A5568" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 9, fill: "#4A5568" }} axisLine={false} tickLine={false} width={30} />
                        <Tooltip contentStyle={{ background: "#111820", border: "1px solid #1E2D3D", borderRadius: 6, fontSize: 11 }} />
                        <Area type="monotone" dataKey="h" stroke="#00C9A7" strokeWidth={1.5} fill="url(#rAlt)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </HUDCard>
                <HUDCard title="飞行速度" icon={<Zap className="w-3.5 h-3.5" />}>
                  <div className="h-[120px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={receiptAltitudeData}>
                        <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#4A5568" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 9, fill: "#4A5568" }} axisLine={false} tickLine={false} width={30} />
                        <Tooltip contentStyle={{ background: "#111820", border: "1px solid #1E2D3D", borderRadius: 6, fontSize: 11 }} />
                        <Line type="monotone" dataKey="s" stroke="#00D4FF" strokeWidth={1.5} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </HUDCard>
                <HUDCard title="电量消耗" icon={<Battery className="w-3.5 h-3.5" />}>
                  <div className="h-[120px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={receiptAltitudeData}>
                        <defs>
                          <linearGradient id="rBat" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#39FF14" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#39FF14" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#4A5568" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 9, fill: "#4A5568" }} axisLine={false} tickLine={false} width={30} />
                        <Tooltip contentStyle={{ background: "#111820", border: "1px solid #1E2D3D", borderRadius: 6, fontSize: 11 }} />
                        <Area type="monotone" dataKey="b" stroke="#39FF14" strokeWidth={1.5} fill="url(#rBat)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </HUDCard>
              </div>

              {/* Map Placeholder */}
              <HUDCard title="航线轨迹回放" icon={<Navigation className="w-3.5 h-3.5" />}>
                <div className="h-[200px] rounded-lg overflow-hidden relative">
                  <img
                    src="./map-placeholder.jpg"
                    alt="航线地图"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 video-scanline" />
                  <div className="absolute bottom-2 left-2 flex items-center gap-2">
                    <button className="w-8 h-8 rounded-full bg-teal-primary text-text-inverse flex items-center justify-center hover:bg-teal-primary/90 transition-colors">
                      <Play className="w-4 h-4" />
                    </button>
                    <div className="w-32 h-1.5 bg-bg-primary/80 rounded-full overflow-hidden">
                      <div className="w-1/3 h-full bg-teal-primary rounded-full" />
                    </div>
                  </div>
                </div>
              </HUDCard>

              {/* AI Detection Summary */}
              <div className="grid grid-cols-4 gap-3">
                <div className="rounded-lg bg-bg-panel border border-border-default p-3 text-center">
                  <div className="font-hud text-xl text-cyan-info">{selectedReceipt.aiDetections.people}</div>
                  <div className="text-[10px] text-text-secondary">人员</div>
                </div>
                <div className="rounded-lg bg-bg-panel border border-border-default p-3 text-center">
                  <div className="font-hud text-xl text-amber-alert">{selectedReceipt.aiDetections.vehicles}</div>
                  <div className="text-[10px] text-text-secondary">车辆</div>
                </div>
                <div className="rounded-lg bg-bg-panel border border-border-default p-3 text-center">
                  <div className="font-hud text-xl text-purple-400">{selectedReceipt.aiDetections.diseases}</div>
                  <div className="text-[10px] text-text-secondary">病害</div>
                </div>
                <div className="rounded-lg bg-bg-panel border border-border-default p-3 text-center">
                  <div className="font-hud text-xl text-red-danger">{selectedReceipt.aiDetections.violations}</div>
                  <div className="text-[10px] text-text-secondary">违规</div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                <button className="h-8 px-3 rounded-md bg-teal-primary text-text-inverse text-[11px] font-medium flex items-center gap-1.5 hover:bg-teal-primary/90 transition-colors">
                  <Download className="w-3 h-3" />
                  导出PDF报告
                </button>
                <button className="h-8 px-3 rounded-md bg-bg-surface border border-border-default text-text-primary text-[11px] flex items-center gap-1.5 hover:bg-bg-hover transition-colors">
                  <Printer className="w-3 h-3" />
                  打印
                </button>
                <button className="h-8 px-3 rounded-md bg-bg-surface border border-border-default text-text-primary text-[11px] flex items-center gap-1.5 hover:bg-bg-hover transition-colors">
                  <Share2 className="w-3 h-3" />
                  分享
                </button>
              </div>
            </motion.div>
          )}

          {/* ====== TAB 3: Reports ====== */}
          {activeTab === "reports" && (
            <motion.div
              key="reports"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="space-y-4"
            >
              {/* Templates */}
              <div>
                <h3 className="text-sm font-semibold text-text-primary mb-3">报告模板</h3>
                <div className="grid grid-cols-6 gap-3">
                  {REPORT_TEMPLATES.map((tmpl) => {
                    const iconMap = {
                      file: <FileText className="w-6 h-6 text-teal-primary" />,
                      alert: <AlertTriangle className="w-6 h-6 text-amber-alert" />,
                      clipboard: <ClipboardX className="w-6 h-6 text-red-danger" />,
                      cpu: <Cpu className="w-6 h-6 text-cyan-info" />,
                      pen: <PenLine className="w-6 h-6 text-purple-400" />,
                    };
                    return (
                      <button
                        key={tmpl.id}
                        onClick={() => setSelectedTemplateId(tmpl.id)}
                        className={cn(
                          "rounded-lg border p-4 flex flex-col items-center text-center gap-2 transition-all duration-150 hover:translate-y-[-4px] hover:shadow-lg",
                          selectedTemplateId === tmpl.id
                            ? "border-teal-primary bg-teal-primary/5"
                            : "border-border-default bg-bg-panel hover:border-border-hover"
                        )}
                      >
                        {iconMap[tmpl.icon]}
                        <span className="text-[11px] font-medium text-text-primary">{tmpl.name}</span>
                        <span className="text-[9px] text-text-muted leading-tight">{tmpl.description}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Report Generator */}
              {selectedTemplateId && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <HUDCard title="报告配置" icon={<Settings className="w-3.5 h-3.5" />}>
                    <div className="grid grid-cols-3 gap-4 mb-4">
                      <div>
                        <label className="text-[10px] text-text-secondary block mb-1">报告标题</label>
                        <input
                          type="text"
                          defaultValue="武黄高速测量类报告_20250115"
                          className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-text-secondary block mb-1">时间范围</label>
                        <input
                          type="text"
                          defaultValue="2025-01-15"
                          className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-text-secondary block mb-1">报告格式</label>
                        <select className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary">
                          <option>PDF</option>
                          <option>Word</option>
                          <option>HTML</option>
                        </select>
                      </div>
                    </div>
                    <div className="mb-4">
                      <label className="text-[10px] text-text-secondary block mb-1.5">包含内容</label>
                      <div className="flex items-center gap-4">
                        {["飞行统计", "AI检测", "大模型分析", "测量成果", "整改建议", "设备状态"].map((item) => (
                          <label key={item} className="flex items-center gap-1.5 text-[11px] text-text-secondary cursor-pointer">
                            <input type="checkbox" defaultChecked className="rounded border-border-default bg-bg-surface text-teal-primary focus:ring-teal-primary" />
                            {item}
                          </label>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleGenerateReport}
                        disabled={generatingReport}
                        className={cn(
                          "h-8 px-4 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors",
                          generatingReport
                            ? "bg-bg-surface text-text-muted cursor-not-allowed"
                            : "bg-teal-primary text-text-inverse hover:bg-teal-primary/90"
                        )}
                      >
                        {generatingReport ? (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            生成中...
                          </>
                        ) : (
                          <>
                            <FileText className="w-3 h-3" />
                            生成报告
                          </>
                        )}
                      </button>
                      {generatedReportName && !generatingReport && (
                        <motion.span
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          className="text-[11px] text-green-hud flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {generatedReportName} 已生成
                        </motion.span>
                      )}
                    </div>
                  </HUDCard>
                </motion.div>
              )}

              {/* Generated Reports List */}
              <div>
                <h3 className="text-sm font-semibold text-text-primary mb-3">已生成报告</h3>
                <div className="rounded-lg border border-border-default bg-bg-panel overflow-hidden">
                  <div className="grid grid-cols-[1fr_80px_120px_100px_60px_170px] gap-0 bg-bg-secondary px-3 py-2 text-[10px] font-medium text-text-muted border-b border-border-default">
                    <div>报告名</div>
                    <div>类型</div>
                    <div>时间范围</div>
                    <div>生成时间</div>
                    <div>大小</div>
                    <div className="text-center">操作</div>
                  </div>
                  {displayReports.map((report) => (
                    <div
                      key={report.id}
                      className="grid grid-cols-[1fr_80px_120px_100px_60px_170px] gap-0 px-3 py-2.5 border-b border-border-default/50 hover:bg-bg-hover transition-colors"
                    >
                      <div className="text-[11px] text-text-primary truncate self-center">{report.name}</div>
                      <div className="text-[10px] text-text-secondary self-center">{report.type}</div>
                      <div className="text-[10px] font-mono text-text-secondary self-center">{report.timeRange}</div>
                      <div className="text-[10px] font-mono text-text-secondary self-center">{report.generatedAt}</div>
                      <div className="text-[10px] font-mono text-text-secondary self-center">{report.size}</div>
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => setShowReportPreview(true)} className="p-1 rounded text-text-muted hover:text-cyan-info transition-colors">
                          <Eye className="w-3 h-3" />
                        </button>
                        <button className="p-1 rounded text-text-muted hover:text-teal-primary transition-colors">
                          <Download className="w-3 h-3" />
                        </button>
                        <button className="px-2 py-1 rounded bg-teal-primary/10 text-teal-primary text-[10px] hover:bg-teal-primary/20 transition-colors flex items-center gap-1">
                          <Share2 className="w-3 h-3" />
                          推送
                        </button>
                        <button className="p-1 rounded text-text-muted hover:text-red-danger transition-colors">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* ====== TAB 4: Schedule ====== */}
          {activeTab === "schedule" && (
            <motion.div
              key="schedule"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="space-y-3"
            >
              {/* Calendar Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setCalendarDate(subMonths(calendarDate, 1))}
                    className="w-7 h-7 rounded-md bg-bg-surface border border-border-default flex items-center justify-center text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-semibold text-text-primary font-hud">
                    {format(calendarDate, "yyyy年M月")}
                  </span>
                  <button
                    onClick={() => setCalendarDate(addMonths(calendarDate, 1))}
                    className="w-7 h-7 rounded-md bg-bg-surface border border-border-default flex items-center justify-center text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-bg-surface rounded-md border border-border-default overflow-hidden">
                    {(["month", "week"] as const).map((v) => (
                      <button
                        key={v}
                        onClick={() => setCalendarView(v)}
                        className={cn(
                          "px-2.5 py-1 text-[10px] transition-colors",
                          calendarView === v ? "bg-teal-primary/10 text-teal-primary" : "text-text-secondary hover:text-text-primary"
                        )}
                      >
                        {v === "month" ? "月" : "周"}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => setShowPlanModal(true)}
                    className="h-7 px-3 rounded-md bg-teal-primary text-text-inverse text-[11px] font-medium flex items-center gap-1 hover:bg-teal-primary/90 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    新建计划
                  </button>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1">
                {weekDays.map((d) => (
                  <div key={d} className="text-center text-[10px] font-medium text-text-muted py-1">
                    星期{d}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((day, idx) => {
                  const isCurrentMonth = isSameMonth(day, calendarDate);
                  const isToday = isSameDay(day, new Date(2025, 0, 15));
                  const dayEvents = getEventsForDate(day);
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "min-h-[80px] rounded-lg border p-1.5 transition-colors",
                        isCurrentMonth ? "bg-bg-panel border-border-default" : "bg-bg-primary/50 border-border-default/30",
                        isToday && "border-teal-primary"
                      )}
                    >
                      <div className={cn(
                        "text-[12px] font-hud mb-1",
                        isCurrentMonth ? (isToday ? "text-teal-primary font-bold" : "text-text-primary") : "text-text-muted"
                      )}>
                        {format(day, "d")}
                      </div>
                      <div className="space-y-0.5">
                        {dayEvents.map((ev) => {
                          const tc = planTypeConfig[ev.type];
                          return (
                            <div
                              key={ev.id}
                              className={cn(
                                "text-[9px] px-1 py-0.5 rounded border-l-2 truncate cursor-pointer hover:brightness-110 transition-all",
                                tc.bg, tc.color
                              )}
                              title={`${ev.title} ${ev.startTime}-${ev.endTime}`}
                            >
                              {ev.startTime} {ev.title}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex items-center gap-4 pt-2 border-t border-border-default">
                <span className="text-[10px] text-text-muted">图例:</span>
                {Object.entries(planTypeConfig).map(([key, cfg]) => (
                  <span key={key} className="flex items-center gap-1 text-[10px]">
                    <span className={cn("w-2 h-2 rounded-full", cfg.color.replace("text-", "bg-") )} />
                    <span className="text-text-secondary">{cfg.label}</span>
                  </span>
                ))}
              </div>

              {/* Today's Events */}
              <div className="pt-2">
                <h3 className="text-sm font-semibold text-text-primary mb-2">今日计划</h3>
                <div className="space-y-1.5">
                  {events.filter((e) => isSameDay(e.date, new Date(2025, 0, 15))).map((ev) => {
                    const tc = planTypeConfig[ev.type];
                    const sc = planStatusConfig[ev.status];
                    return (
                      <div key={ev.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-bg-panel border border-border-default hover:border-border-hover transition-colors">
                        <div className="flex items-center gap-3">
                          <span className={cn("w-1 h-6 rounded-full", tc.color.replace("text-", "bg-") )} />
                          <div>
                            <div className="text-[11px] font-medium text-text-primary">{ev.title}</div>
                            <div className="text-[9px] text-text-muted">
                              {ev.startTime}-{ev.endTime} | {ev.device} | {ev.route}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="flex items-center gap-1 text-[10px]">
                            <span className={cn("w-1.5 h-1.5 rounded-full", sc.dot)} />
                            <span className="text-text-secondary">{sc.label}</span>
                          </span>
                          <button className="p-1 rounded text-text-muted hover:text-cyan-info transition-colors">
                            <Eye className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Event Detail Drawer (right side) ── */}
      <AnimatePresence>
        {selectedLogId && selectedLog && (
          <motion.div
            initial={{ x: 400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 400, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed top-11 right-0 bottom-0 w-[400px] bg-bg-panel border-l border-border-default z-40 flex flex-col"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border-default">
              <div className="flex items-center gap-2">
                <span className={cn(
                  "text-[9px] px-1.5 py-0.5 rounded font-semibold",
                  levelConfig[selectedLog.level].bg,
                  levelConfig[selectedLog.level].color
                )}>
                  {selectedLog.level}
                </span>
                <span className="text-sm font-semibold text-text-primary truncate">{selectedLog.event}</span>
              </div>
              <button
                onClick={() => setSelectedLogId(null)}
                className="p-1 rounded text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div>
                <div className="text-[10px] text-text-muted mb-1">完整时间</div>
                <div className="text-[12px] font-mono text-text-primary">
                  {format(new Date(selectedLog.timestamp), "yyyy-MM-dd HH:mm:ss")}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-bg-surface p-3">
                  <div className="text-[10px] text-text-muted mb-1">模块</div>
                  <div className="text-[12px] text-text-primary">{selectedLog.module}</div>
                </div>
                <div className="rounded-lg bg-bg-surface p-3">
                  <div className="text-[10px] text-text-muted mb-1">设备</div>
                  <div className="text-[12px] text-text-primary">{selectedLog.device}</div>
                </div>
              </div>

              <div>
                <div className="text-[10px] text-text-muted mb-1">事件消息</div>
                <div className="text-[12px] text-text-primary">{selectedLog.message}</div>
              </div>

              {selectedLog.location && (
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-cyan-info" />
                  <span className="text-[11px] font-mono text-cyan-info">{selectedLog.location}</span>
                </div>
              )}

              <div>
                <div className="text-[10px] text-text-muted mb-1">详细数据</div>
                <pre className="rounded-lg bg-bg-surface p-3 text-[10px] font-mono text-text-secondary overflow-x-auto">
{JSON.stringify({
  event: selectedLog.event,
  device: selectedLog.device,
  timestamp: selectedLog.timestamp,
  location: selectedLog.location ? { lat: 30.59396, lon: 114.38508 } : null,
  level: selectedLog.level,
  module: selectedLog.module,
  status: "success",
}, null, 2)}
                </pre>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button className="h-8 px-3 rounded-md bg-teal-primary/10 text-teal-primary text-[11px] font-medium flex items-center gap-1 hover:bg-teal-primary/20 transition-colors">
                  <CheckCircle2 className="w-3 h-3" />
                  标记已读
                </button>
                <button className="h-8 px-3 rounded-md bg-bg-surface border border-border-default text-text-primary text-[11px] flex items-center gap-1 hover:bg-bg-hover transition-colors">
                  <Wrench className="w-3 h-3" />
                  生成报告
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Report Preview Modal ── */}
      <AnimatePresence>
        {showReportPreview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center"
            onClick={() => setShowReportPreview(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="w-[600px] max-h-[80vh] bg-bg-panel rounded-lg border border-border-default shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-border-default">
                <span className="text-sm font-semibold text-text-primary">报告预览</span>
                <button
                  onClick={() => setShowReportPreview(false)}
                  className="p-1 rounded text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="text-center mb-6">
                  <h2 className="text-xl font-bold text-text-primary">武黄高速测量类报告</h2>
                  <p className="text-[12px] text-text-secondary mt-1">报告日期: 2025年1月15日</p>
                </div>
                <div className="h-px bg-border-default" />
                <div>
                  <h3 className="text-sm font-semibold text-text-primary mb-2">一、飞行概况</h3>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    今日共执行飞行任务3次，累计飞行时长60分钟，飞行里程25.5公里。
                    所有任务均按计划完成，未发现重大异常。
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary mb-2">二、AI检测结果</h3>
                  <div className="grid grid-cols-4 gap-2">
                    <div className="rounded-lg bg-bg-surface p-2 text-center">
                      <div className="font-hud text-lg text-cyan-info">12</div>
                      <div className="text-[9px] text-text-secondary">人员</div>
                    </div>
                    <div className="rounded-lg bg-bg-surface p-2 text-center">
                      <div className="font-hud text-lg text-amber-alert">12</div>
                      <div className="text-[9px] text-text-secondary">车辆</div>
                    </div>
                    <div className="rounded-lg bg-bg-surface p-2 text-center">
                      <div className="font-hud text-lg text-purple-400">5</div>
                      <div className="text-[9px] text-text-secondary">病害</div>
                    </div>
                    <div className="rounded-lg bg-bg-surface p-2 text-center">
                      <div className="font-hud text-lg text-red-danger">4</div>
                      <div className="text-[9px] text-text-secondary">违规</div>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary mb-2">三、测量与质量问题详情</h3>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    大模型分析共发现路面裂缝3处，坑槽2处。主要分布于K15+200至K16+500路段。
                    建议安排维修班组进行修复。
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary mb-2">四、设备状态</h3>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    所有设备运行正常。主无人机-01电量67%，主无人机-02电量92%。
                    机场-01运行正常，机场-02出现舱门关闭超时告警，已记录待处理。
                  </p>
                </div>
              </div>
              <div className="px-4 py-3 border-t border-border-default flex items-center justify-end gap-2">
                <button
                  onClick={() => setShowReportPreview(false)}
                  className="h-8 px-4 rounded-md bg-bg-surface border border-border-default text-text-primary text-[11px] hover:bg-bg-hover transition-colors"
                >
                  关闭
                </button>
                <button className="h-8 px-4 rounded-md bg-teal-primary text-text-inverse text-[11px] font-medium flex items-center gap-1.5 hover:bg-teal-primary/90 transition-colors">
                  <Download className="w-3 h-3" />
                  下载报告
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Create Plan Modal ── */}
      <AnimatePresence>
        {showPlanModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center"
            onClick={() => setShowPlanModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="w-[480px] bg-bg-panel rounded-lg border border-border-default shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-border-default">
                <span className="text-sm font-semibold text-text-primary">新建飞行计划</span>
                <button
                  onClick={() => setShowPlanModal(false)}
                  className="p-1 rounded text-text-muted hover:text-text-primary transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <label className="text-[10px] text-text-secondary block mb-1">计划名称 *</label>
                  <input
                    type="text"
                    value={planForm.title}
                    onChange={(e) => setPlanForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="输入计划名称"
                    className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-teal-primary"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-text-secondary block mb-1">日期 *</label>
                    <input
                      type="date"
                      value={planForm.date}
                      onChange={(e) => setPlanForm((p) => ({ ...p, date: e.target.value }))}
                      className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-text-secondary block mb-1">重复</label>
                    <select
                      value={planForm.repeat}
                      onChange={(e) => setPlanForm((p) => ({ ...p, repeat: e.target.value }))}
                      className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                    >
                      <option>不重复</option>
                      <option>每天</option>
                      <option>每周</option>
                      <option>每月</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-text-secondary block mb-1">开始时间 *</label>
                    <input
                      type="time"
                      value={planForm.startTime}
                      onChange={(e) => setPlanForm((p) => ({ ...p, startTime: e.target.value }))}
                      className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-text-secondary block mb-1">结束时间 *</label>
                    <input
                      type="time"
                      value={planForm.endTime}
                      onChange={(e) => setPlanForm((p) => ({ ...p, endTime: e.target.value }))}
                      className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-text-secondary block mb-1">执行设备 *</label>
                    <select
                      value={planForm.device}
                      onChange={(e) => setPlanForm((p) => ({ ...p, device: e.target.value }))}
                      className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                    >
                      {planDeviceOptions.map((device) => (
                        <option key={device}>{device}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-text-secondary block mb-1">航线 *</label>
                    <select
                      value={planForm.route}
                      onChange={(e) => setPlanForm((p) => ({ ...p, route: e.target.value }))}
                      className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                    >
                      {planRouteOptions.map((route) => (
                        <option key={route}>{route}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-text-secondary block mb-1.5">算法类别</label>
                  <div className="grid grid-cols-3 gap-2">
                    {algorithmOptions.map((algorithm) => (
                      <label
                        key={algorithm}
                        className="flex items-center gap-1.5 rounded-md border border-border-default bg-bg-surface px-2 py-1.5 text-[10px] text-text-secondary cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={planForm.algorithms.includes(algorithm)}
                          onChange={(e) =>
                            setPlanForm((p) => ({
                              ...p,
                              algorithms: e.target.checked
                                ? [...p.algorithms, algorithm]
                                : p.algorithms.filter((item) => item !== algorithm),
                            }))
                          }
                          className="accent-teal-primary"
                        />
                        <span>{algorithm}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-text-secondary block mb-1">优先级</label>
                  <select
                    value={planForm.priority}
                    onChange={(e) => setPlanForm((p) => ({ ...p, priority: e.target.value }))}
                    className="w-full h-8 px-2 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary focus:outline-none focus:border-teal-primary"
                  >
                    <option>普通</option>
                    <option>紧急</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-text-secondary block mb-1">备注</label>
                  <textarea
                    value={planForm.note}
                    onChange={(e) => setPlanForm((p) => ({ ...p, note: e.target.value }))}
                    placeholder="输入备注信息..."
                    rows={2}
                    className="w-full px-2 py-1 rounded-md bg-bg-surface border border-border-default text-[11px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-teal-primary resize-none"
                  />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-border-default flex items-center justify-end gap-2">
                <button
                  onClick={() => setShowPlanModal(false)}
                  className="h-8 px-4 rounded-md bg-bg-surface border border-border-default text-text-primary text-[11px] hover:bg-bg-hover transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSavePlan}
                  disabled={!planForm.title}
                  className={cn(
                    "h-8 px-4 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors",
                    !planForm.title ? "bg-bg-surface text-text-muted cursor-not-allowed" : "bg-teal-primary text-text-inverse hover:bg-teal-primary/90"
                  )}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  保存
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
}
