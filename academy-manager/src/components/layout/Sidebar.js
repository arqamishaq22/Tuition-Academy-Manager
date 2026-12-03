"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  BookOpen,
  CalendarCheck,
  Wallet,
  Award,
  BarChart3,
  Megaphone,
  MessageCircle,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";

// Clean, modern navigation links
export const navItems = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Students", href: "/students", icon: Users },
  { label: "Classes", href: "/classes", icon: BookOpen },
  { label: "Attendance", href: "/attendance", icon: CalendarCheck },
  { label: "Fees", href: "/fees", icon: Wallet },
  { label: "Results", href: "/results", icon: Award },
  { label: "Notices", href: "/notices", icon: Megaphone },
  { label: "Reminders", href: "/reminders", icon: MessageCircle },
  { label: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Settings", href: "/settings", icon: Settings },
];

// Stagger animation container for sidebar items
const navListVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.02,
      delayChildren: 0.04,
    },
  },
};

const navItemVariants = {
  hidden: { opacity: 0, x: -6 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.18, ease: "easeOut" },
  },
};

export function Sidebar({
  isCollapsed = false,
  onToggleCollapse,
  isMobileDrawer = false,
  onCloseMobileDrawer,
  className,
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { academy, logout, user } = useAuth();

  const filteredNavItems = navItems.filter((item) => {
    if (user?.role === "teacher") {
      if (["/fees", "/settings", "/reports", "/team", "/reminders"].includes(item.href)) {
        return false;
      }
    }
    return true;
  });

  const academyInitials = academy?.name
    ? academy.name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 3)
      .toUpperCase()
    : "BFA";

  return (
    <aside
      className={cn(
        "flex h-full flex-col select-none transition-[width] duration-300 ease-in-out",
        // Smooth vertical scroll without squishing or cutting off child elements
        "overflow-y-auto overflow-x-hidden",
        "[scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.2)_transparent]",
        "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-white/30",
        // Deep royal navy theme matching the university portal look in both light & dark mode
        "bg-gradient-to-b from-[#0F1E36] via-[#13233F] to-[#0A1526] text-white",
        "border-r border-[#1E3A5F]/70 shadow-2xl",
        "dark:from-[#070D19] dark:via-[#0B1324] dark:to-[#050912] dark:border-slate-800/80",
        isCollapsed ? "w-20" : "w-64",
        className
      )}
    >
      {/* 1. Top Header: Institution Emblem & Branding */}
      <div
        className={cn(
          "relative shrink-0 border-b border-white/10 dark:border-white/5",
          isCollapsed ? "px-2 py-2.5" : "p-3"
        )}
      >
        {/* Collapse/Expand Toggle Button (visible on desktop) */}
        {!isMobileDrawer && onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className={cn(
              "hidden lg:flex absolute top-2 right-2 z-20 h-6 w-6 items-center justify-center rounded-lg",
              "border border-white/15 bg-white/10 text-blue-200 hover:bg-white/20 hover:text-white cursor-pointer transition-all",
              isCollapsed && "right-1"
            )}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {/* Logo Header Container */}
        <Link
          href="/dashboard"
          onClick={isMobileDrawer ? onCloseMobileDrawer : undefined}
          className="group block"
        >
          {isCollapsed ? (
            // Collapsed Mode: Framed Emblem Centered
            <div className="flex flex-col items-center justify-center">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border-2 border-amber-400/50 bg-gradient-to-b from-[#182C4E] to-[#0D182B] shadow-md shadow-black/40 transition-transform duration-300 group-hover:scale-105 group-hover:border-amber-300">
                <GraduationCap className="h-5 w-5 text-amber-400 drop-shadow-sm" />
                <span className="absolute -bottom-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-[#0F1E36]">
                  <span className="h-1 w-1 rounded-full bg-white" />
                </span>
              </div>
            </div>
          ) : (
            // Expanded Mode: Emblem Shield Box at Top + Text & Subtitle Underneath
            <div className="flex flex-col items-center text-center">
              {/* 1. Distinct Framed Institution Crest Box */}
              <div className="relative flex flex-col items-center justify-center rounded-xl border-2 border-amber-400/50 bg-gradient-to-b from-[#182C4E] via-[#14243F] to-[#0D182B] px-3.5 py-1.5 shadow-md shadow-black/30 transition-transform duration-300 group-hover:scale-[1.02] group-hover:border-amber-300">
                <div className="flex items-center space-x-1.5">
                  <GraduationCap className="h-4.5 w-4.5 text-amber-400 drop-shadow-md" />
                  <span className="font-heading text-[11px] font-black tracking-widest text-amber-300 uppercase">
                    ACADEMY
                  </span>
                </div>
                <span className="text-[8px] font-bold tracking-wider text-blue-200/90 uppercase">
                  MANAGEMENT PORTAL
                </span>
                {/* Subtle active glow dot */}
                <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 ring-2 ring-[#0F1E36]" />
                </span>
              </div>

              {/* 2. Primary Title & Subtitle Below the Logo Box */}
              <div className="mt-1.5 w-full">
                <span className="font-heading text-sm font-extrabold tracking-tight text-white block truncate drop-shadow-xs">
                  {academy?.name || "Academy Manager"}
                </span>
                <span className="text-[10px] text-blue-200/80 font-medium block truncate">
                  Tuition Center SaaS • Cloud PK
                </span>

                {/* 3. Institutional Micro-links banner */}
                <div className="mt-1.5 pt-1 border-t border-white/10 flex items-center justify-center space-x-1.5 text-[8px] font-semibold text-cyan-300/80 uppercase tracking-wider">
                  <span>LMS</span>
                  <span className="text-white/30">•</span>
                  <span>OPAC</span>
                  <span className="text-white/30">•</span>
                  <span>DIGITAL PORTAL</span>
                </div>
              </div>
            </div>
          )}
        </Link>
      </div>

      {/* 2. Middle Navigation Section (Natural height, no shrinking) */}
      <div className="shrink-0">
        {/* Section Label */}
        {!isCollapsed && (
          <div className="px-3.5 pt-2 pb-0.5 text-[9.5px] font-bold tracking-widest text-blue-300/60 uppercase">
            Navigation Menu
          </div>
        )}

        {/* Navigation Items (All 7 links rendered in order with ample space) */}
        <motion.nav
          variants={navListVariants}
          initial="hidden"
          animate="visible"
          className="space-y-0.5 px-2 py-1"
        >
          {filteredNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;

            return (
              <motion.div key={item.href} variants={navItemVariants}>
                <Link
                  href={item.href}
                  onClick={isMobileDrawer ? onCloseMobileDrawer : undefined}
                  title={isCollapsed ? item.label : undefined}
                  className={cn(
                    "group flex items-center rounded-xl px-3 py-2 text-xs font-medium transition-all duration-150 select-none",
                    isCollapsed ? "justify-center px-2" : "gap-3",
                    isActive
                      ? "bg-primary-600 text-white font-semibold shadow-xs"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      isActive
                        ? "text-white"
                        : "text-slate-400 group-hover:text-white"
                    )}
                  />

                  {/* Nav Item Label */}
                  {!isCollapsed && (
                    <span className="truncate">
                      {item.label}
                    </span>
                  )}
                </Link>
              </motion.div>
            );
          })}
        </motion.nav>
      </div>

      {/* 3. Bottom Footer Section: Academy Card & Logout (mt-auto ensures bottom alignment without overlap) */}
      <div className="mt-auto shrink-0 p-2.5 border-t border-white/10 dark:border-white/5 bg-black/20">
        {!isCollapsed ? (
          <div className="space-y-1.5">
            {/* Academy Summary Card */}
            <div className="rounded-xl border border-white/10 bg-white/5 p-2 backdrop-blur-sm shadow-inner">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[11px] font-bold text-white truncate max-w-[120px]">
                  {academy?.name || "Tuition Academy"}
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/30 shrink-0">
                  {academy?.plan ? academy.plan.replace("_", " ") : "Standard"}
                </span>
              </div>
              <p className="text-[10px] text-blue-200/70 truncate flex items-center space-x-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 inline-block" />
                <span>{academy?.city || "Pakistan"} Campus • PK</span>
              </p>
            </div>

            {/* Logout Button */}
            <button
              onClick={logout}
              className="flex w-full items-center space-x-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/20 border border-transparent hover:border-rose-500/30 transition-all cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>Log Out</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-1.5 py-0.5">
            {/* Collapsed Tooltip Icon for Plan */}
            <div
              className="h-7 w-7 rounded-lg bg-amber-400/20 border border-amber-400/30 flex items-center justify-center text-amber-300 text-[9px] font-bold"
              title={`${academy?.name || "Academy"} (${academy?.plan || "Standard"})`}
            >
              {academyInitials}
            </div>

            {/* Collapsed Logout Icon */}
            <button
              onClick={logout}
              className="h-7 w-7 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/20 flex items-center justify-center transition-colors cursor-pointer"
              title="Log Out"
              aria-label="Log Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;