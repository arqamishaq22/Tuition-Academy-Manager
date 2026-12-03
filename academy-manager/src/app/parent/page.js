"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Award,
  Bell,
  CalendarCheck,
  GraduationCap,
  MessageCircle,
  AlertCircle,
  RefreshCw,
  Wallet,
} from "lucide-react";

import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { ParentHeader } from "@/components/parent/ParentHeader";
import { ChildSwitcher } from "@/components/parent/ChildSwitcher";
import { ParentAttendanceTab } from "@/components/parent/ParentAttendanceTab";
import { ParentFeesTab } from "@/components/parent/ParentFeesTab";
import { ParentResultsTab } from "@/components/parent/ParentResultsTab";
import { ParentNoticesTab } from "@/components/parent/ParentNoticesTab";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { parentService } from "@/services/parentService";

export default function ParentPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const toast = useToast();

  const canLoadParent = !authLoading && user?.role === "parent" && !user?.mustChangePassword;

  // Children & Summary State
  const [childrenList, setChildrenList] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState(null);
  const [isLoadingChildren, setIsLoadingChildren] = useState(true);
  const [childrenError, setChildrenError] = useState("");
  const [childrenErrorStatus, setChildrenErrorStatus] = useState(null);
  const [academyContact, setAcademyContact] = useState(null);

  const activeChild = useMemo(
    () => childrenList.find((c) => Number(c.id) === Number(selectedChildId)) || childrenList[0] || null,
    [childrenList, selectedChildId]
  );

  const [childSummary, setChildSummary] = useState(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState("attendance");

  // Attendance State
  const now = new Date();
  const [attendanceMonth, setAttendanceMonth] = useState(now.getMonth() + 1);
  const [attendanceYear, setAttendanceYear] = useState(now.getFullYear());
  const [attendanceData, setAttendanceData] = useState(null);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");

  // Fees & Receipt State
  const [feesData, setFeesData] = useState(null);
  const [isLoadingFees, setIsLoadingFees] = useState(false);
  const [feesError, setFeesError] = useState("");
  const [receiptModal, setReceiptModal] = useState({
    open: false,
    loading: false,
    data: null,
    error: "",
  });

  // Results & Report Card State
  const [resultsData, setResultsData] = useState([]);
  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const [resultsError, setResultsError] = useState("");
  const [viewingReportCard, setViewingReportCard] = useState(null);
  const [isLoadingReportCard, setIsLoadingReportCard] = useState(false);

  // Notices State
  const [notices, setNotices] = useState([]);
  const [isLoadingNotices, setIsLoadingNotices] = useState(false);
  const [noticesError, setNoticesError] = useState("");
  const [expandedNoticeId, setExpandedNoticeId] = useState(null);

  // Dynamic Tab Title
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = activeChild?.name
        ? `Parent | ${activeChild.name} | Academy Manager`
        : "Parent | Academy Manager";
    }
  }, [activeChild]);

  // 1. Load Children & Academy Contact (strictly after auth resolved & parent role confirmed)
  const loadChildrenAndContact = useCallback(async () => {
    if (!canLoadParent) return;
    setIsLoadingChildren(true);
    setChildrenError("");
    setChildrenErrorStatus(null);
    try {
      const [kidsRes, contactRes] = await Promise.all([
        parentService.getChildren(),
        parentService.getAcademyContact().catch(() => ({ data: null })),
      ]);
      const fetchedKids = Array.isArray(kidsRes?.data)
        ? kidsRes.data
        : kidsRes?.data?.children || [];
      setChildrenList(fetchedKids);
      setSelectedChildId((prev) =>
        fetchedKids.some((c) => Number(c.id) === Number(prev))
          ? prev
          : fetchedKids[0]?.id || null
      );
      setAcademyContact(contactRes?.data?.academy || contactRes?.data || null);
    } catch (err) {
      setChildrenError(err?.message || "Failed to load linked children.");
      setChildrenErrorStatus(err?.status || null);
    } finally {
      setIsLoadingChildren(false);
    }
  }, [canLoadParent]);

  // 2. Load Notices
  const loadNotices = useCallback(async () => {
    if (!canLoadParent) return;
    setIsLoadingNotices(true);
    setNoticesError("");
    try {
      const res = await parentService.getNotices();
      const fetchedNotices = Array.isArray(res?.data) ? res.data : res?.data?.notices || [];
      setNotices(fetchedNotices);
    } catch (err) {
      setNotices([]);
      setNoticesError(err?.message || "Failed to load notices.");
    } finally {
      setIsLoadingNotices(false);
    }
  }, [canLoadParent]);

  // 3. Load Child Summary
  const loadChildSummary = useCallback(async (studentId) => {
    if (!canLoadParent || !studentId) return;
    setIsLoadingSummary(true);
    try {
      const res = await parentService.getChildSummary(studentId);
      setChildSummary(res?.data || null);
    } catch {
      setChildSummary(null);
    } finally {
      setIsLoadingSummary(false);
    }
  }, [canLoadParent]);

  // 4. Load Child Attendance
  const loadChildAttendance = useCallback(
    async (studentId, month = attendanceMonth, year = attendanceYear) => {
      if (!canLoadParent || !studentId) return;
      setIsLoadingAttendance(true);
      setAttendanceError("");
      try {
        const res = await parentService.getChildAttendance(studentId, month, year);
        setAttendanceData(res?.data || null);
      } catch (err) {
        setAttendanceData(null);
        setAttendanceError(err?.message || "Failed to load attendance records.");
      } finally {
        setIsLoadingAttendance(false);
      }
    },
    [canLoadParent, attendanceMonth, attendanceYear]
  );

  // 5. Load Child Fees
  const loadChildFees = useCallback(
    async (studentId) => {
      if (!canLoadParent || !studentId) return;
      setIsLoadingFees(true);
      setFeesError("");
      try {
        const res = await parentService.getChildFees(studentId);
        setFeesData(res?.data || null);
      } catch (err) {
        setFeesData(null);
        setFeesError(err?.message || "Failed to load fee ledger.");
      } finally {
        setIsLoadingFees(false);
      }
    },
    [canLoadParent]
  );

  // 6. Load Child Published Results
  const loadChildResults = useCallback(
    async (studentId) => {
      if (!canLoadParent || !studentId) return;
      setIsLoadingResults(true);
      setResultsError("");
      try {
        const res = await parentService.getChildResults(studentId);
        setResultsData(res?.data?.results || res?.data || []);
      } catch (err) {
        setResultsData([]);
        setResultsError(err?.message || "Failed to load published exam results.");
      } finally {
        setIsLoadingResults(false);
      }
    },
    [canLoadParent]
  );

  // Initial portal bootstrap
  useEffect(() => {
    if (!canLoadParent) return;
    let ignore = false;
    Promise.resolve().then(() => {
      if (ignore) return;
      loadChildrenAndContact();
      loadNotices();
    });
    return () => {
      ignore = true;
    };
  }, [canLoadParent, loadChildrenAndContact, loadNotices]);

  // Reload active child's summary, fees, and results whenever activeChild changes
  useEffect(() => {
    if (!canLoadParent || !activeChild?.id) return;
    let ignore = false;
    Promise.resolve().then(() => {
      if (ignore) return;
      loadChildSummary(activeChild.id);
      loadChildFees(activeChild.id);
      loadChildResults(activeChild.id);
    });
    return () => {
      ignore = true;
    };
  }, [canLoadParent, activeChild?.id, loadChildSummary, loadChildFees, loadChildResults]);

  // Reload attendance when child or month/year changes
  useEffect(() => {
    if (!canLoadParent || !activeChild?.id) return;
    let ignore = false;
    Promise.resolve().then(() => {
      if (ignore) return;
      loadChildAttendance(activeChild.id, attendanceMonth, attendanceYear);
    });
    return () => {
      ignore = true;
    };
  }, [canLoadParent, activeChild?.id, attendanceMonth, attendanceYear, loadChildAttendance]);

  // Official Fee Receipt Modal loader
  const handleOpenReceipt = async (feeId) => {
    if (!activeChild?.id || !feeId) return;
    setReceiptModal({ open: true, loading: true, data: null, error: "" });
    try {
      const res = await parentService.getChildFeeReceipt(activeChild.id, feeId);
      setReceiptModal({
        open: true,
        loading: false,
        data: res?.data || null,
        error: "",
      });
    } catch (err) {
      setReceiptModal({
        open: true,
        loading: false,
        data: null,
        error: err?.message || "Failed to load official fee receipt.",
      });
    }
  };

  // Official Report Card Modal loader
  const handleOpenReportCard = async (examId) => {
    if (!activeChild?.id || !examId) return;
    setIsLoadingReportCard(true);
    try {
      const res = await parentService.getChildReportCard(activeChild.id, examId);
      setViewingReportCard(res?.data || null);
    } catch (err) {
      toast.error(err?.message || "Failed to load report card.");
    } finally {
      setIsLoadingReportCard(false);
    }
  };

  // Mark notice read on expand
  const handleToggleNotice = async (noticeId, alreadyRead) => {
    const isCurrentlyExpanded = expandedNoticeId === noticeId;
    setExpandedNoticeId(isCurrentlyExpanded ? null : noticeId);

    if (!isCurrentlyExpanded && !alreadyRead) {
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

  const unreadNoticesCount = useMemo(
    () => notices.filter((n) => !n.isRead && !n.is_read).length,
    [notices]
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#0B1020] dark:text-slate-100 pb-28 md:pb-12">
      <div className="mx-auto max-w-3xl px-4 pt-4 sm:pt-6">
        <ParentHeader
          academyContact={academyContact}
          activeChild={activeChild}
          onLogout={logout}
        />

        {isLoadingChildren ? (
          <div className="mt-4 h-48 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        ) : childrenError ? (
          childrenErrorStatus === 403 ? (
            <div className="mt-8">
              <AccessDeniedCard
                title="Access Denied (403 Forbidden)"
                message={childrenError || "You do not have permission to access this portal."}
                actionHref="/dashboard"
                actionLabel="Return to Dashboard"
              />
            </div>
          ) : (
            <Card className="mt-8 p-8 text-center border-rose-200 dark:border-rose-900/50 space-y-3">
              <AlertCircle className="h-9 w-9 text-rose-500 mx-auto" />
              <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                Could not load your children&apos;s profiles
              </h3>
              <p className="text-xs text-slate-500">{childrenError}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={loadChildrenAndContact}
                leftIcon={RefreshCw}
              >
                Try Again
              </Button>
            </Card>
          )
        ) : !activeChild ? (
          <Card className="mt-8 p-8 text-center border-dashed border-2 max-w-md mx-auto shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 mb-4">
              <GraduationCap className="h-7 w-7" />
            </div>
            <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
              No Student Profile Linked Yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              No enrolled students are currently linked to your mobile number (
              {user?.phone || "your phone"}). Please contact academy administration to verify your parent phone number.
            </p>
            {academyContact?.whatsAppLink && (
              <div className="mt-6">
                <a
                  href={academyContact.whatsAppLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Contact Academy on WhatsApp</span>
                </a>
              </div>
            )}
          </Card>
        ) : (
          <>
            <ChildSwitcher
              childrenList={childrenList}
              selectedChildId={activeChild.id}
              onSelectChild={(id) => setSelectedChildId(id)}
              activeChild={activeChild}
              childSummary={childSummary}
              isLoadingSummary={isLoadingSummary}
              attendanceData={attendanceData}
              feesData={feesData}
              resultsData={resultsData}
            />

            {/* Navigation Tabs */}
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
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={`parent-tab-${tab.id}`}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "relative flex items-center gap-1.5 py-3 px-2 sm:px-3 text-xs sm:text-sm font-semibold transition-colors min-h-[44px] cursor-pointer",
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

            {/* Active Tab Panel */}
            <div className="mt-5">
              <AnimatePresence mode="wait">
                {activeTab === "attendance" && (
                  <ParentAttendanceTab
                    attendanceData={attendanceData}
                    selectedMonth={attendanceMonth}
                    selectedYear={attendanceYear}
                    onChangeMonthYear={(m, y) => {
                      setAttendanceMonth(m);
                      setAttendanceYear(y);
                    }}
                    isLoading={isLoadingAttendance}
                    error={attendanceError}
                    onRetry={() =>
                      loadChildAttendance(activeChild.id, attendanceMonth, attendanceYear)
                    }
                  />
                )}

                {activeTab === "fees" && (
                  <ParentFeesTab
                    feesData={feesData}
                    academyContact={academyContact}
                    isLoading={isLoadingFees}
                    error={feesError}
                    onRetry={() => loadChildFees(activeChild.id)}
                    onOpenReceipt={handleOpenReceipt}
                    receiptModal={receiptModal}
                    onCloseReceipt={() =>
                      setReceiptModal({ open: false, loading: false, data: null, error: "" })
                    }
                  />
                )}

                {activeTab === "results" && (
                  <ParentResultsTab
                    resultsData={resultsData}
                    isLoading={isLoadingResults}
                    error={resultsError}
                    onRetry={() => loadChildResults(activeChild.id)}
                    onOpenReportCard={handleOpenReportCard}
                    isLoadingReportCard={isLoadingReportCard}
                    viewingReportCard={viewingReportCard}
                    onCloseReportCard={() => setViewingReportCard(null)}
                  />
                )}

                {activeTab === "notices" && (
                  <ParentNoticesTab
                    notices={notices}
                    expandedNoticeId={expandedNoticeId}
                    onToggleNotice={handleToggleNotice}
                    isLoading={isLoadingNotices}
                    error={noticesError}
                    onRetry={loadNotices}
                  />
                )}
              </AnimatePresence>
            </div>
          </>
        )}

        {/* Fixed Mobile Bottom Navigation Bar */}
        <div className="fixed bottom-0 left-0 right-0 z-40 block md:hidden border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#131A2E]/95 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <nav className="flex items-center justify-around px-2 pt-1.5">
            {[
              { id: "attendance", label: "Attendance", icon: CalendarCheck },
              { id: "fees", label: "Fees", icon: Wallet },
              { id: "results", label: "Results", icon: Award },
              { id: "notices", label: "Notices", icon: Bell },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={`parent-bottom-tab-${item.id}`}
                  type="button"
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
    </div>
  );
}
