import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  Box,
  CalendarDays,
  ChevronDown,
  Database,
  FileSearch,
  FileText,
  Grid3X3,
  Image,
  LayoutDashboard,
  LogOut,
  Map,
  Plane,
  Route,
  Settings,
  Shield,
  UserRound,
  Users,
  Video,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { canAccessRoute } from "@/core/permission";
import { useAuthSession } from "./AuthSessionContext";

const navLinks = [
  { path: "/", label: "态势感知", icon: <LayoutDashboard className="w-4 h-4" /> },
  { path: "/flight", label: "飞行控制", icon: <Plane className="w-4 h-4" /> },
  { path: "/mission", label: "航线", icon: <Route className="w-4 h-4" /> },
  { path: "/plans", label: "巡检任务", icon: <CalendarDays className="w-4 h-4" /> },
  { path: "/project", label: "地图", icon: <Map className="w-4 h-4" /> },
  { path: "/media", label: "媒体库", icon: <Image className="w-4 h-4" /> },
  { path: "/metering", label: "模型库", icon: <Box className="w-4 h-4" /> },
  { path: "/monitor", label: "人工研判", icon: <FileSearch className="w-4 h-4" /> },
  { path: "/reports", label: "分析报告", icon: <FileText className="w-4 h-4" /> },
  { path: "/device", label: "设备管理", icon: <Wrench className="w-4 h-4" /> },
  { path: "/permission", label: "人员管理", icon: <Users className="w-4 h-4" /> },
];

const navGroups = [
  { title: "态势感知", desc: "进入当前项目态势大屏", paths: ["/"] },
  { title: "飞行控制", desc: "航线、巡检任务、地图", paths: ["/mission", "/plans", "/project"] },
  { title: "数据资源", desc: "媒体库、模型库", paths: ["/media", "/metering"] },
  { title: "业务分析", desc: "人工研判、分析报告", paths: ["/monitor", "/reports"] },
  { title: "权限管理", desc: "设备管理、人员管理", paths: ["/device", "/permission"] },
];

interface NavbarProps {
  className?: string;
}

export default function Navbar({ className }: NavbarProps) {
  const location = useLocation();
  const { logout, permission, username } = useAuthSession();
  const [time, setTime] = useState(new Date());
  const [menuOpen, setMenuOpen] = useState(false);

  const visibleNavLinks = useMemo(
    () => navLinks.filter((link) => canAccessRoute(link.path, permission)),
    [permission]
  );
  const groupedNavLinks = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          links: group.paths
            .map((path) => visibleNavLinks.find((link) => link.path === path))
            .filter((link): link is (typeof visibleNavLinks)[number] => Boolean(link)),
        }))
        .filter((group) => group.links.length > 0),
    [visibleNavLinks]
  );

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const formatTime = (d: Date) => {
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  const formatUTC = (d: Date) => {
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `UTC ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  };

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 h-11 z-50",
        "bg-bg-primary/95 backdrop-blur-sm border-b border-border-default",
        "flex items-center justify-between px-4",
        className
      )}
    >
      <Link
        to="/"
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-sm font-semibold tracking-wide text-text-primary whitespace-nowrap"
      >
        无人机数智巡检平台
      </Link>

      <div className="ml-auto flex items-center gap-3 shrink-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            className="flex h-8 items-center gap-1.5 rounded-md border border-border-default bg-bg-surface px-2.5 text-xs font-medium text-text-primary hover:bg-bg-hover"
          >
            <Grid3X3 className="h-4 w-4 text-teal-primary" />
            <span className="hidden sm:inline">功能入口</span>
            <ChevronDown className={`h-3.5 w-3.5 text-text-muted transition-transform ${menuOpen ? "rotate-180" : ""}`} />
          </button>

          {menuOpen && (
            <div className="fixed inset-0 top-11 z-40">
              <button
                type="button"
                aria-label="关闭功能入口"
                onClick={() => setMenuOpen(false)}
                className="absolute inset-0 bg-bg-primary/75 backdrop-blur-sm"
              />
              <div className="absolute right-4 top-3 z-50 w-[620px] max-w-[calc(100vw-2rem)] rounded-lg border border-border-default bg-bg-panel p-3 shadow-2xl shadow-black/60">
                <div className="mb-2 flex items-center justify-between gap-3 px-1">
                  <div>
                    <div className="text-sm font-semibold text-text-primary">功能入口</div>
                    <div className="mt-0.5 text-[10px] text-text-muted">按态势、飞控、数据、业务、权限切换工作台</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    className="rounded-md px-2 py-1 text-xs text-text-muted hover:bg-bg-surface hover:text-text-primary"
                  >
                    关闭
                  </button>
                </div>
                <div className="columns-1 gap-2 sm:columns-2">
                  {groupedNavLinks.map((group) => (
                    <div key={group.title} className="mb-2 inline-block w-full break-inside-avoid rounded-md border border-border-default bg-bg-surface/60 p-2 align-top">
                      <div className="mb-2 flex items-center gap-2">
                        <Database className="h-3.5 w-3.5 text-teal-primary" />
                        <div>
                          <div className="text-xs font-medium text-text-primary">{group.title}</div>
                          <div className="mt-0.5 text-[10px] text-text-muted">{group.desc}</div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-1">
                        {group.links.map((link) => (
                          <Link
                            key={link.path}
                            to={link.path}
                            className={cn(
                              "flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors",
                              location.pathname === link.path
                                ? "border-teal-primary/40 bg-teal-primary/10 text-teal-primary"
                                : "border-border-default bg-bg-panel text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                            )}
                          >
                            {link.icon}
                            <span className="truncate">{link.label}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col items-end">
          <span className="font-hud text-sm text-text-primary leading-none tabular-nums">
            {formatTime(time)}
          </span>
          <span className="text-[9px] text-text-muted leading-none mt-0.5">
            {formatUTC(time)}
          </span>
        </div>

        <Link
          to="/permission"
          title="系统设置"
          className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-surface transition-colors"
        >
          <Settings className="w-4 h-4" />
        </Link>

        <Link
          to="/permission"
          title="账号与权限设置"
          className="hidden sm:flex items-center gap-2 rounded-md border border-border-default bg-bg-surface/50 px-2 py-1 transition-colors hover:bg-bg-hover hover:text-text-primary"
        >
          <UserRound className="w-3.5 h-3.5 text-teal-primary" />
          <div className="leading-none">
            <div className="text-[10px] font-medium text-text-primary">{username || "未登录"}</div>
            <div className="mt-0.5 text-[9px] text-text-muted">{permission.levelName}</div>
          </div>
        </Link>

        <button
          type="button"
          title="退出登录"
          onClick={logout}
          className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-surface transition-colors"
        >
          <LogOut className="w-4 h-4" />
        </button>

        <div className="relative sm:hidden">
          <div className="w-7 h-7 rounded-full bg-teal-primary/20 flex items-center justify-center border border-teal-primary/30">
            <span className="text-[10px] font-medium text-teal-primary">
              {(username || "U").slice(0, 1).toUpperCase()}
            </span>
          </div>
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-green-hud border-2 border-bg-primary" />
        </div>
      </div>
    </header>
  );
}
