"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Users,
  CalendarCheck,
  Wallet,
  AlertCircle,
  UserPlus,
  ArrowUpRight,
  ArrowDownRight,
  MessageCircle,
  Award,
  Clock,
  TrendingUp,
  School,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  Trophy,
  BookOpen,
  GraduationCap,
  Laptop,
  Smartphone,
  BarChart3,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { useTheme } from "@/components/ThemeProvider";

import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useApi } from "@/hooks/useApi";
import { dashboardService } from "@/services/dashboardService";
import { reminderService } from "@/services/reminderService";

// Number counting animation component
function AnimatedCounter({ end = 0, prefix = "", suffix = "", duration = 800 }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const steps = 25;
    const stepDuration = duration / steps;
    const target = Number(end) || 0;
    const increment = target / steps;
    let current = 0;

    const timer = setInterval(() => {
      current += increment;
      if (current >= target) {
        setCount(target);
        clearInterval(timer);
      } else {
        setCount(Math.floor(current));
      }
    }, stepDuration);

    return () => clearInterval(timer);
  }, [end, duration]);

  const formatted =
    end >= 1000
      ? new Intl.NumberFormat("en-PK").format(count)
      : count.toString();

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

// Time-aware greeting & date calculation helper
function getGreetingAndDate() {
  if (typeof window === "undefined") {
    return { greeting: "Good morning", todayFormatted: "Today" };
  }
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const todayFormatted = new Intl.DateTimeFormat("en-PK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  return { greeting, todayFormatted };
}

const ROLE_BADGE_MAP = {
  owner: {
    label: "Owner",
    className: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  },
  staff: {
    label: "Staff",
    className: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
  },
  teacher: {
    label: "Teacher",
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  parent: {
    label: "Parent",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
};

function formatRelativeTime(dateString) {
  if (!dateString) return "recently";
  const date = new Date(dateString);
  const now = new Date();
  const diffSec = Math.floor((now - date) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? "" : "s"} ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
  return date.toLocaleDateString("en-PK", { month: "short", day: "numeric" });
}

// Custom Recharts Area Chart Tooltip
function CustomAreaTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-800 dark:bg-[#131A2E] text-xs space-y-1">
        <p className="font-heading font-bold text-slate-800 dark:text-slate-100">
          {label}
        </p>
        <p className="text-blue-600 dark:text-blue-400 font-bold">
          Collected: Rs. {new Intl.NumberFormat("en-PK").format(payload[0].value)}
        </p>
        {payload[1] && (
          <p className="text-slate-400">
            Expected: Rs. {new Intl.NumberFormat("en-PK").format(payload[1].value)}
          </p>
        )}
      </div>
    );
  }
  return null;
}

export default function DashboardPage() {
  const { user, academy, loading: authLoading } = useAuth();
  const toast = useToast();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const canViewDashboard = !authLoading && Boolean(user) && user.role !== "parent";
  const isTeacher = user?.role === "teacher";
  const canViewFinance = !authLoading && (user?.role === "owner" || user?.role === "staff");
  const isOwner = !authLoading && user?.role === "owner";

  const [timeFilter, setTimeFilter] = useState("last_6");
  const [{ greeting, todayFormatted }] = useState(getGreetingAndDate);
  const [remindingFeeId, setRemindingFeeId] = useState(null);

  // Months count for fees trend
  const monthsParam = timeFilter === "last_3" ? 3 : timeFilter === "year" ? 12 : 6;

  // 1. Fetch Dashboard Overview
  const {
    data: overview,
    loading: overviewLoading,
    error: overviewError,
    refetch: refetchOverview,
  } = useApi(canViewDashboard ? "dashboard/overview" : null, () => dashboardService.getOverview());

  // 2. Fetch Fees Trend (Owner / Staff only)
  const {
    data: feesTrend,
    loading: trendLoading,
    error: trendError,
    refetch: refetchTrend,
  } = useApi(canViewFinance ? `dashboard/fees-trend-${monthsParam}` : null, () =>
    dashboardService.getFeesTrend(monthsParam)
  );

  // 3. Fetch Fee Status (Owner / Staff only)
  const {
    data: feeStatus,
    loading: statusLoading,
    error: statusError,
    refetch: refetchStatus,
  } = useApi(canViewFinance ? "dashboard/fee-status" : null, () => dashboardService.getFeeStatus());

  // 4. Fetch Weekly Attendance
  const {
    data: weeklyAttendance,
    loading: attendanceLoading,
    error: attendanceError,
    refetch: refetchAttendance,
  } = useApi(canViewDashboard ? "dashboard/attendance-weekly" : null, () =>
    dashboardService.getWeeklyAttendance()
  );

  // 5. Fetch Fees Due (Owner / Staff only)
  const {
    data: feesDue,
    loading: feesDueLoading,
    error: feesDueError,
    refetch: refetchFeesDue,
  } = useApi(canViewFinance ? "dashboard/fees-due" : null, () => dashboardService.getFeesDue(7));

  // 6. Fetch Recent Activity (backend scopes by role)
  const {
    data: recentActivity,
    loading: activityLoading,
    error: activityError,
    refetch: refetchActivity,
  } = useApi(canViewDashboard ? "dashboard/recent-activity" : null, () =>
    dashboardService.getRecentActivity(10)
  );

  // 7. Fetch Top Classes
  const {
    data: topClasses,
    loading: topClassesLoading,
    error: topClassesError,
    refetch: refetchTopClasses,
  } = useApi(canViewDashboard ? "dashboard/top-classes" : null, () =>
    dashboardService.getTopClasses()
  );

  // 8. Fetch Recent Logins (Owner Only)
  const {
    data: loginActivityData,
    loading: loginActivityLoading,
    refetch: refetchLoginActivity,
  } = useApi(isOwner ? "dashboard/login-activity-preview" : null, () =>
    dashboardService.getLoginActivity({ limit: 5 })
  );

  const isLoading = (authLoading || overviewLoading) && !overview;

  const handleRefetchAll = () => {
    refetchOverview();
    if (canViewFinance) {
      refetchTrend?.();
      refetchStatus?.();
      refetchFeesDue?.();
    }
    refetchAttendance();
    refetchActivity();
    refetchTopClasses();
    if (isOwner) refetchLoginActivity();
    toast.info("Dashboard data refreshed.");
  };

  // WhatsApp Fee Reminder Action
  const handleRemind = async (feeItem) => {
    try {
      setRemindingFeeId(feeItem.feeId || feeItem.id);
      const res = await reminderService.previewFees({
        feeIds: [feeItem.feeId || feeItem.id],
      });

      const preview = res.data?.[0];
      if (preview?.waLink) {
        window.open(preview.waLink, "_blank");
        toast.success(`WhatsApp reminder link opened for ${feeItem.studentName}`);
      } else {
        toast.info("WhatsApp notice link generated.");
      }
    } catch (err) {
      toast.error(err.message || "Failed to generate reminder link");
    } finally {
      setRemindingFeeId(null);
    }
  };

  // Prepare Fee Status Donut Data from backend array: [{ status, label, count, amount }]
  const statusItems = Array.isArray(feeStatus) ? feeStatus : [];
  const totalFeeAmount = statusItems.reduce((acc, s) => acc + Number(s.amount || 0), 0);
  const findStatus = (key) => statusItems.find((s) => s.status === key) || { amount: 0, count: 0 };

  const paidItem = findStatus("paid");
  const pendingItem = findStatus("pending");
  const partialItem = findStatus("partial");
  const overdueItem = findStatus("overdue");

  const donutData = [
    {
      name: "Paid",
      value: Number(paidItem.amount || 0),
      count: Number(paidItem.count || 0),
      color: "#10B981",
      percent:
        totalFeeAmount > 0
          ? `${Math.round((Number(paidItem.amount || 0) / totalFeeAmount) * 100)}%`
          : "0%",
    },
    {
      name: "Pending",
      value: Number(pendingItem.amount || 0),
      count: Number(pendingItem.count || 0),
      color: "#F59E0B",
      percent:
        totalFeeAmount > 0
          ? `${Math.round((Number(pendingItem.amount || 0) / totalFeeAmount) * 100)}%`
          : "0%",
    },
    {
      name: "Partial",
      value: Number(partialItem.amount || 0),
      count: Number(partialItem.count || 0),
      color: "#6366F1",
      percent:
        totalFeeAmount > 0
          ? `${Math.round((Number(partialItem.amount || 0) / totalFeeAmount) * 100)}%`
          : "0%",
    },
    {
      name: "Overdue",
      value: Number(overdueItem.amount || 0),
      count: Number(overdueItem.count || 0),
      color: "#F43F5E",
      percent:
        totalFeeAmount > 0
          ? `${Math.round((Number(overdueItem.amount || 0) / totalFeeAmount) * 100)}%`
          : "0%",
    },
  ];

  // Prepare Fees Trend & Weekly Attendance Real Data Flags
  const feesTrendData = Array.isArray(feesTrend) ? feesTrend : [];
  const hasTrendData =
    feesTrendData.length > 0 && feesTrendData.some((d) => Number(d.collected || 0) > 0);

  const attendanceChartData = Array.isArray(weeklyAttendance)
    ? weeklyAttendance.map((d) => ({
        day: d.day || d.dayName,
        rate: Math.round(Number(d.percent ?? d.percentage ?? 0)),
        total: Number(d.total || 0),
      }))
    : [];
  const hasAttendanceData =
    attendanceChartData.length > 0 && attendanceChartData.some((d) => d.total > 0);

  // Map Activity Icons & Color Styles
  const getActivityMeta = (action, entityType) => {
    if (action?.includes("fee") || entityType === "payment") {
      return {
        Icon: Wallet,
        colorClass:
          "bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400 ring-1 ring-purple-500/20",
      };
    }
    if (action?.includes("attendance")) {
      return {
        Icon: CalendarCheck,
        colorClass:
          "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 ring-1 ring-emerald-500/20",
      };
    }
    if (action?.includes("student") || action?.includes("admission")) {
      return {
        Icon: UserPlus,
        colorClass:
          "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 ring-1 ring-blue-500/20",
      };
    }
    if (action?.includes("exam") || action?.includes("result")) {
      return {
        Icon: Award,
        colorClass:
          "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 ring-1 ring-amber-500/20",
      };
    }
    return {
      Icon: Clock,
      colorClass:
        "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 ring-1 ring-slate-400/20",
    };
  };

  const chartStroke = isDark ? "#334155" : "#E2E8F0";
  const chartText = isDark ? "#94A3B8" : "#64748B";

  // Error / 403 State with Retry
  if (overviewError && !overview) {
    if (overviewError.status === 403) {
      return (
        <AccessDeniedCard
          message={overviewError.message || "You do not have permission to view this dashboard."}
        />
      );
    }
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center">
        <div className="h-14 w-14 rounded-2xl bg-rose-50 text-rose-500 dark:bg-rose-950/50 flex items-center justify-center mb-4">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h3 className="font-heading text-lg font-bold text-slate-800 dark:text-slate-100">
          Failed to load dashboard data
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
          {overviewError.message || "Could not retrieve live metrics from academy API server."}
        </p>
        <Button
          onClick={handleRefetchAll}
          variant="primary"
          leftIcon={RefreshCw}
          className="mt-5"
        >
          Retry Connection
        </Button>
      </div>
    );
  }

  // 1. SKELETON LOADING STATE
  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        {/* Quick nav cards skeleton */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-44" />
          </div>
          <div className="flex gap-2.5">
            <Skeleton className="h-10 w-28 rounded-xl" />
            <Skeleton className="h-10 w-32 rounded-xl" />
            <Skeleton className="h-10 w-28 rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-18 rounded-2xl" />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  const firstName = user?.name ? user.name.split(" ")[0] : "Admin";

  // Safe metric extraction supporting all payload structures
  const totalStudents = overview?.students?.totalActive ?? overview?.totalStudents ?? 0;
  const studentChange = overview?.students?.change ?? overview?.changeVersusLastMonth;
  const todayAttendance = overview?.attendance?.todayAttendancePercent ?? overview?.todayAttendancePercent ?? 0;
  const unmarkedClasses = overview?.attendance?.classesNotMarkedToday ?? overview?.unmarkedClasses ?? 0;
  const feesCollected = overview?.fees?.feesCollectedThisMonth ?? overview?.feesCollectedThisMonth ?? 0;
  const feeChange = overview?.fees?.changeVersusLastMonth ?? overview?.feesCollectedChange ?? null;
  const collectionPercent = overview?.fees?.collectionPercent ?? overview?.collectionPercent ?? 0;
  const pendingFees = overview?.fees?.pendingFees ?? overview?.pendingFees ?? 0;
  const overdueFees = overview?.fees?.overdueFees ?? overview?.overdueFees ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="space-y-7"
    >
      {/* 1. TOP QUICK NAVIGATION CARDS (Student Portal Reference Style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link href="/students" className="group block">
          <div className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500/60 transition-all duration-200">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/20 flex items-center justify-center shrink-0 shadow-2xs">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                  Students & Records
                </h4>
                <p className="text-[11px] text-slate-400 truncate">Admissions & profiles</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-300 dark:text-slate-600 group-hover:translate-x-0.5 group-hover:text-blue-500 transition-all shrink-0 ml-1" />
          </div>
        </Link>

        <Link href="/attendance" className="group block">
          <div className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-emerald-400 dark:hover:border-emerald-500/60 transition-all duration-200">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20 flex items-center justify-center shrink-0 shadow-2xs">
                <CalendarCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                  Daily Attendance
                </h4>
                <p className="text-[11px] text-slate-400 truncate">Mark & view sessions</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-300 dark:text-slate-600 group-hover:translate-x-0.5 group-hover:text-emerald-500 transition-all shrink-0 ml-1" />
          </div>
        </Link>

        <Link href="/classes" className="group block">
          <div className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-amber-400 dark:hover:border-amber-500/60 transition-all duration-200">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 flex items-center justify-center shrink-0 shadow-2xs">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors truncate">
                  Class Batches
                </h4>
                <p className="text-[11px] text-slate-400 truncate">Courses & teachers</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-300 dark:text-slate-600 group-hover:translate-x-0.5 group-hover:text-amber-500 transition-all shrink-0 ml-1" />
          </div>
        </Link>

        {!isTeacher ? (
          <Link href="/fees" className="group block">
            <div className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-purple-400 dark:hover:border-purple-500/60 transition-all duration-200">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-purple-50 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400 ring-1 ring-purple-500/20 flex items-center justify-center shrink-0 shadow-2xs">
                  <Wallet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors truncate">
                    Fee Summary
                  </h4>
                  <p className="text-[11px] text-slate-400 truncate">Challans & dues</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-300 dark:text-slate-600 group-hover:translate-x-0.5 group-hover:text-purple-500 transition-all shrink-0 ml-1" />
            </div>
          </Link>
        ) : (
          <Link href="/results" className="group block">
            <div className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-amber-400 dark:hover:border-amber-500/60 transition-all duration-200">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 flex items-center justify-center shrink-0 shadow-2xs">
                  <Award className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors truncate">
                    Exam Results
                  </h4>
                  <p className="text-[11px] text-slate-400 truncate">Marks & reports</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-300 dark:text-slate-600 group-hover:translate-x-0.5 group-hover:text-amber-500 transition-all shrink-0 ml-1" />
            </div>
          </Link>
        )}
      </div>

      {/* 2. OVERVIEW GREETING & ACTION BUTTONS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <span className="text-[10px] sm:text-[11px] font-extrabold tracking-widest uppercase text-blue-600 dark:text-blue-400">
            OVERVIEW
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Welcome back, {firstName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {academy?.name || "Tuition Academy"}
            </span>
            <span>•</span>
            <span>{todayFormatted}</span>
          </p>
          {isTeacher && (
            <div className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 text-xs font-semibold">
              <BookOpen className="h-4 w-4 text-amber-500 shrink-0" />
              <span>{overview?.teacherInfo?.label || "Your subjects: Assigned Classes"}</span>
            </div>
          )}
        </div>

        {/* Action Buttons with subtle colorful highlights */}
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1 sm:pb-0">
          {!isTeacher && (
            <Link href="/reports">
              <Button
                size="sm"
                variant="outline"
                leftIcon={BarChart3}
                className="shrink-0 border-indigo-200 dark:border-indigo-900/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
              >
                Reports
              </Button>
            </Link>
          )}
          {!isTeacher && (
            <Link href="/students">
              <Button
                size="sm"
                variant="outline"
                leftIcon={UserPlus}
                className="shrink-0 border-blue-200 dark:border-blue-900/60 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
              >
                Add student
              </Button>
            </Link>
          )}
          <Link href="/attendance">
            <Button
              size="sm"
              variant="outline"
              leftIcon={CalendarCheck}
              className="shrink-0 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              Mark attendance
            </Button>
          </Link>
          {!isTeacher ? (
            <Link href="/fees">
              <Button
                size="sm"
                variant="primary"
                leftIcon={Wallet}
                className="shrink-0 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-md shadow-blue-500/25 border-0"
              >
                Collect fee
              </Button>
            </Link>
          ) : (
            <Link href="/results">
              <Button
                size="sm"
                variant="primary"
                leftIcon={Award}
                className="shrink-0 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white shadow-md shadow-amber-500/25 border-0"
              >
                Enter marks
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* 3. FOUR METRIC STAT CARDS (Vibrant High-Contrast Styling) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* Card 1: Total Active Students (Blue Accent) */}
        <Card hoverLift={true} className="flex flex-col justify-between border-t-4 border-t-blue-500 hover:border-blue-400 dark:hover:border-blue-500 transition-all">
          <div className="flex items-center justify-between">
            <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/20 flex items-center justify-center shadow-xs">
              <Users className="h-5 w-5" />
            </div>
            {studentChange !== undefined && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ring-1",
                  studentChange >= 0
                    ? "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 ring-emerald-500/20"
                    : "text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300 ring-rose-500/20"
                )}
              >
                {studentChange >= 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                <span>{studentChange >= 0 ? `+${studentChange}` : studentChange} vs last mo</span>
              </span>
            )}
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Active Students
            </p>
            <h3 className="font-heading text-3xl sm:text-4xl font-black text-blue-600 dark:text-blue-400 mt-1">
              <AnimatedCounter end={totalStudents} />
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-medium">
              Enrolled & actively studying
            </p>
          </div>
        </Card>

        {/* Card 2: Today's Attendance Rate (Emerald Accent) */}
        <Card hoverLift={true} className="flex flex-col justify-between border-t-4 border-t-emerald-500 hover:border-emerald-400 dark:hover:border-emerald-500 transition-all">
          <div className="flex items-center justify-between">
            <div className="h-11 w-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20 flex items-center justify-center shadow-xs">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 ring-1 ring-emerald-500/20 px-2.5 py-0.5 rounded-full">
              <span>Today&apos;s Rate</span>
            </span>
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Today&apos;s Attendance Rate
            </p>
            <h3 className="font-heading text-3xl sm:text-4xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              <AnimatedCounter end={todayAttendance} suffix="%" />
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-medium">
              {unmarkedClasses > 0
                ? `${unmarkedClasses} batches not marked yet`
                : "All scheduled batches marked today"}
            </p>
          </div>
        </Card>

        {/* Card 3: Fees Collected This Month (Violet Accent for Owner/Staff) vs Classes Taught (Amber Accent for Teacher) */}
        {!isTeacher ? (
          <Card hoverLift={true} className="flex flex-col justify-between border-t-4 border-t-violet-500 hover:border-violet-400 dark:hover:border-violet-500 transition-all">
            <div className="flex items-center justify-between">
              <div className="h-11 w-11 rounded-xl bg-violet-50 dark:bg-violet-950/70 text-violet-600 dark:text-violet-400 ring-1 ring-violet-500/20 flex items-center justify-center shadow-xs">
                <Wallet className="h-5 w-5" />
              </div>
              {feeChange && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ring-1",
                    (feeChange.direction === "up" || feeChange.change >= 0)
                      ? "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 ring-emerald-500/20"
                      : "text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300 ring-rose-500/20"
                  )}
                >
                  {(feeChange.direction === "up" || feeChange.change >= 0) ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  <span>{feeChange.percent || feeChange.changePercent || 0}%</span>
                </span>
              )}
            </div>
            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Fees Collected (This Month)
              </p>
              <h3 className="font-heading text-3xl sm:text-4xl font-black text-violet-600 dark:text-violet-400 mt-1">
                <AnimatedCounter end={feesCollected} prefix="Rs. " />
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-medium">
                {collectionPercent ? `${collectionPercent}% collection recovery` : "Current month revenue"}
              </p>
            </div>
          </Card>
        ) : (
          <Card hoverLift={true} className="flex flex-col justify-between border-t-4 border-t-amber-500 hover:border-amber-400 dark:hover:border-amber-500 transition-all">
            <div className="flex items-center justify-between">
              <div className="h-11 w-11 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 flex items-center justify-center shadow-xs">
                <School className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300 ring-1 ring-amber-500/20 px-2.5 py-0.5 rounded-full">
                <span>Active Batches</span>
              </span>
            </div>
            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Classes Taught
              </p>
              <h3 className="font-heading text-3xl sm:text-4xl font-black text-amber-600 dark:text-amber-400 mt-1">
                <AnimatedCounter end={overview?.teacherInfo?.classes?.length || 0} />
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-medium">
                Assigned class batches
              </p>
            </div>
          </Card>
        )}

        {/* Card 4: Pending Fees (Amber Accent for Owner/Staff) vs Upcoming Exams (Indigo Accent for Teacher) */}
        {!isTeacher ? (
          <Card hoverLift={true} className="flex flex-col justify-between border-t-4 border-t-amber-500 hover:border-amber-400 dark:hover:border-amber-500 transition-all">
            <div className="flex items-center justify-between">
              <div className="h-11 w-11 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 flex items-center justify-center shadow-xs">
                <AlertCircle className="h-5 w-5" />
              </div>
              {overdueFees > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300 ring-1 ring-rose-500/20 px-2.5 py-0.5 rounded-full">
                  <span>Overdue: Rs. {Number(overdueFees).toLocaleString()}</span>
                </span>
              )}
            </div>
            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pending Fees (PKR)
              </p>
              <h3 className="font-heading text-3xl sm:text-4xl font-black text-amber-600 dark:text-amber-400 mt-1">
                <AnimatedCounter end={pendingFees} prefix="Rs. " />
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-medium">
                Awaiting parent collection
              </p>
            </div>
          </Card>
        ) : (
          <Card hoverLift={true} className="flex flex-col justify-between border-t-4 border-t-indigo-500 hover:border-indigo-400 dark:hover:border-indigo-500 transition-all">
            <div className="flex items-center justify-between">
              <div className="h-11 w-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 ring-1 ring-indigo-500/20 flex items-center justify-center shadow-xs">
                <Award className="h-5 w-5" />
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300 ring-1 ring-indigo-500/20 px-2.5 py-0.5 rounded-full">
                <span>Assessments</span>
              </span>
            </div>
            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Upcoming Exams
              </p>
              <h3 className="font-heading text-3xl sm:text-4xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                <AnimatedCounter end={overview?.upcomingExams?.length || 0} />
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-medium">
                Scheduled tests & finals
              </p>
            </div>
          </Card>
        )}
      </div>

      {/* 4. HIGHLIGHT METRICS (Mirroring Portal Progress Pills from Screenshot) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="flex items-center space-x-3.5 p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-amber-300 dark:hover:border-amber-700/50 transition-all">
          <div className="h-10 w-10 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 flex items-center justify-center shrink-0">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Top Batch Attendance
            </span>
            <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate mt-0.5">
              {Array.isArray(topClasses) && topClasses.length > 0 ? (
                <>
                  {topClasses[0].className || topClasses[0].name} •{" "}
                  <span className="text-amber-600 dark:text-amber-400 font-mono">
                    {Math.round(Number(topClasses[0].attendancePercent ?? topClasses[0].attendanceRate ?? 0))}% Present
                  </span>
                </>
              ) : (
                <span className="text-slate-400 font-normal">No attendance marked yet</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3.5 p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700/50 transition-all">
          <div className="h-10 w-10 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Active Classes Today
            </span>
            <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate mt-0.5">
              {overview?.attendance?.classesScheduledToday || topClasses?.length || 0} Batches Enrolled & Running
            </p>
          </div>
        </div>

        {!isTeacher ? (
          <div className="flex items-center space-x-3.5 p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-blue-300 dark:hover:border-blue-700/50 transition-all">
            <div className="h-10 w-10 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/20 flex items-center justify-center shrink-0">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Monthly Fee Recovery
              </span>
              <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate mt-0.5">
                <span className="text-blue-600 dark:text-blue-400 font-mono">
                  {collectionPercent}%
                </span>{" "}
                Collected of Total Invoiced
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center space-x-3.5 p-4 rounded-2xl bg-white dark:bg-[#131A2E] border border-slate-200/90 dark:border-slate-800 shadow-xs hover:border-amber-300 dark:hover:border-amber-700/50 transition-all">
            <div className="h-10 w-10 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 flex items-center justify-center shrink-0">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Teaching Subjects
              </span>
              <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate mt-0.5">
                <span className="text-amber-600 dark:text-amber-400 font-mono">
                  {overview?.teacherInfo?.subjects?.length || 0}
                </span>{" "}
                Assigned Subject Curricula
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 3. CHARTS ROW */}
      {!isTeacher ? (
        <>
          {/* CHARTS ROW (Area Chart + Donut Chart) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Left (2/3): Area Chart "Fees Collected Over Time" */}
        <Card className="lg:col-span-2 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <CardTitle className="text-lg">Fee Collection Overview</CardTitle>
              <CardDescription>
                Tuition revenue collected in PKR across recent months
              </CardDescription>
            </div>

            {/* Filter Dropdown */}
            <div className="w-36">
              <select
                value={timeFilter}
                onChange={(e) => setTimeFilter(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary-500"
              >
                <option value="last_6">Last 6 Months</option>
                <option value="year">Past 12 Months</option>
                <option value="last_3">Last 3 Months</option>
              </select>
            </div>
          </div>

          {/* Area Chart Container */}
          <div className="w-full h-64 sm:h-72 min-h-[240px] pt-2">
            {trendLoading && !feesTrend ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : trendError ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-xs text-rose-500">
                <AlertCircle className="h-6 w-6" />
                <p>{trendError.message || "Failed to load fee trend."}</p>
                <Button size="sm" variant="outline" onClick={() => refetchTrend()}>
                  Retry
                </Button>
              </div>
            ) : !hasTrendData ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-xs text-slate-400">
                <Wallet className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  No fee collections recorded yet
                </p>
                <p>Collected tuition trends for this period will chart here.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={feesTrendData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="feeGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke={chartText}
                    fontSize={12}
                    tickLine={false}
                    axisLine={{ stroke: chartStroke }}
                  />
                  <YAxis
                    stroke={chartText}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val)}
                  />
                  <Tooltip content={<CustomAreaTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="collected"
                    stroke="#2563EB"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#feeGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Right (1/3): Donut Chart "Fee Status" */}
        <Card className="flex flex-col justify-between">
          <CardHeader className="mb-2">
            <CardTitle className="text-lg">Fee Status Distribution</CardTitle>
            <CardDescription>Current month payment breakdown</CardDescription>
          </CardHeader>

          {/* Donut Chart with Center Label */}
          <div className="relative w-full h-52 min-h-[200px] flex items-center justify-center">
            {statusLoading && !feeStatus ? (
              <Skeleton className="h-44 w-44 rounded-full" />
            ) : statusError ? (
              <div className="text-center space-y-2 text-xs text-rose-500">
                <p>{statusError.message || "Failed to load fee status."}</p>
                <Button size="sm" variant="outline" onClick={() => refetchStatus()}>
                  Retry
                </Button>
              </div>
            ) : totalFeeAmount === 0 ? (
              <div className="text-center space-y-1.5 text-xs text-slate-400">
                <Wallet className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  No fee invoices this month
                </p>
                <p>Generate monthly vouchers to view status breakdown.</p>
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData.filter((d) => d.value > 0)}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {donutData
                        .filter((d) => d.value > 0)
                        .map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.color}
                            stroke={isDark ? "#131A2E" : "#FFFFFF"}
                            strokeWidth={2}
                          />
                        ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [
                        `Rs. ${new Intl.NumberFormat("en-PK").format(value)}`,
                        name || "Status",
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>

                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[11px] font-medium text-slate-400">Total</span>
                  <span className="font-heading font-extrabold text-sm text-slate-900 dark:text-white">
                    Rs. {totalFeeAmount >= 1000 ? `${(totalFeeAmount / 1000).toFixed(0)}k` : totalFeeAmount}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Legend */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {donutData.map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    {item.name}
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                    Rs. {item.value >= 1000 ? `${(item.value / 1000).toFixed(0)}k` : item.value}
                  </span>
                  <span className="text-slate-400 text-[11px]">({item.percent})</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* 4. SECOND ROW (Weekly Attendance Bar Chart + Fees Due This Week) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Bar Chart "Weekly Attendance" */}
        <Card className="flex flex-col justify-between">
          <CardHeader className="mb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">Weekly Attendance Rate</CardTitle>
                <CardDescription>Daily present percentage across academy</CardDescription>
              </div>
              <Badge variant="success">Weekly Trend</Badge>
            </div>
          </CardHeader>

          {/* Bar Chart Container */}
          <div className="w-full h-64 min-h-[240px] pt-2">
            {attendanceLoading && !weeklyAttendance ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : attendanceError ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-xs text-rose-500">
                <p>{attendanceError.message || "Failed to load weekly attendance."}</p>
                <Button size="sm" variant="outline" onClick={() => refetchAttendance()}>
                  Retry
                </Button>
              </div>
            ) : !hasAttendanceData ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-xs text-slate-400">
                <CalendarCheck className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  No attendance marked this week yet
                </p>
                <p>Daily attendance bars appear once sessions are recorded.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={attendanceChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <defs>
                    <linearGradient id="attendanceBarGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" />
                      <stop offset="100%" stopColor="#4F46E5" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                  <XAxis dataKey="day" stroke={chartText} fontSize={12} tickLine={false} />
                  <YAxis
                    stroke={chartText}
                    fontSize={11}
                    domain={[0, 100]}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val) => `${val}%`}
                  />
                  <Tooltip
                    formatter={(value) => [`${value}% Attendance`, "Rate"]}
                    contentStyle={{
                      backgroundColor: isDark ? "#131A2E" : "#FFFFFF",
                      borderColor: isDark ? "#334155" : "#E2E8F0",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="rate" fill="url(#attendanceBarGradient)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Right: "Fees Due Soon" List with Real WhatsApp Triggers */}
        <Card className="flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <CardTitle className="text-lg">Fees Due This Week</CardTitle>
              <CardDescription>Pending tuition invoices needing collection</CardDescription>
            </div>
            <Link href="/fees">
              <Button variant="ghost" size="sm" className="text-xs">
                View all
              </Button>
            </Link>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 my-2">
            {feesDueLoading && !feesDue ? (
              <div className="space-y-2 py-2">
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            ) : feesDueError ? (
              <div className="py-6 text-center text-xs text-rose-500 space-y-2">
                <p>{feesDueError.message || "Failed to load due invoices."}</p>
                <Button size="sm" variant="outline" onClick={() => refetchFeesDue()}>
                  Retry
                </Button>
              </div>
            ) : Array.isArray(feesDue) && feesDue.length > 0 ? (
              feesDue.slice(0, 5).map((invoice) => (
                <div
                  key={invoice.feeId || invoice.studentId}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center space-x-3">
                    <Avatar name={invoice.studentName} size="sm" />
                    <div>
                      <h4 className="font-heading text-xs font-bold text-slate-800 dark:text-slate-200">
                        {invoice.studentName}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {invoice.className} • Roll #{invoice.rollNo || "N/A"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end space-x-3">
                    <div className="text-left sm:text-right">
                      <p className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                        Rs. {new Intl.NumberFormat("en-PK").format(invoice.balance ?? invoice.amount ?? 0)}
                      </p>
                      <Badge
                        variant={invoice.isOverdue || invoice.status === "overdue" ? "danger" : "warning"}
                        className="text-[10px] px-1.5 py-0"
                      >
                        {invoice.isOverdue || invoice.status === "overdue"
                          ? "Overdue"
                          : `Due ${invoice.dueDate ? String(invoice.dueDate).slice(5, 10) : "Soon"}`}
                      </Badge>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRemind(invoice)}
                      isLoading={remindingFeeId === (invoice.feeId || invoice.id)}
                      className="h-8 px-2.5 text-xs border-emerald-300 dark:border-emerald-800 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 font-semibold"
                      leftIcon={MessageCircle}
                    >
                      Remind
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No fee dues pending within the upcoming 7 days.
              </div>
            )}
          </div>

          <div className="pt-2 text-center border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] text-slate-400">
              One-tap WhatsApp reminders format Pakistan numbers (03XXXXXXXXX to 923XXXXXXXXX)
            </span>
          </div>
        </Card>
      </div>
    </>
  ) : (
    /* TEACHER DASHBOARD CHARTS ROW (Weekly Attendance + Upcoming Exams) */
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      {/* Left: Bar Chart "Weekly Attendance" */}
      <Card className="flex flex-col justify-between">
        <CardHeader className="mb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Class Attendance Rate</CardTitle>
              <CardDescription>Daily present percentage across your classes</CardDescription>
            </div>
            <Badge variant="success">Weekly Trend</Badge>
          </div>
        </CardHeader>

        {/* Bar Chart Container */}
        <div className="w-full h-64 min-h-[240px] pt-2">
          {attendanceLoading && !weeklyAttendance ? (
            <Skeleton className="h-full w-full rounded-xl" />
          ) : attendanceError ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-xs text-rose-500">
              <p>{attendanceError.message || "Failed to load class attendance."}</p>
              <Button size="sm" variant="outline" onClick={() => refetchAttendance()}>
                Retry
              </Button>
            </div>
          ) : !hasAttendanceData ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-xs text-slate-400">
              <CalendarCheck className="h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">
                No class attendance marked this week yet
              </p>
              <p>Weekly rates will chart after marking your classes.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendanceChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="attendanceBarGradientTeacher" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="100%" stopColor="#4F46E5" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                <XAxis dataKey="day" stroke={chartText} fontSize={12} tickLine={false} />
                <YAxis
                  stroke={chartText}
                  fontSize={11}
                  domain={[0, 100]}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `${val}%`}
                />
                <Tooltip
                  formatter={(value) => [`${value}% Attendance`, "Rate"]}
                  contentStyle={{
                    backgroundColor: isDark ? "#131A2E" : "#FFFFFF",
                    borderColor: isDark ? "#334155" : "#E2E8F0",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="rate" fill="url(#attendanceBarGradientTeacher)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Right: Upcoming Exams for Teacher's Classes */}
      <Card className="flex flex-col justify-between">
        <CardHeader className="mb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Upcoming Class Exams</CardTitle>
              <CardDescription>Scheduled assessments for your classes</CardDescription>
            </div>
            <Link href="/results">
              <Button variant="ghost" size="sm" className="text-xs">
                View all
              </Button>
            </Link>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {Array.isArray(overview?.upcomingExams) && overview.upcomingExams.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {overview.upcomingExams.slice(0, 5).map((exam) => (
                <div key={exam.id} className="py-2.5 flex items-center justify-between gap-3 text-left">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 flex items-center justify-center shrink-0">
                      <Award className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {exam.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {exam.class_name || exam.className || "Class"} • {exam.session_label || exam.sessionLabel || "2026-27"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      {exam.start_date || exam.startDate ? new Date(exam.start_date || exam.startDate).toLocaleDateString("en-PK", { month: "short", day: "numeric" }) : "Scheduled"}
                    </span>
                    <Link href="/results">
                      <span className="text-[10px] font-bold text-primary-600 hover:underline">
                        Enter Marks →
                      </span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">
              No upcoming exams scheduled for your classes.
            </div>
          )}
        </CardContent>

        <div className="pt-2 text-center border-t border-slate-100 dark:border-slate-800">
          <span className="text-[11px] text-slate-400">
            Only assessments for your assigned subjects and classes are displayed
          </span>
        </div>
      </Card>
    </div>
  )}

      {/* 5. RECENT ACTIVITY & 6. TOP CLASSES ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Recent Activity Timeline */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">Recent Academy Activity</CardTitle>
                <CardDescription>Live audit log of admissions, fee collections, and tests</CardDescription>
              </div>
              <Clock className="h-4 w-4 text-slate-400" />
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {activityLoading && !recentActivity ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ) : activityError ? (
              <div className="py-6 text-center text-xs text-rose-500 space-y-2">
                <p>{activityError.message || "Failed to load activity log."}</p>
                <Button size="sm" variant="outline" onClick={() => refetchActivity()}>
                  Retry
                </Button>
              </div>
            ) : Array.isArray(recentActivity) && recentActivity.length > 0 ? (
              recentActivity.slice(0, 5).map((act) => {
                const { Icon, colorClass } = getActivityMeta(act.action, act.entity);
                return (
                  <div key={act.id || act.createdAt} className="flex items-start space-x-3 text-left">
                    <div className={cn("h-8 w-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-2xs", colorClass)}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {act.text || act.title || act.action || "Academy Event"}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {act.userName ? `By ${act.userName}` : "System"}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0 font-medium">
                      {formatRelativeTime(act.createdAt)}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                No recent activity logged yet.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Top Classes Attendance Rate */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">Top Class Batches</CardTitle>
                <CardDescription>Monthly attendance performance by class</CardDescription>
              </div>
              <School className="h-4 w-4 text-slate-400" />
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {topClassesLoading && !topClasses ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-full rounded-xl" />
                <Skeleton className="h-8 w-full rounded-xl" />
              </div>
            ) : topClassesError ? (
              <div className="py-6 text-center text-xs text-rose-500 space-y-2">
                <p>{topClassesError.message || "Failed to load top classes."}</p>
                <Button size="sm" variant="outline" onClick={() => refetchTopClasses()}>
                  Retry
                </Button>
              </div>
            ) : Array.isArray(topClasses) && topClasses.length > 0 ? (
              topClasses.map((cls, idx) => {
                const rate = Math.round(Number(cls.attendancePercent || cls.attendanceRate || 0));
                const BATCH_GRADIENTS = [
                  "from-blue-600 to-cyan-500",
                  "from-emerald-600 to-teal-400",
                  "from-violet-600 to-purple-400",
                  "from-amber-500 to-orange-400",
                  "from-rose-500 to-pink-400",
                ];

                return (
                  <div key={cls.classId || cls.id || idx} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {cls.className || cls.name}
                        </span>
                        {cls.teacherName && (
                          <span className="text-[11px] text-slate-400 ml-2">
                            ({cls.teacherName})
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                        {rate}%
                      </span>
                    </div>

                    {/* Progress Bar with Animated Width & Colorful Gradients */}
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${rate}%` }}
                        transition={{ duration: 0.6, delay: idx * 0.1, ease: "easeOut" }}
                        className={cn(
                          "h-full rounded-full bg-gradient-to-r",
                          BATCH_GRADIENTS[idx % BATCH_GRADIENTS.length]
                        )}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                No class attendance statistics available for this month.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 6. OWNER ONLY: RECENT PORTAL LOGINS CARD */}
      {isOwner && (
        <Card className="flex flex-col justify-between border-indigo-500/20 bg-gradient-to-br from-indigo-500/[0.03] via-transparent to-blue-500/[0.02]">
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-lg">Recent Logins</CardTitle>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    {loginActivityData?.currentlySignedIn || 0} Currently Signed In
                  </span>
                </div>
                <CardDescription>
                  Live authentication activity & device audit across all portals
                </CardDescription>
              </div>

              <Link
                href="/dashboard/login-activity"
                className="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1 shrink-0"
              >
                <span>View all login activity</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            {loginActivityLoading && !loginActivityData ? (
              <div className="space-y-3 py-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center space-x-3 animate-pulse">
                    <div className="h-9 w-9 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
                    <div className="flex-1 space-y-1">
                      <div className="h-3.5 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
                      <div className="h-3 w-40 bg-slate-100 dark:bg-slate-900 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : Array.isArray(loginActivityData?.items) && loginActivityData.items.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loginActivityData.items.slice(0, 5).map((log) => {
                  const roleKey = log.role?.toLowerCase() || "staff";
                  const roleStyle = ROLE_BADGE_MAP[roleKey] || {
                    label: log.role || "User",
                    className: "bg-slate-500/15 text-slate-600 border-slate-400/30",
                  };
                  const isMobile = log.device?.includes("iPhone") || log.device?.includes("Android");
                  const isFailed = log.event === "failed_login";

                  return (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <Avatar name={log.userName} size="sm" />
                          <span
                            className={cn(
                              "absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900",
                              isFailed ? "bg-rose-500" : "bg-emerald-500"
                            )}
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {log.userName}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold border uppercase tracking-wider shrink-0",
                                roleStyle.className
                              )}
                            >
                              {roleStyle.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className="flex items-center gap-1 shrink-0">
                              {isMobile ? (
                                <Smartphone className="h-3 w-3 text-slate-400" />
                              ) : (
                                <Laptop className="h-3 w-3 text-slate-400" />
                              )}
                              <span className="truncate max-w-[140px] sm:max-w-[220px]">
                                {log.device || "Unknown Device"}
                              </span>
                            </span>

                            {log.ip && (
                              <>
                                <span>•</span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {log.ip}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                          {isFailed ? "failed login " : "logged in "}
                          {formatRelativeTime(log.time)}
                        </span>
                        {isFailed && (
                          <span className="text-[10px] font-semibold text-rose-500">
                            Invalid Password
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                No recent logins recorded.
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
