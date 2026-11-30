"use client";

import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarCheck,
  History,
  CheckCheck,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  AlertTriangle,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Trophy,
  Calendar as CalendarIcon,
  Search,
  Filter,
  ArrowRight,
  ExternalLink,
  Sparkles,
  Loader2,
  Download,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useApi } from "@/hooks/useApi";
import { classService } from "@/services/classService";
import { attendanceService } from "@/services/attendanceService";
import { reminderService } from "@/services/reminderService";

// Helper to get today in YYYY-MM-DD
function getTodayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Timezone-safe date arithmetic
function addDaysToDateStr(dateStr, days) {
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    dateObj.setUTCDate(dateObj.getUTCDate() + days);
    const nextY = dateObj.getUTCFullYear();
    const nextM = String(dateObj.getUTCMonth() + 1).padStart(2, "0");
    const nextD = String(dateObj.getUTCDate()).padStart(2, "0");
    return `${nextY}-${nextM}-${nextD}`;
  } catch {
    return dateStr;
  }
}

// Format date string for display (e.g. "Thu, 05 Nov 2026")
function formatDateFriendly(dateStr) {
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(dateObj);
  } catch {
    return dateStr;
  }
}

const STATUS_TYPES = [
  { id: "present", label: "P", fullLabel: "Present", color: "emerald", border: "border-emerald-500", bg: "bg-emerald-500 text-white" },
  { id: "late", label: "L", fullLabel: "Late", color: "amber", border: "border-amber-500", bg: "bg-amber-500 text-white" },
  { id: "absent", label: "A", fullLabel: "Absent", color: "rose", border: "border-rose-500", bg: "bg-rose-500 text-white" },
  { id: "leave", label: "LV", fullLabel: "Leave", color: "indigo", border: "border-indigo-500", bg: "bg-indigo-500 text-white" },
];

export default function AttendancePage() {
  const toast = useToast();

  // Active view tab: "mark" or "history"
  const [activeTab, setActiveTab] = useState("mark");

  // Selected date state
  const [currentDate, setCurrentDate] = useState(getTodayDateStr);

  // Class Selection
  const { data: classesData, loading: classesLoading } = useApi("classes", () =>
    classService.getClasses()
  );
  const classesList = useMemo(() => (Array.isArray(classesData) ? classesData : []), [classesData]);

  const [selectedClassId, setSelectedClassId] = useState("");

  // Automatically select first class once loaded
  useEffect(() => {
    if (classesList.length > 0 && !selectedClassId) {
      setSelectedClassId(String(classesList[0].id));
    }
  }, [classesList, selectedClassId]);

  // Attendance state for the active class and date
  const [attendanceMap, setAttendanceMap] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [notifyingStudentId, setNotifyingStudentId] = useState(null);

  // Month & Year state for History Heatmap
  const [historyMonth, setHistoryMonth] = useState(() => new Date().getMonth() + 1);
  const [historyYear, setHistoryYear] = useState(() => new Date().getFullYear());

  // 1. Fetch Class Attendance for Selected Date
  const attendanceQueryKey = selectedClassId && currentDate
    ? `attendance-${selectedClassId}-${currentDate}`
    : null;

  const {
    data: attendanceData,
    loading: attendanceLoading,
    error: attendanceError,
    refetch: refetchAttendance,
  } = useApi(attendanceQueryKey, () =>
    attendanceService.getClassAttendance(selectedClassId, currentDate)
  );

  const studentsList = useMemo(() => {
    if (!attendanceData?.students || !Array.isArray(attendanceData.students)) return [];
    return attendanceData.students.map((st, idx) => {
      const sId = st.student_id || st.studentId || st.id || idx + 1;
      return {
        ...st,
        id: sId,
        studentId: sId,
        student_id: sId,
        name: st.name || st.student_name || "Student",
        student_name: st.student_name || st.name || "Student",
        rollNo: st.rollNo || st.roll_no || st.rollNumber || `R-${idx + 1}`,
        roll_no: st.roll_no || st.rollNo || st.rollNumber || `R-${idx + 1}`,
      };
    });
  }, [attendanceData]);

  // Sync attendanceData from server into local attendanceMap
  useEffect(() => {
    if (attendanceData?.students) {
      const map = {};
      attendanceData.students.forEach((st, idx) => {
        const sId = st.student_id || st.studentId || st.id || idx + 1;
        if (st.status) {
          map[sId] = st.status.toLowerCase();
        }
      });
      setAttendanceMap(map);
    }
  }, [attendanceData]);

  // 2. Fetch Monthly History for Heatmap
  const historyQueryKey = selectedClassId && activeTab === "history"
    ? `attendance-history-${selectedClassId}-${historyMonth}-${historyYear}`
    : null;

  const {
    data: historyData,
    loading: historyLoading,
    refetch: refetchHistory,
  } = useApi(historyQueryKey, () =>
    attendanceService.getHistory({
      classId: selectedClassId,
      month: historyMonth,
      year: historyYear,
    })
  );

  // Handle single student status toggle
  const handleStatusChange = (studentId, newStatus) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: newStatus,
    }));
  };

  // Mark all present
  const handleMarkAllPresent = () => {
    const updated = {};
    studentsList.forEach((st, idx) => {
      const sId = st.student_id || st.studentId || st.id || idx + 1;
      updated[sId] = "present";
    });
    setAttendanceMap(updated);
    toast.success(`Marked all ${studentsList.length} students as Present.`);
  };

  // Save Attendance to Backend
  const handleSaveAttendance = async () => {
    if (!selectedClassId) return;

    setIsSaving(true);
    try {
      const records = studentsList.map((st, idx) => {
        const sId = st.student_id || st.studentId || st.id || idx + 1;
        return {
          studentId: Number(sId),
          status: attendanceMap[sId] || "present",
        };
      });

      await attendanceService.markAttendance({
        classId: Number(selectedClassId),
        date: currentDate,
        records,
      });

      setShowConfetti(true);
      toast.success(`Attendance saved for ${formatDateFriendly(currentDate)}.`);
      refetchAttendance();
      setTimeout(() => setShowConfetti(false), 2000);
    } catch (err) {
      toast.error(err.message || "Failed to save attendance.");
    } finally {
      setIsSaving(false);
    }
  };

  // WhatsApp Alert for Absent Student
  const handleSendWhatsAppAlert = async (student) => {
    const sId = student.studentId || student.id;
    setNotifyingStudentId(sId);
    try {
      const res = await reminderService.previewAbsent({
        classId: Number(selectedClassId),
        date: currentDate,
      });

      const items = res.data || [];
      const match = items.find((item) => item.studentId === Number(sId));
      if (match?.waLink) {
        window.open(match.waLink, "_blank");
        toast.success(`WhatsApp absence alert opened for ${student.name}.`);
      } else {
        // Fallback standard direct WhatsApp link
        const phone = (student.parentPhone || student.phone || "").replace(/[^0-9]/g, "");
        const waPhone = phone.startsWith("0") ? "92" + phone.slice(1) : phone;
        const msg = encodeURIComponent(
          `Assalam o Alaikum, ${student.name} was marked ABSENT on ${currentDate}. Please contact academy administration if this was unexpected.`
        );
        window.open(`https://wa.me/${waPhone}?text=${msg}`, "_blank");
        toast.success(`WhatsApp absence notice link opened.`);
      }
    } catch (err) {
      toast.error(err.message || "Failed to build WhatsApp notice link.");
    } finally {
      setNotifyingStudentId(null);
    }
  };

  // CSV Export for monthly records
  const handleExportMonthly = async () => {
    if (!selectedClassId) return;
    try {
      await attendanceService.exportMonthly(selectedClassId, historyMonth, historyYear);
      toast.success("Attendance sheet downloaded as CSV.");
    } catch (err) {
      toast.error(err.message || "Export failed.");
    }
  };

  // Computed summary for the active date
  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let leave = 0;

    studentsList.forEach((st) => {
      const sId = st.studentId || st.id;
      const stStatus = attendanceMap[sId] || "present";
      if (stStatus === "present") present++;
      else if (stStatus === "absent") absent++;
      else if (stStatus === "late") late++;
      else if (stStatus === "leave") leave++;
    });

    const total = studentsList.length;
    const rate = total > 0 ? Math.round(((present + late * 0.5) / total) * 100) : 0;
    return { present, absent, late, leave, total, rate };
  }, [studentsList, attendanceMap]);

  return (
    <div className="space-y-6 pb-28 md:pb-20">
      {/* 1. Header & Tab Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Daily Attendance
            </h1>
            <Badge variant="info" className="text-xs">
              {studentsList.length} Students
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Quickly mark daily student presence and review monthly attendance calendar heatmaps.
          </p>
        </div>

        {/* Tab Toggle Pills */}
        <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800 self-start sm:self-auto">
          <button
            onClick={() => setActiveTab("mark")}
            className={cn(
              "relative flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors min-h-[44px]",
              activeTab === "mark"
                ? "text-slate-900 dark:text-slate-100"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            {activeTab === "mark" && (
              <motion.div
                layoutId="attendance-active-tab"
                className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-[#131A2E]"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-primary-600 dark:text-primary-400" />
              <span>Mark Attendance</span>
            </span>
          </button>

          <button
            onClick={() => setActiveTab("history")}
            className={cn(
              "relative flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors min-h-[44px]",
              activeTab === "history"
                ? "text-slate-900 dark:text-slate-100"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            {activeTab === "history" && (
              <motion.div
                layoutId="attendance-active-tab"
                className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-[#131A2E]"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              <History className="h-4 w-4 text-accent-600 dark:text-accent-400" />
              <span>Monthly History</span>
            </span>
          </button>
        </div>
      </div>

      {/* 2. Top Controls Bar: Class Selection & Date Picker */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Class Select Dropdown */}
          <div className="w-full lg:w-72">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Select Batch / Class
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
            >
              {classesList.map((cls) => (
                <option key={cls.id} value={String(cls.id)}>
                  {cls.name} ({cls.totalStudents || 0} students)
                </option>
              ))}
            </select>
          </div>

          {/* Date Picker Controls (For "mark" tab) */}
          {activeTab === "mark" ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 p-1 dark:border-slate-800 dark:bg-slate-900/60">
                <button
                  type="button"
                  onClick={() => setCurrentDate((prev) => addDaysToDateStr(prev, -1))}
                  title="Previous Day"
                  className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="px-3 text-center min-w-[140px]">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    {formatDateFriendly(currentDate)}
                  </span>
                  <input
                    type="date"
                    value={currentDate}
                    onChange={(e) => setCurrentDate(e.target.value)}
                    className="text-[11px] text-slate-400 bg-transparent border-none p-0 text-center cursor-pointer focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentDate((prev) => addDaysToDateStr(prev, 1))}
                  title="Next Day"
                  className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleMarkAllPresent}
                leftIcon={CheckCheck}
                className="text-xs font-semibold"
              >
                Mark All Present
              </Button>
            </div>
          ) : (
            /* Month & Year Controls (For "history" tab) */
            <div className="flex items-center gap-2.5">
              <select
                value={historyMonth}
                onChange={(e) => setHistoryMonth(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {new Date(2026, i, 1).toLocaleString("default", { month: "long" })}
                  </option>
                ))}
              </select>

              <select
                value={historyYear}
                onChange={(e) => setHistoryYear(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value={2026}>2026</option>
                <option value={2025}>2025</option>
              </select>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportMonthly}
                leftIcon={Download}
                className="text-xs"
              >
                Export CSV
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* 3. TAB 1: MARK ATTENDANCE TABLE */}
      {activeTab === "mark" && (
        <div className="space-y-6">
          {/* Summary Metric Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Card className="p-3 text-center">
              <p className="text-[11px] font-medium text-slate-400">Total</p>
              <p className="text-xl font-extrabold text-slate-800 dark:text-slate-100">{summary.total}</p>
            </Card>
            <Card className="p-3 text-center">
              <p className="text-[11px] font-medium text-emerald-500">Present</p>
              <p className="text-xl font-extrabold text-emerald-600">{summary.present}</p>
            </Card>
            <Card className="p-3 text-center">
              <p className="text-[11px] font-medium text-rose-500">Absent</p>
              <p className="text-xl font-extrabold text-rose-600">{summary.absent}</p>
            </Card>
            <Card className="p-3 text-center">
              <p className="text-[11px] font-medium text-amber-500">Late</p>
              <p className="text-xl font-extrabold text-amber-600">{summary.late}</p>
            </Card>
            <Card className="p-3 text-center col-span-2 sm:col-span-1">
              <p className="text-[11px] font-medium text-indigo-500">Presence %</p>
              <p className="text-xl font-extrabold text-indigo-600">{summary.rate}%</p>
            </Card>
          </div>

          {/* Student Roster Table */}
          {attendanceLoading ? (
            <Card className="p-6">
              <div className="space-y-3 animate-pulse">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            </Card>
          ) : studentsList.length === 0 ? (
            <Card className="p-12 text-center">
              <Users className="h-12 w-12 text-slate-300 mx-auto mb-2" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No active students in this class
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Admit students to this class batch to begin marking daily attendance.
              </p>
            </Card>
          ) : (
            <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Roll No</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Student Name</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-center">Status</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-right">Parent Alert</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {studentsList.map((st, idx) => {
                      const sId = st.student_id || st.studentId || st.id || idx + 1;
                      const activeStatus = attendanceMap[sId] || "present";
                      const isAbsent = activeStatus === "absent";

                      return (
                        <tr key={`att-row-${sId}-${idx}`} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-mono font-bold text-slate-600 dark:text-slate-400">
                            {st.rollNo || st.roll_no || st.rollNumber || "N/A"}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                            {st.name || st.student_name}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                              {STATUS_TYPES.map((type) => {
                                const isSelected = activeStatus === type.id;
                                return (
                                  <button
                                    key={type.id}
                                    type="button"
                                    onClick={() => handleStatusChange(sId, type.id)}
                                    className={cn(
                                      "px-3 py-1.5 rounded-lg font-bold text-xs transition-all cursor-pointer",
                                      isSelected
                                        ? type.bg + " shadow-sm scale-105"
                                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                                    )}
                                  >
                                    {type.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {isAbsent ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleSendWhatsAppAlert(st)}
                                isLoading={notifyingStudentId === sId}
                                leftIcon={MessageCircle}
                                className="h-7 text-xs text-rose-600 hover:text-rose-700 border-rose-200"
                              >
                                Notify WhatsApp
                              </Button>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bottom Sticky Action Bar */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Attendance is saved directly to academy database records.
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSaveAttendance}
                  isLoading={isSaving}
                  leftIcon={CheckCircle2}
                  className="shadow-md shadow-primary-500/20"
                >
                  Save Attendance
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* 4. TAB 2: MONTHLY HISTORY HEATMAP */}
      {activeTab === "history" && (
        <div className="space-y-6">
          {historyLoading ? (
            <Card className="p-8">
              <div className="space-y-4 animate-pulse">
                <Skeleton className="h-8 w-64 rounded-xl" />
                <Skeleton className="h-64 w-full rounded-2xl" />
              </div>
            </Card>
          ) : !historyData || !historyData.days ? (
            <Card className="p-12 text-center">
              <CalendarIcon className="h-12 w-12 text-slate-300 mx-auto mb-2" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No attendance logs found for this period
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Mark attendance on active dates to generate the monthly attendance calendar.
              </p>
            </Card>
          ) : (
            <Card className="p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-heading text-base font-bold text-slate-900 dark:text-white">
                    Attendance Calendar Matrix
                  </h3>
                  <p className="text-xs text-slate-400">
                    Daily percentage breakdown for {new Date(historyYear, historyMonth - 1).toLocaleString("default", { month: "long" })}, {historyYear}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <span>Class Average: <strong className="text-primary-600 font-mono">{historyData.summary?.averagePercent || 0}%</strong></span>
                  <span>Best Day: <strong className="text-emerald-600 font-mono">{historyData.summary?.bestDay || "N/A"}</strong></span>
                </div>
              </div>

              {/* Heatmap Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3 pt-6">
                {historyData.days.map((d, dIdx) => {
                  const pct = Math.round(Number(d.percent || 0));
                  const isMarked = d.percent !== null && d.percent !== undefined;

                  return (
                    <div
                      key={`day-${d.date || dIdx}`}
                      className={cn(
                        "p-3 rounded-2xl border text-center transition-all",
                        isMarked && pct >= 85
                          ? "bg-emerald-50/80 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800"
                          : isMarked && pct >= 70
                          ? "bg-amber-50/80 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800"
                          : isMarked
                          ? "bg-rose-50/80 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800"
                          : "bg-slate-50 border-slate-200/60 dark:bg-slate-900 dark:border-slate-800"
                      )}
                    >
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        Day {d.day || d.date.slice(8)}
                      </p>
                      <p className={cn(
                        "text-lg font-extrabold font-mono mt-1",
                        isMarked && pct >= 85
                          ? "text-emerald-700 dark:text-emerald-300"
                          : isMarked && pct >= 70
                          ? "text-amber-700 dark:text-amber-300"
                          : isMarked
                          ? "text-rose-700 dark:text-rose-300"
                          : "text-slate-400"
                      )}>
                        {isMarked ? `${pct}%` : "—"}
                      </p>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        {isMarked ? `${d.totalPresent || 0} present` : "No class"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
