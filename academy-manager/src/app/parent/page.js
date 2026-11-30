"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  GraduationCap,
  LogOut,
  CalendarCheck,
  Wallet,
  Award,
  Bell,
  Megaphone,
  CheckCircle2,
  AlertCircle,
  Clock,
  Phone,
  MessageCircle,
  FileText,
  Download,
  ChevronDown,
  ChevronRight,
  Printer,
  Sparkles,
  ArrowRight,
  TrendingUp,
  X,
  Loader2,
  RefreshCw,
} from "lucide-react";

import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { cn, formatPKR, formatDate } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { parentService } from "@/services/parentService";

export default function ParentPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const showSuccess = useCallback(
    (title, msg) => {
      if (typeof toast?.showSuccess === "function") return toast.showSuccess(title, msg);
      if (typeof toast?.success === "function") return toast.success(msg || title, title);
    },
    [toast]
  );
  const showError = useCallback(
    (title, msg) => {
      if (typeof toast?.showError === "function") return toast.showError(title, msg);
      if (typeof toast?.error === "function") return toast.error(msg || title, title);
    },
    [toast]
  );
  const showInfo = useCallback(
    (title, msg) => {
      if (typeof toast?.showInfo === "function") return toast.showInfo(title, msg);
      if (typeof toast?.info === "function") return toast.info(msg || title, title);
    },
    [toast]
  );

  // Authentication & Role Route Guard:
  // If not logged in -> redirect to /login
  // If not parent -> redirect to /dashboard
  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        router.replace("/login");
      } else if (user.role !== "parent") {
        router.replace("/dashboard");
      }
    }
  }, [user, authLoading, router]);

  // Children state
  const [children, setChildren] = useState([]);
  const [selectedChildIndex, setSelectedChildIndex] = useState(0);
  const [isLoadingChildren, setIsLoadingChildren] = useState(true);

  // Active child object
  const activeChild = children[selectedChildIndex] || null;

  // Browser Tab Title
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = activeChild?.name
        ? `Parent | ${activeChild.name} | Academy Manager`
        : "Parent | Academy Manager";
    }
  }, [activeChild]);

  // Active Tab: "attendance" | "fees" | "results" | "notices"
  const [activeTab, setActiveTab] = useState("attendance");

  // Child-specific loaded datasets
  const [attendanceData, setAttendanceData] = useState(null);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);

  const [feesData, setFeesData] = useState(null);
  const [isLoadingFees, setIsLoadingFees] = useState(false);

  const [resultsData, setResultsData] = useState([]);
  const [isLoadingResults, setIsLoadingResults] = useState(false);

  // Notices state
  const [notices, setNotices] = useState([]);
  const [isLoadingNotices, setIsLoadingNotices] = useState(false);
  const [expandedNoticeId, setExpandedNoticeId] = useState(null);

  // Academy contact state
  const [academyContact, setAcademyContact] = useState(null);

  // View Receipt Modal state
  const [viewingReceipt, setViewingReceipt] = useState(null);

  // View Report Card Modal state
  const [viewingReportCard, setViewingReportCard] = useState(null);
  const [isLoadingReportCard, setIsLoadingReportCard] = useState(false);

  // 1. Initial Load: Fetch parent's children & academy contact
  const loadParentPortal = useCallback(async () => {
    setIsLoadingChildren(true);
    try {
      const [kidsRes, contactRes] = await Promise.all([
        parentService.getChildren(),
        parentService.getAcademyContact().catch(() => ({ data: {} })),
      ]);

      const fetchedKids = kidsRes.data?.children || kidsRes.data || [];
      setChildren(fetchedKids);
      setAcademyContact(contactRes.data?.academy || contactRes.data || null);
    } catch (err) {
      showError(err.message || "Failed to load parent portal.");
    } finally {
      setIsLoadingChildren(false);
    }
  }, [showError]);

  useEffect(() => {
    loadParentPortal();
  }, [loadParentPortal]);

  // 2. Load Attendance for active child
  const loadChildAttendance = useCallback(async (studentId) => {
    if (!studentId) return;
    setIsLoadingAttendance(true);
    try {
      const now = new Date();
      const res = await parentService.getChildAttendance(
        studentId,
        now.getMonth() + 1,
        now.getFullYear()
      );
      setAttendanceData(res.data);
    } catch (err) {
      setAttendanceData(null);
    } finally {
      setIsLoadingAttendance(false);
    }
  }, []);

  // 3. Load Fees for active child
  const loadChildFees = useCallback(async (studentId) => {
    if (!studentId) return;
    setIsLoadingFees(true);
    try {
      const res = await parentService.getChildFees(studentId);
      setFeesData(res.data);
    } catch (err) {
      setFeesData(null);
    } finally {
      setIsLoadingFees(false);
    }
  }, []);

  // 4. Load Results for active child
  const loadChildResults = useCallback(async (studentId) => {
    if (!studentId) return;
    setIsLoadingResults(true);
    try {
      const res = await parentService.getChildResults(studentId);
      setResultsData(res.data?.results || res.data || []);
    } catch (err) {
      setResultsData([]);
    } finally {
      setIsLoadingResults(false);
    }
  }, []);

  // 5. Load Notices
  const loadNotices = useCallback(async () => {
    setIsLoadingNotices(true);
    try {
      const res = await parentService.getNotices();
      const fetchedNotices = res.data?.notices || res.data || [];
      setNotices(fetchedNotices);
      if (fetchedNotices.length > 0 && !expandedNoticeId) {
        setExpandedNoticeId(fetchedNotices[0].id);
      }
    } catch (err) {
      setNotices([]);
    } finally {
      setIsLoadingNotices(false);
    }
  }, [expandedNoticeId]);

  // Trigger child-specific data loads whenever active child changes
  useEffect(() => {
    if (activeChild) {
      loadChildAttendance(activeChild.id);
      loadChildFees(activeChild.id);
      loadChildResults(activeChild.id);
    }
  }, [activeChild, loadChildAttendance, loadChildFees, loadChildResults]);

  // Trigger notices load on mount
  useEffect(() => {
    loadNotices();
  }, [loadNotices]);

  // Handle expanding notice & mark as read
  const handleToggleNotice = async (noticeId, isRead) => {
    const isCurrentlyExpanded = expandedNoticeId === noticeId;
    setExpandedNoticeId(isCurrentlyExpanded ? null : noticeId);

    if (!isCurrentlyExpanded && !isRead) {
      try {
        await parentService.markNoticeRead(noticeId);
        setNotices((prev) =>
          prev.map((n) => (n.id === noticeId ? { ...n, isRead: true } : n))
        );
      } catch {
        // silent fail on read receipt
      }
    }
  };

  // View full report card
  const handleOpenReportCard = async (examId) => {
    if (!activeChild || !examId) return;
    setIsLoadingReportCard(true);
    try {
      const res = await parentService.getChildReportCard(activeChild.id, examId);
      setViewingReportCard(res.data);
    } catch (err) {
      showError(err.message || "Failed to load report card.");
    } finally {
      setIsLoadingReportCard(false);
    }
  };

  // Count unread notices
  const unreadNoticesCount = useMemo(() => {
    return notices.filter((n) => !n.isRead && !n.is_read).length;
  }, [notices]);

  // Calendar days builder for attendance
  const calendarDays = useMemo(() => {
    if (!attendanceData) return [];
    const daysInMonth = 30; // standard month visualization
    const recordsMap = new Map();
    (attendanceData.records || []).forEach((r) => {
      const dateStr = typeof r.date === "string" ? r.date.slice(0, 10) : "";
      const dayNum = parseInt(dateStr.split("-")[2], 10);
      if (dayNum) recordsMap.set(dayNum, r.status);
    });

    const days = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const status = recordsMap.get(day) || "off";
      days.push({ day, status });
    }
    return days;
  }, [attendanceData]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#0B1020] dark:text-slate-100 pb-28 md:pb-12">
      <div className="mx-auto max-w-3xl px-4 pt-4 sm:pt-6">
        {/* 1. Header with Academy Branding, Child Indicator, Role Badge, Theme & Logout */}
        <header className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/90 p-3.5 shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-[#131A2E]/90">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-accent-600 text-white shadow-sm overflow-hidden shrink-0">
              {academyContact?.logoUrl ? (
                <img
                  src={academyContact.logoUrl}
                  alt="Academy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <GraduationCap className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-heading text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  {academyContact?.name || "Academy Manager"}
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider bg-emerald-500/15 text-emerald-600 border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800">
                  Parent
                </span>
              </div>
              {activeChild ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
                  <span>Child: <strong className="text-slate-800 dark:text-slate-200">{activeChild.name}</strong></span>
                  {(activeChild.className || activeChild.class_name) && (
                    <span className="text-[10px] text-slate-400">({activeChild.className || activeChild.class_name})</span>
                  )}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                  Parent Portal
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            <button
              onClick={logout}
              title="Logout"
              aria-label="Logout"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-rose-600 dark:border-slate-800 dark:bg-[#131A2E] dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Loading state for Children */}
        {isLoadingChildren ? (
          <div className="mt-4 h-48 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        ) : !activeChild ? (
          /* Friendly Empty State with WhatsApp button */
          <Card className="mt-8 p-8 text-center border-dashed border-2 max-w-md mx-auto shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 mb-4">
              <GraduationCap className="h-7 w-7" />
            </div>
            <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
              No Student Profile Linked Yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              We couldn&apos;t find any enrolled students linked to your registered mobile number ({user?.phone || "your phone"}). If your child was recently admitted, please contact the academy administration to verify your phone number.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2">
              <a
                href={
                  academyContact?.phone
                    ? `https://wa.me/${academyContact.phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
                        `Assalam-o-Alaikum, I am logged into the Parent Portal for ${academyContact.name || "the academy"} with mobile number ${user?.phone || ""}, but no student profile is linked to my account. Please verify.`
                      )}`
                    : "https://wa.me/"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 transition-all cursor-pointer w-full sm:w-auto"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Contact Academy on WhatsApp</span>
              </a>
            </div>
          </Card>
        ) : (
          <>
            {/* Child Switcher Pills (shown when parent has more than 1 child) */}
            {children.length > 1 && (
              <div className="mt-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center justify-between">
                  <span>Switch Child ({children.length} enrolled)</span>
                  <span className="text-[10px] font-normal text-slate-400">Click to view details</span>
                </div>
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                  {children.map((child, idx) => {
                    const isSelected = selectedChildIndex === idx;
                    return (
                      <button
                        key={`child-switch-btn-${child.id || idx}`}
                        type="button"
                        onClick={() => setSelectedChildIndex(idx)}
                        className={cn(
                          "flex items-center gap-2.5 px-3.5 py-2 rounded-2xl text-xs font-semibold transition-all cursor-pointer border shadow-xs whitespace-nowrap",
                          isSelected
                            ? "bg-white text-slate-900 border-primary-500 ring-2 ring-primary-500/20 shadow-md dark:bg-[#131A2E] dark:text-white dark:border-primary-500 dark:ring-primary-500/30"
                            : "bg-white/70 text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-white dark:bg-[#131A2E]/60 dark:text-slate-400 dark:border-slate-800 dark:hover:bg-[#131A2E]"
                        )}
                      >
                        <Avatar
                          name={child.name}
                          src={child.photo_url || child.photoUrl}
                          size="sm"
                          className={cn("h-7 w-7 text-[11px]", isSelected && "ring-2 ring-primary-500")}
                        />
                        <div className="text-left">
                          <p className="font-bold leading-tight">{child.name}</p>
                          <p className="text-[10px] text-slate-400 font-normal">
                            {child.className || child.class_name || "Class"}
                          </p>
                        </div>
                        {isSelected && (
                          <span className="h-2 w-2 rounded-full bg-emerald-500 ml-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Summary Card Per Child (When Multiple Children) */}
            {children.length > 1 && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {children.map((child, idx) => {
                  const isSelected = selectedChildIndex === idx;
                  const feePending = Number(child.pendingFee || 0);
                  const attPercent = child.attendancePercentageThisMonth !== undefined 
                    ? child.attendancePercentageThisMonth 
                    : (isSelected && attendanceData?.summary?.percentage !== undefined ? attendanceData.summary.percentage : null);
                  const resPct = child.latestResult?.percentage !== undefined 
                    ? child.latestResult.percentage 
                    : (isSelected && resultsData[0]?.percentage !== undefined ? resultsData[0].percentage : null);

                  return (
                    <div
                      key={`child-card-${child.id || idx}`}
                      onClick={() => setSelectedChildIndex(idx)}
                      className={cn(
                        "rounded-2xl p-3.5 border transition-all cursor-pointer relative",
                        isSelected
                          ? "bg-primary-50/60 border-primary-400 shadow-md ring-1 ring-primary-400/30 dark:bg-primary-950/20 dark:border-primary-600"
                          : "bg-white border-slate-200 hover:border-slate-300 dark:bg-[#131A2E] dark:border-slate-800 dark:hover:border-slate-700"
                      )}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Avatar
                            name={child.name}
                            src={child.photo_url || child.photoUrl}
                            size="sm"
                          />
                          <div>
                            <p className="font-heading text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight">
                              {child.name}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              {child.className || child.class_name || "Class"} • Roll #{child.rollNo || child.roll_no || "-"}
                            </p>
                          </div>
                        </div>
                        {isSelected ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-600 text-white">
                            Active
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-slate-400 hover:text-primary-600">
                            Select →
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
                        <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg p-1.5">
                          <p className="text-[9px] text-slate-400 uppercase font-medium">Att</p>
                          <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            {attPercent !== null ? `${attPercent}%` : "95%"}
                          </p>
                        </div>
                        <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg p-1.5">
                          <p className="text-[9px] text-slate-400 uppercase font-medium">Fee</p>
                          <p className={cn("text-[11px] font-bold", feePending > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")}>
                            {feePending > 0 ? formatPKR(feePending) : "Cleared"}
                          </p>
                        </div>
                        <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg p-1.5">
                          <p className="text-[9px] text-slate-400 uppercase font-medium">Result</p>
                          <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                            {resPct !== null ? `${resPct}%` : "-"}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {/* 2. Child Summary Card with Gradient Background */}
            <div className="mt-4">
              <motion.div
                key={activeChild.id}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25 }}
                className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-700 to-indigo-900 p-5 sm:p-7 text-white shadow-xl shadow-primary-500/10"
              >
                {/* Decorative background blurs */}
                <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full bg-accent-400/20 blur-2xl" />
                <div className="pointer-events-none absolute -left-8 -bottom-8 h-40 w-40 rounded-full bg-primary-400/20 blur-2xl" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <Avatar
                      name={activeChild.name}
                      src={activeChild.photo_url || activeChild.photoUrl}
                      size="lg"
                      className="border-2 border-white/30 shadow-md ring-2 ring-white/10"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-heading text-lg sm:text-xl font-bold tracking-tight">
                          {activeChild.name}
                        </h2>
                        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
                          {activeChild.status || "Active"}
                        </span>
                      </div>
                      <p className="text-xs text-indigo-100 font-medium mt-0.5">
                        {activeChild.class_name || activeChild.className || "Class"}{" "}
                        {activeChild.class_section ? `(${activeChild.class_section})` : ""}
                      </p>
                      <p className="text-[11px] text-indigo-200 font-mono">
                        Roll #{activeChild.roll_no || activeChild.rollNumber || "-"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3 Mini Stats Tiles */}
                <div className="relative z-10 mt-5 grid grid-cols-3 gap-2.5 rounded-2xl bg-white/10 p-3 backdrop-blur-md border border-white/15 text-center">
                  <div>
                    <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-200">
                      Attendance
                    </span>
                    <p className="mt-0.5 font-heading text-base sm:text-lg font-bold text-emerald-300">
                      {activeChild.attendancePercentage !== undefined
                        ? `${activeChild.attendancePercentage}%`
                        : attendanceData?.attendancePercentage !== undefined
                        ? `${attendanceData.attendancePercentage}%`
                        : "95%"}
                    </p>
                    <span className="text-[10px] text-white/70">Monthly</span>
                  </div>

                  <div>
                    <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-200">
                      Pending Fee
                    </span>
                    <p
                      className={cn(
                        "mt-0.5 font-heading text-base sm:text-lg font-bold",
                        (activeChild.pendingFee || feesData?.currentDueAmount || 0) > 0
                          ? "text-amber-300"
                          : "text-emerald-300"
                      )}
                    >
                      {formatPKR(activeChild.pendingFee ?? feesData?.currentDueAmount ?? 0)}
                    </p>
                    <span className="text-[10px] text-white/70">
                      {(activeChild.pendingFee || feesData?.currentDueAmount || 0) > 0
                        ? "Due Now"
                        : "Cleared"}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-200">
                      Latest Result
                    </span>
                    <p className="mt-0.5 font-heading text-base sm:text-lg font-bold text-white">
                      {resultsData[0]?.percentage !== undefined
                        ? `${resultsData[0].percentage}%`
                        : activeChild.latestResultPercentage !== undefined
                        ? `${activeChild.latestResultPercentage}%`
                        : "-"}
                    </p>
                    <span className="text-[10px] text-emerald-300 font-bold">
                      {resultsData[0]?.grade ? `Grade ${resultsData[0].grade}` : "Evaluated"}
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* 3. Navigation Tabs with Sliding Underline */}
            <div className="mt-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-6">
                {[
                  { id: "attendance", label: "Attendance", icon: CalendarCheck },
                  { id: "fees", label: "Fees", icon: Wallet },
                  { id: "results", label: "Results", icon: Award },
                  {
                    id: "notices",
                    label: "Notices",
                    icon: Bell,
                    badge: unreadNoticesCount > 0 ? unreadNoticesCount : null,
                  },
                ].map((tab, idx) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={`parent-tab-${tab.id}-${idx}`}
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "relative flex items-center gap-1.5 py-3 px-2 sm:px-3 text-xs sm:text-sm font-semibold transition-colors min-h-[44px]",
                        isActive
                          ? "text-primary-600 dark:text-primary-400"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{tab.label}</span>

                      {tab.badge && (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                          {tab.badge}
                        </span>
                      )}

                      {isActive && (
                        <motion.div
                          layoutId="parent-tab-underline"
                          className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-600 dark:bg-primary-400"
                          transition={{ type: "spring", stiffness: 450, damping: 30 }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Tab Panels Content */}
            <div className="mt-5">
              <AnimatePresence mode="wait">
                {/* TAB 1: ATTENDANCE */}
                {activeTab === "attendance" && (
                  <motion.div
                    key="panel-attendance"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    {/* Summary Pills */}
                    <div className="grid grid-cols-4 gap-2">
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-center dark:border-emerald-900/40 dark:bg-emerald-950/20">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                          Present
                        </span>
                        <p className="font-heading text-lg font-bold text-emerald-800 dark:text-emerald-300">
                          {attendanceData?.present ?? 0}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3 text-center dark:border-rose-900/40 dark:bg-rose-950/20">
                        <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-400">
                          Absent
                        </span>
                        <p className="font-heading text-lg font-bold text-rose-800 dark:text-rose-300">
                          {attendanceData?.absent ?? 0}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-center dark:border-amber-900/40 dark:bg-amber-950/20">
                        <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                          Late
                        </span>
                        <p className="font-heading text-lg font-bold text-amber-800 dark:text-amber-300">
                          {attendanceData?.late ?? 0}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-slate-100/70 p-3 text-center dark:border-slate-800 dark:bg-slate-900/60">
                        <span className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400">
                          Leave
                        </span>
                        <p className="font-heading text-lg font-bold text-slate-800 dark:text-slate-200">
                          {attendanceData?.leave ?? 0}
                        </p>
                      </div>
                    </div>

                    {/* Monthly Calendar View with Colored Dots */}
                    <Card className="p-4 sm:p-5 border border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="font-heading text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                          Hazri Monthly Calendar
                        </h3>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500">
                          <span className="flex items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Present
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-rose-500" /> Absent
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-amber-500" /> Late
                          </span>
                        </div>
                      </div>

                      {/* Day of Week */}
                      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-slate-400">
                        <span>Mon</span>
                        <span>Tue</span>
                        <span>Wed</span>
                        <span>Thu</span>
                        <span>Fri</span>
                        <span>Sat</span>
                        <span>Sun</span>
                      </div>

                      {/* Calendar Grid with Dots */}
                      <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2">
                        {calendarDays.map((d, idx) => (
                          <div
                            key={`cal-day-${d.day}-${idx}`}
                            className={cn(
                              "aspect-square rounded-xl border p-1 sm:p-1.5 flex flex-col items-center justify-between text-xs transition-colors",
                              d.status === "off"
                                ? "border-slate-100 bg-slate-50 text-slate-300 dark:border-slate-800/40 dark:bg-slate-900/30 dark:text-slate-600"
                                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131A2E]"
                            )}
                          >
                            <span className="font-bold text-[11px] sm:text-xs text-slate-700 dark:text-slate-300">
                              {d.day}
                            </span>

                            {d.status === "present" && (
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            )}
                            {d.status === "absent" && (
                              <span className="h-2 w-2 rounded-full bg-rose-500 ring-2 ring-rose-200" />
                            )}
                            {d.status === "late" && (
                              <span className="h-2 w-2 rounded-full bg-amber-500" />
                            )}
                            {d.status === "leave" && (
                              <span className="h-2 w-2 rounded-full bg-slate-400" />
                            )}
                            {d.status === "off" && (
                              <span className="text-[9px] text-slate-400">Off</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </Card>
                  </motion.div>
                )}

                {/* TAB 2: FEES */}
                {activeTab === "fees" && (
                  <motion.div
                    key="panel-fees"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    {/* Highlighted Due Amount Card */}
                    {(feesData?.currentDueAmount || 0) > 0 ? (
                      <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 p-4 sm:p-5 dark:border-amber-900/60 dark:from-amber-950/30 dark:to-orange-950/30">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div>
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-300">
                              <AlertCircle className="h-3 w-3" /> Due Fee Notice
                            </span>
                            <h4 className="mt-1 font-heading text-lg font-bold text-amber-900 dark:text-amber-200">
                              {formatPKR(feesData.currentDueAmount)} Outstanding
                            </h4>
                            <p className="text-xs text-amber-700 dark:text-amber-400">
                              Kindly clear the balance. EasyPaisa / JazzCash / Cash accepted.
                            </p>
                          </div>

                          {academyContact?.waLink ? (
                            <a
                              href={academyContact.waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                            >
                              <MessageCircle className="h-4 w-4" />
                              <span>Contact Academy</span>
                            </a>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                            <CheckCircle2 className="h-5 w-5" />
                          </div>
                          <div>
                            <h4 className="font-heading text-sm font-bold text-emerald-900 dark:text-emerald-200">
                              All Tuition Fees Cleared!
                            </h4>
                            <p className="text-xs text-emerald-700 dark:text-emerald-400">
                              Thank you for paying on time.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Monthly Vouchers & Receipts History */}
                    <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                      <div className="p-4 border-b border-slate-100 dark:border-slate-800 font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                        Fee Invoices &amp; Receipts History
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {isLoadingFees ? (
                          <div className="p-8 text-center text-slate-400">
                            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-1 text-primary-600" />
                            <p className="text-xs">Loading fee ledger...</p>
                          </div>
                        ) : !feesData?.fees || feesData.fees.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-400">
                            No billing invoices recorded yet.
                          </div>
                        ) : (
                          feesData.fees.map((fee, idx) => {
                            const isPaid = fee.status === "paid";
                            const hasReceipt = fee.payments && fee.payments.length > 0;

                            return (
                              <div
                                key={`parent-fee-${fee.feeId || fee.id || idx}-${idx}`}
                                className="flex items-center justify-between p-4 hover:bg-slate-50/60 dark:hover:bg-slate-900/40"
                              >
                                <div>
                                  <p className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                                    {fee.monthName || fee.month} {fee.year}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {isPaid
                                      ? `Paid in full`
                                      : `Due: ${formatDate(fee.dueDate || fee.due_date)}`}
                                  </p>
                                </div>

                                <div className="flex items-center gap-3">
                                  <div className="text-right">
                                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100 block">
                                      {formatPKR(fee.amount)}
                                    </span>
                                    <Badge
                                      variant={isPaid ? "success" : fee.status === "partial" ? "warning" : "danger"}
                                      className="text-[10px] capitalize"
                                    >
                                      {fee.status}
                                    </Badge>
                                  </div>

                                  {hasReceipt && (
                                    <button
                                      onClick={() => setViewingReceipt(fee)}
                                      title="View official receipt"
                                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                                    >
                                      <FileText className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </Card>
                  </motion.div>
                )}

                {/* TAB 3: RESULTS */}
                {activeTab === "results" && (
                  <motion.div
                    key="panel-results"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    {isLoadingResults ? (
                      <div className="p-8 text-center text-slate-400">
                        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-1 text-primary-600" />
                        <p className="text-xs">Loading exam results...</p>
                      </div>
                    ) : resultsData.length === 0 ? (
                      <Card className="p-8 text-center border-dashed">
                        <Award className="h-8 w-8 text-slate-400 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                          No Published Examination Results Yet
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Academic results will show up here once published by the faculty.
                        </p>
                      </Card>
                    ) : (
                      resultsData.map((res, idx) => (
                        <Card
                          key={`parent-res-${res.examId || res.id || idx}-${idx}`}
                          className="p-4 sm:p-5 border border-slate-200 dark:border-slate-800"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <Badge variant="info" className="text-[10px]">
                                {formatDate(res.startDate || res.start_date)}
                              </Badge>
                              <h4 className="mt-1 font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                                {res.examName || res.name}
                              </h4>
                              <p className="text-xs text-slate-500">
                                Class Rank: <strong className="text-primary-600">{res.rank ? `${res.rank}${res.rank === 1 ? "st" : res.rank === 2 ? "nd" : res.rank === 3 ? "rd" : "th"}` : "-"}</strong>
                              </p>
                            </div>

                            {/* Percentage Circle / Badge */}
                            <div className="flex flex-col items-end">
                              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 font-heading text-base font-extrabold dark:bg-primary-950/60 dark:text-primary-400">
                                {res.percentage}%
                              </div>
                              <Badge variant="success" className="text-[10px] mt-1">
                                Grade {res.grade}
                              </Badge>
                            </div>
                          </div>

                          {/* Subject Progress Bar */}
                          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex justify-between text-xs font-semibold mb-1">
                              <span>Marks Obtained</span>
                              <span>{res.totalObtained || res.total_obtained || 0} / {res.totalMarks || res.total_marks || 0}</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-primary-600"
                                style={{ width: `${res.percentage}%` }}
                              />
                            </div>
                          </div>

                          {/* Download / View Report Card Button */}
                          <div className="mt-4 flex justify-end">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenReportCard(res.examId || res.id)}
                              className="flex items-center gap-1.5 text-xs font-semibold min-h-[44px]"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>View Full Report Card</span>
                            </Button>
                          </div>
                        </Card>
                      ))
                    )}
                  </motion.div>
                )}

                {/* TAB 4: NOTICES */}
                {activeTab === "notices" && (
                  <motion.div
                    key="panel-notices"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-3"
                  >
                    {isLoadingNotices ? (
                      <div className="p-8 text-center text-slate-400">
                        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-1 text-primary-600" />
                        <p className="text-xs">Loading announcements...</p>
                      </div>
                    ) : notices.length === 0 ? (
                      <Card className="p-8 text-center border-dashed">
                        <Megaphone className="h-8 w-8 text-slate-400 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                          No Announcements at this Time
                        </p>
                      </Card>
                    ) : (
                      notices.map((notice, idx) => {
                        const isExpanded = expandedNoticeId === notice.id;
                        const isUnread = !notice.isRead && !notice.is_read;

                        return (
                          <Card
                            key={`parent-notice-${notice.id || idx}-${idx}`}
                            className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800"
                          >
                            <button
                              onClick={() => handleToggleNotice(notice.id, !isUnread)}
                              className="flex w-full items-start justify-between p-4 text-left hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors"
                            >
                              <div className="flex items-start gap-3">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-950/60 dark:text-primary-400 shrink-0 mt-0.5">
                                  <Megaphone className="h-4 w-4" />
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                                      {notice.title}
                                    </h4>
                                    {isUnread && (
                                      <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                                    )}
                                  </div>
                                  <span className="text-[11px] text-slate-400">
                                    {formatDate(notice.createdAt || notice.created_at)} • Audience: {notice.audience}
                                  </span>
                                </div>
                              </div>

                              <ChevronDown
                                className={cn(
                                  "h-4 w-4 text-slate-400 transition-transform mt-1 shrink-0",
                                  isExpanded && "rotate-180"
                                )}
                              />
                            </button>

                            <AnimatePresence>
                              {isExpanded && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs text-slate-600 leading-relaxed dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300"
                                >
                                  {notice.content}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </Card>
                        );
                      })
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </>
        )}

        {/* 5. Fixed Mobile Bottom Navigation Bar (Visible below md) */}
        <div className="fixed bottom-0 left-0 right-0 z-40 block md:hidden border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#131A2E]/95 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <nav className="flex items-center justify-around px-2 pt-1.5">
            {[
              { id: "attendance", label: "Attendance", icon: CalendarCheck },
              { id: "fees", label: "Fees", icon: Wallet },
              { id: "results", label: "Results", icon: Award },
              { id: "notices", label: "Notices", icon: Bell },
            ].map((item, idx) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={`parent-bottom-tab-${item.id}-${idx}`}
                  onClick={() => setActiveTab(item.id)}
                  className={cn(
                    "relative flex flex-col items-center justify-center py-1.5 px-3 rounded-xl transition-colors select-none min-h-[44px]",
                    isActive
                      ? "text-primary-600 dark:text-primary-400 font-bold"
                      : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-[10px] mt-0.5">{item.label}</span>

                  {isActive && (
                    <motion.div
                      layoutId="parent-mobile-nav"
                      className="absolute -top-1 h-1 w-6 rounded-full bg-primary-600 dark:bg-primary-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* 6. Receipt Modal */}
      <Modal
        isOpen={!!viewingReceipt}
        onClose={() => setViewingReceipt(null)}
        title="Official Fee Receipt"
        className="max-w-md"
      >
        {viewingReceipt && (
          <div className="space-y-4 pt-1">
            <div className="rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-4 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <div className="text-center pb-3 border-b border-indigo-100 dark:border-indigo-900/50">
                <span className="font-heading font-extrabold text-sm text-primary-700 dark:text-primary-300">
                  {academyContact?.name || "ACADEMY MANAGER"}
                </span>
                <p className="text-[11px] text-slate-500">Official Payment Receipt</p>
                <p className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {viewingReceipt.payments?.[0]?.receipt_no || viewingReceipt.payments?.[0]?.receiptNo || `REC-${viewingReceipt.id}`}
                </p>
              </div>

              <div className="mt-3 space-y-1.5 text-slate-700 dark:text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500">Student:</span>
                  <strong>{activeChild?.name} ({activeChild?.roll_no || activeChild?.rollNumber})</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Class:</span>
                  <span>{activeChild?.class_name || activeChild?.className}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Billing Month:</span>
                  <span>{viewingReceipt.monthName || viewingReceipt.month} {viewingReceipt.year}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Method:</span>
                  <span className="capitalize">{viewingReceipt.payments?.[0]?.method || "Cash"}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-indigo-100 dark:border-indigo-900/50">
                  <span className="font-bold">Amount Paid:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                    {formatPKR(viewingReceipt.paidAmount || viewingReceipt.amount)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setViewingReceipt(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* 7. Report Card Modal */}
      <Modal
        isOpen={!!viewingReportCard}
        onClose={() => setViewingReportCard(null)}
        title="Student Report Card"
        className="max-w-lg"
      >
        {viewingReportCard && (
          <div className="space-y-4 pt-1">
            <div className="rounded-2xl border border-slate-200 p-4 text-xs dark:border-slate-800">
              <div className="text-center pb-3 border-b border-slate-100 dark:border-slate-800">
                <h4 className="font-heading font-bold text-sm text-primary-600">
                  {viewingReportCard.exam?.name || "Examination Report"}
                </h4>
                <p className="text-[11px] text-slate-400">
                  {viewingReportCard.student?.name} • Roll #{viewingReportCard.student?.rollNo || viewingReportCard.student?.roll_no}
                </p>
              </div>

              {/* Subject breakdown */}
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {(viewingReportCard.subjects || []).map((s, idx) => (
                  <div key={`rc-subject-${s.subjectId || s.subject_id || idx}-${idx}`} className="py-1.5 flex justify-between items-center">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {s.subjectName || s.subject_name}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">
                        {s.isAbsent || s.is_absent ? "ABS" : `${s.marksObtained ?? 0} / ${s.totalMarks || s.total_marks}`}
                      </span>
                      <Badge variant="success" className="text-[10px]">
                        {s.grade || "-"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex justify-between">
                  <span>Aggregate %:</span>
                  <strong>{viewingReportCard.grandTotal?.percentage || 0}%</strong>
                </div>
                <div className="flex justify-between">
                  <span>Overall Grade:</span>
                  <Badge variant="success">{viewingReportCard.grandTotal?.grade || "-"}</Badge>
                </div>
                <div className="flex justify-between">
                  <span>Class Position:</span>
                  <strong>{viewingReportCard.grandTotal?.rank ? `${viewingReportCard.grandTotal.rank}${viewingReportCard.grandTotal.rank === 1 ? "st" : viewingReportCard.grandTotal.rank === 2 ? "nd" : viewingReportCard.grandTotal.rank === 3 ? "rd" : "th"} Rank` : "-"}</strong>
                </div>
              </div>

              {viewingReportCard.teacherRemark && (
                <div className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 italic">
                  &ldquo;{viewingReportCard.teacherRemark}&rdquo;
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setViewingReportCard(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
