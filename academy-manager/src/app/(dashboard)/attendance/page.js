"use client";

import { useState, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import {
  CalendarCheck,
  History,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  AlertTriangle,
  Users,
  CheckCircle2,
  AlertCircle,
  Calendar as CalendarIcon,
  Download,
  RefreshCw,
  Pencil,
  BarChart3,
  Lock,
  Search,
  Eye,
  Info,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { Input } from "@/components/ui/Input";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { useApi } from "@/hooks/useApi";
import { classService } from "@/services/classService";
import { attendanceService } from "@/services/attendanceService";
import { reminderService } from "@/services/reminderService";

function getTodayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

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

function formatDateFriendly(dateStr) {
  if (!dateStr) return "N/A";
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
  { id: "present", label: "P", fullLabel: "Present", bg: "bg-emerald-500 text-white" },
  { id: "late", label: "L", fullLabel: "Late", bg: "bg-amber-500 text-white" },
  { id: "absent", label: "A", fullLabel: "Absent", bg: "bg-rose-500 text-white" },
  { id: "leave", label: "LV", fullLabel: "Leave", bg: "bg-indigo-500 text-white" },
];

const STATUS_BADGE_MAP = {
  present: { label: "Present", variant: "success" },
  late: { label: "Late", variant: "warning" },
  absent: { label: "Absent", variant: "danger" },
  leave: { label: "Leave", variant: "info" },
};

export default function AttendancePage() {
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();

  const canAccessAttendance = !authLoading && Boolean(user) && user.role !== "parent";
  const isTeacher = !authLoading && user?.role === "teacher";
  const canEditSingleRecord = !authLoading && (user?.role === "owner" || user?.role === "staff");

  // Active tab: "mark" | "history" | "summary"
  const [activeTab, setActiveTab] = useState("mark");

  // Date state
  const todayDateStr = useMemo(() => getTodayDateStr(), []);
  const [currentDate, setCurrentDate] = useState(todayDateStr);

  // Month & Year state for History & Summary
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const yearOptions = useMemo(() => [currentYear - 1, currentYear, currentYear + 1], [currentYear]);
  const [historyMonth, setHistoryMonth] = useState(() => new Date().getMonth() + 1);
  const [historyYear, setHistoryYear] = useState(() => new Date().getFullYear());

  // 1. Fetch Classes (backend already filters to teacher's assigned classes if role === "teacher")
  const {
    data: classesData,
    loading: classesLoading,
    error: classesError,
    refetch: refetchClasses,
  } = useApi(canAccessAttendance ? "classes" : null, () => classService.getClasses());

  const classesList = useMemo(
    () => (Array.isArray(classesData) ? classesData : []),
    [classesData]
  );

  const [selectedClassId, setSelectedClassId] = useState("");
  const effectiveClassId = useMemo(() => {
    if (selectedClassId && classesList.some((c) => String(c.id) === String(selectedClassId))) {
      return String(selectedClassId);
    }
    return classesList.length > 0 ? String(classesList[0].id) : "";
  }, [classesList, selectedClassId]);

  const activeClassObj = useMemo(
    () => classesList.find((c) => String(c.id) === effectiveClassId) || null,
    [classesList, effectiveClassId]
  );

  const dateKey = effectiveClassId && currentDate ? `${effectiveClassId}:${currentDate}` : "";

  // Draft overrides keyed by `${classId}:${date}` -> { statuses: {}, notes: {} }
  const [draftsByKey, setDraftsByKey] = useState({});
  // Unlock toggle when attendance for that date is already marked
  const [unlockedDates, setUnlockedDates] = useState({});

  // Double-submit guard (synchronous ref + loading state)
  const submitLockRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [notifyingStudentId, setNotifyingStudentId] = useState(null);

  // Single-record Edit Modal (owner/staff -> PATCH /attendance/:id)
  const [editingRecord, setEditingRecord] = useState(null);
  const [editRecordStatus, setEditRecordStatus] = useState("present");
  const [editRecordNote, setEditRecordNote] = useState("");
  const [editRecordError, setEditRecordError] = useState("");
  const [isUpdatingRecord, setIsUpdatingRecord] = useState(false);
  const editLockRef = useRef(false);

  // History day modal (GET /attendance/history/day)
  const [dayDetailModal, setDayDetailModal] = useState(null); // { date, loading, data, error }

  // Summary search & filter & student modal (GET /attendance/student/:studentId)
  const [summarySearch, setSummarySearch] = useState("");
  const [lowAttendanceOnly, setLowAttendanceOnly] = useState(false);
  const [studentDetailModal, setStudentDetailModal] = useState(null); // { studentName, loading, data, error }

  // 2. Fetch Class Attendance for Selected Date
  const attendanceQueryKey =
    effectiveClassId && currentDate ? `attendance-${effectiveClassId}-${currentDate}` : null;

  const {
    data: attendanceData,
    loading: attendanceLoading,
    error: attendanceError,
    refetch: refetchAttendance,
  } = useApi(attendanceQueryKey, () =>
    attendanceService.getClassAttendance(effectiveClassId, currentDate)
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
        rollNo: st.rollNo || st.roll_no || st.rollNumber || `R-${idx + 1}`,
      };
    });
  }, [attendanceData]);

  // Detect whether attendance has already been marked on this date
  const markedCount = useMemo(
    () => studentsList.filter((s) => Boolean(s.attendance_id || s.status)).length,
    [studentsList]
  );
  const isAlreadyMarked = markedCount > 0;
  const isPartiallyMarked = isAlreadyMarked && markedCount < studentsList.length;
  const isEditingMarked = Boolean(dateKey && unlockedDates[dateKey]);
  const isBulkEditable = !isAlreadyMarked || isEditingMarked;
  const isFutureDate = Boolean(currentDate && currentDate > todayDateStr);
  const isSundayDate = Boolean(attendanceData?.isSunday);

  const firstMarkedAt = useMemo(() => {
    const rec = studentsList.find((s) => s.marked_at);
    return rec?.marked_at ? new Date(rec.marked_at).toLocaleString("en-GB") : null;
  }, [studentsList]);

  // Effective status & note maps merged cleanly from server + current draft
  const currentDraft = draftsByKey[dateKey] || { statuses: {}, notes: {} };

  const effectiveStatusMap = useMemo(() => {
    const map = {};
    studentsList.forEach((st) => {
      const sId = st.studentId;
      map[sId] =
        currentDraft.statuses[sId] ??
        (st.status ? st.status.toLowerCase() : "present");
    });
    return map;
  }, [studentsList, currentDraft.statuses]);

  const effectiveNoteMap = useMemo(() => {
    const map = {};
    studentsList.forEach((st) => {
      const sId = st.studentId;
      map[sId] = currentDraft.notes[sId] ?? (st.note || "");
    });
    return map;
  }, [studentsList, currentDraft.notes]);

  const hasUnsavedChanges = useMemo(() => {
    if (!isAlreadyMarked) return studentsList.length > 0;
    return studentsList.some((st) => {
      const sId = st.studentId;
      const serverStatus = st.status ? st.status.toLowerCase() : null;
      const serverNote = st.note || "";
      return (
        effectiveStatusMap[sId] !== serverStatus ||
        (effectiveNoteMap[sId] || "") !== serverNote
      );
    });
  }, [isAlreadyMarked, studentsList, effectiveStatusMap, effectiveNoteMap]);

  // 3. Fetch Monthly History (Heatmap)
  const historyQueryKey =
    effectiveClassId && activeTab === "history"
      ? `attendance-history-${effectiveClassId}-${historyMonth}-${historyYear}`
      : null;

  const {
    data: historyData,
    loading: historyLoading,
    error: historyError,
    refetch: refetchHistory,
  } = useApi(historyQueryKey, () =>
    attendanceService.getHistory({
      classId: effectiveClassId,
      month: historyMonth,
      year: historyYear,
    })
  );

  // 4. Fetch Monthly Class Summary Report
  const reportQueryKey =
    effectiveClassId && activeTab === "summary"
      ? `attendance-report-${effectiveClassId}-${historyMonth}-${historyYear}`
      : null;

  const {
    data: reportData,
    loading: reportLoading,
    error: reportError,
    refetch: refetchReport,
  } = useApi(reportQueryKey, () =>
    attendanceService.getMonthlyReport({
      classId: effectiveClassId,
      month: historyMonth,
      year: historyYear,
    })
  );

  // Handlers for updating draft status & notes
  const handleStatusChange = (studentId, newStatus) => {
    if (!dateKey || !isBulkEditable || isFutureDate) return;
    setSaveError("");
    setDraftsByKey((prev) => {
      const existing = prev[dateKey] || { statuses: {}, notes: {} };
      return {
        ...prev,
        [dateKey]: {
          ...existing,
          statuses: { ...existing.statuses, [studentId]: newStatus },
        },
      };
    });
  };

  const handleNoteChange = (studentId, newNote) => {
    if (!dateKey || !isBulkEditable || isFutureDate) return;
    setDraftsByKey((prev) => {
      const existing = prev[dateKey] || { statuses: {}, notes: {} };
      return {
        ...prev,
        [dateKey]: {
          ...existing,
          notes: { ...existing.notes, [studentId]: newNote },
        },
      };
    });
  };

  const handleMarkAllPresent = () => {
    if (!dateKey || !isBulkEditable || isFutureDate || studentsList.length === 0) return;
    const statuses = {};
    studentsList.forEach((st) => {
      statuses[st.studentId] = "present";
    });
    setDraftsByKey((prev) => {
      const existing = prev[dateKey] || { statuses: {}, notes: {} };
      return {
        ...prev,
        [dateKey]: { ...existing, statuses },
      };
    });
    toast.success(`Set all ${studentsList.length} students to Present.`);
  };

  const handleToggleEditMarked = () => {
    if (!dateKey) return;
    setSaveError("");
    setUnlockedDates((prev) => {
      const nextUnlock = !prev[dateKey];
      if (!nextUnlock) {
        // Discarding edits restores server values cleanly
        setDraftsByKey((d) => {
          const copy = { ...d };
          delete copy[dateKey];
          return copy;
        });
      }
      return { ...prev, [dateKey]: nextUnlock };
    });
  };

  // Save Bulk Attendance with synchronous double-submit lock
  const handleSaveAttendance = async () => {
    if (
      submitLockRef.current ||
      isSaving ||
      !effectiveClassId ||
      studentsList.length === 0 ||
      isFutureDate ||
      !isBulkEditable
    ) {
      return;
    }

    if (isAlreadyMarked && !hasUnsavedChanges) {
      toast.info("No changes to save.");
      return;
    }

    submitLockRef.current = true;
    setIsSaving(true);
    setSaveError("");
    try {
      const records = studentsList.map((st) => ({
        studentId: Number(st.studentId),
        status: effectiveStatusMap[st.studentId] || "present",
        note: (effectiveNoteMap[st.studentId] || "").trim() || null,
      }));

      await attendanceService.markAttendance({
        classId: Number(effectiveClassId),
        date: currentDate,
        records,
      });

      toast.success(
        isAlreadyMarked
          ? `Attendance updated for ${formatDateFriendly(currentDate)}.`
          : `Attendance saved for ${formatDateFriendly(currentDate)}.`
      );

      // Clear draft & lock marked state to prevent accidental re-submission
      if (dateKey) {
        setDraftsByKey((prev) => {
          const copy = { ...prev };
          delete copy[dateKey];
          return copy;
        });
        setUnlockedDates((prev) => ({ ...prev, [dateKey]: false }));
      }

      await Promise.all([
        refetchAttendance(),
        historyQueryKey ? refetchHistory() : Promise.resolve(),
        reportQueryKey ? refetchReport() : Promise.resolve(),
      ]);
    } catch (err) {
      const msg = err?.message || "Failed to save attendance.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      submitLockRef.current = false;
      setIsSaving(false);
    }
  };

  // Single-record Edit (Owner/Staff only -> PATCH /attendance/:id)
  const handleOpenEditRecord = (st) => {
    if (!canEditSingleRecord || !st.attendance_id) return;
    setEditingRecord(st);
    setEditRecordStatus((st.status || "present").toLowerCase());
    setEditRecordNote(st.note || "");
    setEditRecordError("");
  };

  const handleSaveSingleRecord = async (e) => {
    e.preventDefault();
    if (editLockRef.current || isUpdatingRecord || !editingRecord?.attendance_id) return;

    editLockRef.current = true;
    setIsUpdatingRecord(true);
    setEditRecordError("");
    try {
      await attendanceService.updateRecord(editingRecord.attendance_id, {
        status: editRecordStatus,
        note: editRecordNote.trim() || null,
      });
      toast.success(`Updated attendance for ${editingRecord.name}.`);
      setEditingRecord(null);
      await Promise.all([
        refetchAttendance(),
        historyQueryKey ? refetchHistory() : Promise.resolve(),
        reportQueryKey ? refetchReport() : Promise.resolve(),
      ]);
    } catch (err) {
      const msg = err?.message || "Failed to update attendance record.";
      setEditRecordError(msg);
      toast.error(msg);
    } finally {
      editLockRef.current = false;
      setIsUpdatingRecord(false);
    }
  };

  // WhatsApp Alert for Absent Student
  const handleSendWhatsAppAlert = async (student) => {
    const sId = student.studentId || student.id;
    setNotifyingStudentId(sId);
    try {
      const res = await reminderService.previewAbsent({
        classId: Number(effectiveClassId),
        date: currentDate,
      });

      const items = res.data || [];
      const match = items.find((item) => Number(item.studentId) === Number(sId));
      if (match?.waLink) {
        window.open(match.waLink, "_blank");
        toast.success(`WhatsApp absence alert opened for ${student.name}.`);
      } else {
        const phone = (student.parentPhone || student.parent_phone || "").replace(/[^0-9]/g, "");
        if (!phone) {
          toast.error("Parent phone number is missing for this student.");
          return;
        }
        const waPhone = phone.startsWith("0") ? "92" + phone.slice(1) : phone;
        const msg = encodeURIComponent(
          `Assalam o Alaikum, ${student.name} was marked ABSENT on ${currentDate}. Please contact academy administration if this was unexpected.`
        );
        window.open(`https://wa.me/${waPhone}?text=${msg}`, "_blank");
        toast.success("WhatsApp absence notice link opened.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to build WhatsApp notice link.");
    } finally {
      setNotifyingStudentId(null);
    }
  };

  // History day breakdown modal
  const handleOpenDayBreakdown = async (dateStr) => {
    if (!effectiveClassId || !dateStr) return;
    setDayDetailModal({ date: dateStr, loading: true, data: null, error: "" });
    try {
      const res = await attendanceService.getDayHistory({
        classId: Number(effectiveClassId),
        date: dateStr,
      });
      setDayDetailModal({
        date: dateStr,
        loading: false,
        data: res?.data || res,
        error: "",
      });
    } catch (err) {
      setDayDetailModal({
        date: dateStr,
        loading: false,
        data: null,
        error: err?.message || "Failed to load daily breakdown.",
      });
    }
  };

  // Student monthly detail modal
  const handleOpenStudentDetail = async (studentRow) => {
    if (!studentRow?.studentId) return;
    setStudentDetailModal({
      studentName: studentRow.name,
      rollNo: studentRow.rollNo,
      loading: true,
      data: null,
      error: "",
    });
    try {
      const res = await attendanceService.getStudentAttendance(studentRow.studentId, {
        month: historyMonth,
        year: historyYear,
      });
      setStudentDetailModal({
        studentName: studentRow.name,
        rollNo: studentRow.rollNo,
        loading: false,
        data: res?.data || res,
        error: "",
      });
    } catch (err) {
      setStudentDetailModal({
        studentName: studentRow.name,
        rollNo: studentRow.rollNo,
        loading: false,
        data: null,
        error: err?.message || "Failed to load student attendance log.",
      });
    }
  };

  // CSV Export
  const handleExportMonthly = async () => {
    if (!effectiveClassId || isExporting) return;
    setIsExporting(true);
    try {
      await attendanceService.exportMonthly(effectiveClassId, historyMonth, historyYear);
      toast.success("Attendance report downloaded as CSV.");
    } catch (err) {
      toast.error(err?.message || "Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  // Daily computed summary for Mark Attendance tab
  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let leave = 0;

    studentsList.forEach((st) => {
      const stStatus = effectiveStatusMap[st.studentId] || "present";
      if (stStatus === "present") present++;
      else if (stStatus === "absent") absent++;
      else if (stStatus === "late") late++;
      else if (stStatus === "leave") leave++;
    });

    const total = studentsList.length;
    const countable = present + late + absent;
    const rate = countable > 0 ? Math.round(((present + late * 0.5) / countable) * 100) : 0;
    return { present, absent, late, leave, total, rate };
  }, [studentsList, effectiveStatusMap]);

  // Calendar grid days for Monthly History (maps backend `historyData.daily`)
  const calendarDays = useMemo(() => {
    const daysInMonth = new Date(Date.UTC(historyYear, historyMonth, 0)).getUTCDate();
    const dailyByDate = {};
    if (Array.isArray(historyData?.daily)) {
      historyData.daily.forEach((item) => {
        if (item.date) {
          dailyByDate[String(item.date).slice(0, 10)] = item;
        }
      });
    }

    const padM = String(historyMonth).padStart(2, "0");
    return Array.from({ length: daysInMonth }, (_, i) => {
      const dayNum = i + 1;
      const dateStr = `${historyYear}-${padM}-${String(dayNum).padStart(2, "0")}`;
      const record = dailyByDate[dateStr] || null;
      return {
        dayNum,
        dateStr,
        record,
      };
    });
  }, [historyData, historyMonth, historyYear]);

  // Filtered students for Monthly Summary tab
  const filteredReportStudents = useMemo(() => {
    const list = Array.isArray(reportData?.students) ? reportData.students : [];
    return list.filter((st) => {
      if (lowAttendanceOnly && !st.lowAttendance) return false;
      if (!summarySearch.trim()) return true;
      const q = summarySearch.toLowerCase();
      return (
        st.name?.toLowerCase().includes(q) ||
        String(st.rollNo || "").toLowerCase().includes(q) ||
        st.fatherName?.toLowerCase().includes(q)
      );
    });
  }, [reportData, summarySearch, lowAttendanceOnly]);

  if (classesLoading && classesList.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex justify-between items-center">
          <Skeleton className="h-10 w-56 rounded-xl" />
          <Skeleton className="h-10 w-64 rounded-xl" />
        </div>
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (classesError && classesList.length === 0) {
    if (classesError.status === 403) {
      return (
        <AccessDeniedCard
          message={classesError.message || "You do not have permission to view attendance."}
        />
      );
    }
    return (
      <Card className="p-8 text-center space-y-4">
        <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
          Failed to load classes
        </h3>
        <p className="text-xs text-slate-400 max-w-sm mx-auto">{classesError.message}</p>
        <Button variant="primary" size="sm" onClick={() => refetchClasses()} leftIcon={RefreshCw}>
          Retry
        </Button>
      </Card>
    );
  }

  if (classesList.length === 0) {
    return (
      <Card className="p-12 text-center space-y-3">
        <CalendarCheck className="h-12 w-12 text-slate-300 mx-auto" />
        <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
          {isTeacher ? "No Classes Assigned to You" : "No Classes Found"}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          {isTeacher
            ? "You can only mark attendance for classes assigned to you. Contact the academy administrator to assign a class."
            : "Create a class batch and enroll students before marking daily attendance."}
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6 pb-28 md:pb-20">
      {/* 1. Header & Tab Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Daily Attendance
            </h1>
            <Badge variant="info" className="text-xs">
              {studentsList.length} Students
            </Badge>
            {isTeacher && (
              <Badge variant="outline" className="text-xs">
                Assigned Classes Only
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Mark daily student presence, edit saved logs, and inspect monthly attendance history and summaries.
          </p>
        </div>

        {/* Tab Toggle Pills */}
        <div className="flex flex-wrap items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800 self-start lg:self-auto">
          {[
            { id: "mark", label: "Mark Attendance", icon: CalendarCheck },
            { id: "history", label: "Monthly History", icon: History },
            { id: "summary", label: "Class Summary", icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors min-h-[40px]",
                  active
                    ? "text-slate-900 dark:text-slate-100"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                )}
              >
                {active && (
                  <motion.div
                    layoutId="attendance-active-tab"
                    className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-[#131A2E]"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <Icon className="h-4 w-4 text-primary-600 dark:text-primary-400" />
                  <span>{tab.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Top Controls Bar: Class Selection & Date / Month Picker */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full lg:w-80">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Select Batch / Class
            </label>
            <select
              value={effectiveClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSaveError("");
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
            >
              {classesList.map((cls) => (
                <option key={cls.id} value={String(cls.id)}>
                  {cls.name} ({cls.student_count ?? cls.totalStudents ?? 0} students)
                </option>
              ))}
            </select>
          </div>

          {activeTab === "mark" ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 p-1 dark:border-slate-800 dark:bg-slate-900/60">
                <button
                  type="button"
                  onClick={() => {
                    setSaveError("");
                    setCurrentDate((prev) => addDaysToDateStr(prev, -1));
                  }}
                  title="Previous Day"
                  className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="px-3 text-center min-w-[150px]">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    {formatDateFriendly(currentDate)}
                  </span>
                  <input
                    type="date"
                    value={currentDate}
                    max={todayDateStr}
                    onChange={(e) => {
                      if (e.target.value) {
                        setSaveError("");
                        setCurrentDate(e.target.value);
                      }
                    }}
                    className="text-[11px] text-slate-400 bg-transparent border-none p-0 text-center cursor-pointer focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={currentDate >= todayDateStr}
                  onClick={() => {
                    setSaveError("");
                    setCurrentDate((prev) => addDaysToDateStr(prev, 1));
                  }}
                  title="Next Day"
                  className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {isBulkEditable && !isFutureDate && studentsList.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleMarkAllPresent}
                  leftIcon={CheckCheck}
                  className="text-xs font-semibold"
                >
                  Mark All Present
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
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
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={isExporting}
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

      {/* 3. TAB 1: MARK ATTENDANCE */}
      {activeTab === "mark" && (
        <div className="space-y-5">
          {/* Future Date Guard Warning */}
          {isFutureDate && (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-bold">Future Date Selected</p>
                <p className="mt-0.5">
                  Attendance cannot be marked for future dates ({formatDateFriendly(currentDate)}).
                  Select today or an earlier date.
                </p>
              </div>
            </div>
          )}

          {/* Sunday Notice */}
          {isSundayDate && !isFutureDate && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-bold">Sunday Schedule Notice</p>
                <p className="mt-0.5">
                  {formatDateFriendly(currentDate)} is a Sunday. Saving is only allowed if Sunday is
                  included in this batch&apos;s scheduled days.
                </p>
              </div>
            </div>
          )}

          {/* Already Marked Banner (clear message + Edit unlock toggle) */}
          {!attendanceLoading && !attendanceError && isAlreadyMarked && (
            <div
              className={cn(
                "flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-xs",
                isPartiallyMarked
                  ? "border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                  : "border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
              )}
            >
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className={cn(
                    "h-5 w-5 shrink-0 mt-0.5",
                    isPartiallyMarked
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  )}
                />
                <div className="space-y-0.5">
                  <p className="font-bold text-sm">
                    {isPartiallyMarked
                      ? `Attendance partially marked for ${formatDateFriendly(currentDate)}`
                      : `Attendance already marked for ${formatDateFriendly(currentDate)}`}
                  </p>
                  <p className="opacity-90">
                    {markedCount} of {studentsList.length} active students in{" "}
                    <strong>{activeClassObj?.name || "this class"}</strong> already have saved
                    records{firstMarkedAt ? ` (recorded ${firstMarkedAt})` : ""}.{" "}
                    {isEditingMarked
                      ? "Bulk edit mode is unlocked — adjust statuses or notes below and click Update Attendance."
                      : "Bulk submit is locked to prevent duplicate submission."}
                  </p>
                </div>
              </div>

              {!isFutureDate && (
                <Button
                  type="button"
                  size="sm"
                  variant={isEditingMarked ? "outline" : "primary"}
                  leftIcon={isEditingMarked ? Lock : Pencil}
                  onClick={handleToggleEditMarked}
                  className="shrink-0 text-xs font-semibold"
                >
                  {isEditingMarked ? "Lock / Cancel Edit" : "Edit Marked Attendance"}
                </Button>
              )}
            </div>
          )}

          {/* Save API Error Alert */}
          {saveError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{saveError}</span>
            </div>
          )}

          {/* Summary Metric Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <Card className="p-3 text-center">
              <p className="text-[11px] font-medium text-slate-400">Total</p>
              <p className="text-xl font-extrabold text-slate-800 dark:text-slate-100">
                {summary.total}
              </p>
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
            <Card className="p-3 text-center">
              <p className="text-[11px] font-medium text-indigo-500">Leave</p>
              <p className="text-xl font-extrabold text-indigo-600">{summary.leave}</p>
            </Card>
            <Card className="p-3 text-center">
              <p className="text-[11px] font-medium text-primary-500">Presence %</p>
              <p className="text-xl font-extrabold text-primary-600">{summary.rate}%</p>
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
          ) : attendanceError ? (
            <Card className="p-8 text-center space-y-3">
              <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                Failed to load attendance roster
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {attendanceError.message}
              </p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                leftIcon={RefreshCw}
                onClick={() => refetchAttendance()}
              >
                Retry
              </Button>
            </Card>
          ) : studentsList.length === 0 ? (
            <Card className="p-12 text-center">
              <Users className="h-12 w-12 text-slate-300 mx-auto mb-2" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No eligible students for {formatDateFriendly(currentDate)}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Active students admitted on or before this date will appear here.
              </p>
            </Card>
          ) : (
            <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">
                        Roll No
                      </th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">
                        Student Name
                      </th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-center">
                        Status
                      </th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">
                        Note
                      </th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {studentsList.map((st, idx) => {
                      const sId = st.studentId;
                      const activeStatus = effectiveStatusMap[sId] || "present";
                      const activeNote = effectiveNoteMap[sId] || "";
                      const isAbsent = activeStatus === "absent";
                      const isStudentMarked = Boolean(st.attendance_id || st.status);

                      return (
                        <tr
                          key={`att-row-${sId}-${idx}`}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-3 px-4 font-mono font-bold text-slate-600 dark:text-slate-400">
                            {st.rollNo}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {st.name}
                            </div>
                            {st.father_name && (
                              <div className="text-[11px] text-slate-400">
                                S/O {st.father_name}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div
                              className={cn(
                                "inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800",
                                (!isBulkEditable || isFutureDate) && "opacity-80"
                              )}
                            >
                              {STATUS_TYPES.map((type) => {
                                const isSelected = activeStatus === type.id;
                                return (
                                  <button
                                    key={type.id}
                                    type="button"
                                    disabled={!isBulkEditable || isFutureDate}
                                    onClick={() => handleStatusChange(sId, type.id)}
                                    title={type.fullLabel}
                                    className={cn(
                                      "px-3 py-1.5 rounded-lg font-bold text-xs transition-all",
                                      isBulkEditable && !isFutureDate
                                        ? "cursor-pointer"
                                        : "cursor-not-allowed",
                                      isSelected
                                        ? type.bg + " shadow-sm"
                                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                                    )}
                                  >
                                    {type.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-3 px-4 min-w-[160px]">
                            {isBulkEditable && !isFutureDate ? (
                              <input
                                type="text"
                                maxLength={255}
                                placeholder="Optional note..."
                                value={activeNote}
                                onChange={(e) => handleNoteChange(sId, e.target.value)}
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-primary-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                            ) : (
                              <span className="text-slate-500 dark:text-slate-400">
                                {activeNote || "—"}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canEditSingleRecord && isStudentMarked && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenEditRecord(st)}
                                  leftIcon={Pencil}
                                  className="h-7 text-xs"
                                  title="Edit saved attendance record"
                                >
                                  Edit
                                </Button>
                              )}
                              {isAbsent && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleSendWhatsAppAlert(st)}
                                  isLoading={notifyingStudentId === sId}
                                  leftIcon={MessageCircle}
                                  className="h-7 text-xs text-rose-600 hover:text-rose-700 border-rose-200"
                                >
                                  Notify
                                </Button>
                              )}
                              {!isAbsent && !(canEditSingleRecord && isStudentMarked) && (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bottom Sticky Action Bar */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {isAlreadyMarked && !isEditingMarked
                    ? "Attendance already marked for this date. Use Edit Marked Attendance or single-row Edit to make changes."
                    : isAlreadyMarked && isEditingMarked
                      ? "Editing saved attendance. Save only after reviewing your changes."
                      : "Click Save Attendance once all students are marked."}
                </span>
                {isBulkEditable ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={
                      isSaving ||
                      isFutureDate ||
                      studentsList.length === 0 ||
                      (isAlreadyMarked && !hasUnsavedChanges)
                    }
                    onClick={handleSaveAttendance}
                    isLoading={isSaving}
                    leftIcon={CheckCircle2}
                    className="shadow-md shadow-primary-500/20"
                  >
                    {isAlreadyMarked ? "Update Attendance" : "Save Attendance"}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isFutureDate}
                    onClick={handleToggleEditMarked}
                    leftIcon={Pencil}
                  >
                    Edit Marked Attendance
                  </Button>
                )}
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
          ) : historyError ? (
            <Card className="p-8 text-center space-y-3">
              <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                Failed to load monthly attendance history
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">{historyError.message}</p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                leftIcon={RefreshCw}
                onClick={() => refetchHistory()}
              >
                Retry
              </Button>
            </Card>
          ) : !historyData || !Array.isArray(historyData.daily) || historyData.daily.length === 0 ? (
            <Card className="p-12 text-center">
              <CalendarIcon className="h-12 w-12 text-slate-300 mx-auto mb-2" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No attendance logs found for this period
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Mark attendance on active dates in{" "}
                {new Date(historyYear, historyMonth - 1).toLocaleString("default", {
                  month: "long",
                })}{" "}
                {historyYear} to generate the monthly attendance calendar.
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
                    Click any marked day to inspect the full roster breakdown for{" "}
                    {new Date(historyYear, historyMonth - 1).toLocaleString("default", {
                      month: "long",
                    })}{" "}
                    {historyYear}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                  <span>
                    Days Marked:{" "}
                    <strong className="text-slate-900 dark:text-slate-100 font-mono">
                      {historyData.summary?.daysMarked ?? 0}
                    </strong>
                  </span>
                  <span>
                    Class Average:{" "}
                    <strong className="text-primary-600 font-mono">
                      {historyData.summary?.averagePercent ?? 0}%
                    </strong>
                  </span>
                  <span>
                    Best Day:{" "}
                    <strong className="text-emerald-600 font-mono">
                      {historyData.summary?.bestDay?.date
                        ? `${historyData.summary.bestDay.date} (${historyData.summary.bestDay.percent}%)`
                        : "N/A"}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3 pt-6">
                {calendarDays.map(({ dayNum, dateStr, record }) => {
                  const isMarked = Boolean(record);
                  const pct = isMarked ? Math.round(Number(record.percentage ?? 0)) : 0;

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      disabled={!isMarked}
                      onClick={() => isMarked && handleOpenDayBreakdown(dateStr)}
                      className={cn(
                        "p-3 rounded-2xl border text-center transition-all",
                        isMarked
                          ? "cursor-pointer hover:shadow-md hover:-translate-y-0.5"
                          : "cursor-default",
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
                        Day {dayNum}
                      </p>
                      <p
                        className={cn(
                          "text-lg font-extrabold font-mono mt-1",
                          isMarked && pct >= 85
                            ? "text-emerald-700 dark:text-emerald-300"
                            : isMarked && pct >= 70
                              ? "text-amber-700 dark:text-amber-300"
                              : isMarked
                                ? "text-rose-700 dark:text-rose-300"
                                : "text-slate-400"
                        )}
                      >
                        {isMarked ? `${pct}%` : "—"}
                      </p>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                        {isMarked
                          ? `${record.present}P · ${record.late}L · ${record.absent}A`
                          : "Not marked"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* 5. TAB 3: MONTHLY CLASS SUMMARY */}
      {activeTab === "summary" && (
        <div className="space-y-6">
          {reportLoading ? (
            <Card className="p-8">
              <div className="space-y-3 animate-pulse">
                <Skeleton className="h-10 w-72 rounded-xl" />
                <Skeleton className="h-48 w-full rounded-2xl" />
              </div>
            </Card>
          ) : reportError ? (
            <Card className="p-8 text-center space-y-3">
              <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                Failed to load monthly class summary
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">{reportError.message}</p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                leftIcon={RefreshCw}
                onClick={() => refetchReport()}
              >
                Retry
              </Button>
            </Card>
          ) : !reportData || !Array.isArray(reportData.students) || reportData.students.length === 0 ? (
            <Card className="p-12 text-center">
              <Users className="h-12 w-12 text-slate-300 mx-auto mb-2" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No students in this class summary
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Active students enrolled during the selected month will appear here.
              </p>
            </Card>
          ) : (
            <div className="space-y-5">
              {/* Summary KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="p-4">
                  <p className="text-xs font-medium text-slate-500">Total Students</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                    {reportData.summary?.totalStudents ?? 0}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs font-medium text-slate-500">Monthly Class Average</p>
                  <p className="mt-1 text-2xl font-extrabold text-primary-600">
                    {reportData.summary?.averagePercentage ?? 0}%
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs font-medium text-rose-500">Low Attendance (&lt;75%)</p>
                  <p className="mt-1 text-2xl font-extrabold text-rose-600">
                    {reportData.summary?.lowAttendanceCount ?? 0}
                  </p>
                </Card>
              </div>

              {/* Filter Bar */}
              <Card className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search student by name or roll number..."
                      value={summarySearch}
                      onChange={(e) => setSummarySearch(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-2 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-primary-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-100"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lowAttendanceOnly}
                      onChange={(e) => setLowAttendanceOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                    />
                    <span>Low Attendance (&lt;75%) Only</span>
                  </label>
                </div>
              </Card>

              {/* Student Ledger Table */}
              <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">
                          Roll No
                        </th>
                        <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">
                          Student
                        </th>
                        <th className="py-3 px-4 font-bold text-emerald-600 text-center">P</th>
                        <th className="py-3 px-4 font-bold text-amber-600 text-center">L</th>
                        <th className="py-3 px-4 font-bold text-rose-600 text-center">A</th>
                        <th className="py-3 px-4 font-bold text-indigo-600 text-center">LV</th>
                        <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-center">
                          Rate %
                        </th>
                        <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-right">
                          Details
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {filteredReportStudents.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            No students match your current filter.
                          </td>
                        </tr>
                      ) : (
                        filteredReportStudents.map((st) => (
                          <tr
                            key={st.studentId}
                            className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-3 px-4 font-mono font-bold text-slate-600 dark:text-slate-400">
                              {st.rollNo}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {st.name}
                              </div>
                              <div className="text-[11px] text-slate-400">{st.fatherName}</div>
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-emerald-600">
                              {st.present}
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-amber-600">
                              {st.late}
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-rose-600">
                              {st.absent}
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-indigo-600">
                              {st.leave}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge
                                variant={st.lowAttendance ? "danger" : "success"}
                                className="font-mono text-[11px]"
                              >
                                {st.attendancePercentage}%{st.lowAttendance ? " (Low)" : ""}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                leftIcon={Eye}
                                onClick={() => handleOpenStudentDetail(st)}
                                className="h-7 text-xs"
                              >
                                Log
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* 6. EDIT SINGLE RECORD MODAL (Owner/Staff -> PATCH /attendance/:id) */}
      <Modal
        isOpen={!!editingRecord}
        onClose={() => {
          if (!isUpdatingRecord) setEditingRecord(null);
        }}
        title={`Edit Attendance — ${editingRecord?.name || ""}`}
      >
        <form onSubmit={handleSaveSingleRecord} className="space-y-4 text-left">
          {editRecordError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{editRecordError}</span>
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Date: <strong className="text-slate-800 dark:text-slate-200">{formatDateFriendly(currentDate)}</strong>
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Attendance Status
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STATUS_TYPES.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setEditRecordStatus(type.id)}
                  className={cn(
                    "py-2 px-3 rounded-xl border text-xs font-bold transition-all",
                    editRecordStatus === type.id
                      ? type.bg + " border-transparent shadow-sm"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  {type.fullLabel}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Note (optional)
            </label>
            <Input
              id="editRecordNote"
              maxLength={255}
              placeholder="Reason or note..."
              value={editRecordNote}
              onChange={(e) => setEditRecordNote(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isUpdatingRecord}
              onClick={() => setEditingRecord(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isUpdatingRecord}
            >
              Save Record
            </Button>
          </div>
        </form>
      </Modal>

      {/* 7. DAY BREAKDOWN MODAL (from Monthly History cell click) */}
      <Modal
        isOpen={!!dayDetailModal}
        onClose={() => setDayDetailModal(null)}
        title={`Attendance Log — ${formatDateFriendly(dayDetailModal?.date)}`}
      >
        {dayDetailModal?.loading ? (
          <div className="py-8 space-y-3 animate-pulse">
            <Skeleton className="h-8 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : dayDetailModal?.error ? (
          <div className="py-6 text-center space-y-3">
            <p className="text-xs text-rose-600">{dayDetailModal.error}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleOpenDayBreakdown(dayDetailModal.date)}
            >
              Retry
            </Button>
          </div>
        ) : (
          <div className="space-y-4 text-left">
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/40">
                <span className="block text-emerald-600 font-bold">
                  {dayDetailModal?.data?.summary?.present ?? 0}
                </span>
                <span className="text-[11px] text-slate-500">Present</span>
              </div>
              <div className="rounded-xl bg-amber-50 p-2 dark:bg-amber-950/40">
                <span className="block text-amber-600 font-bold">
                  {dayDetailModal?.data?.summary?.late ?? 0}
                </span>
                <span className="text-[11px] text-slate-500">Late</span>
              </div>
              <div className="rounded-xl bg-rose-50 p-2 dark:bg-rose-950/40">
                <span className="block text-rose-600 font-bold">
                  {dayDetailModal?.data?.summary?.absent ?? 0}
                </span>
                <span className="text-[11px] text-slate-500">Absent</span>
              </div>
              <div className="rounded-xl bg-indigo-50 p-2 dark:bg-indigo-950/40">
                <span className="block text-indigo-600 font-bold">
                  {dayDetailModal?.data?.summary?.leave ?? 0}
                </span>
                <span className="text-[11px] text-slate-500">Leave</span>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {(dayDetailModal?.data?.students || []).map((st) => {
                const badge = STATUS_BADGE_MAP[(st.status || "").toLowerCase()] || {
                  label: "Not Marked",
                  variant: "outline",
                };
                return (
                  <div
                    key={st.student_id || st.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {st.name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Roll #{st.roll_no || st.rollNo}
                        {st.note ? ` · ${st.note}` : ""}
                      </p>
                    </div>
                    <Badge variant={badge.variant} className="text-[10px] shrink-0">
                      {badge.label}
                    </Badge>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const target = dayDetailModal.date;
                  setDayDetailModal(null);
                  setCurrentDate(target);
                  setActiveTab("mark");
                }}
              >
                Open in Mark View
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setDayDetailModal(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* 8. STUDENT MONTHLY DETAIL MODAL (from Summary Log click) */}
      <Modal
        isOpen={!!studentDetailModal}
        onClose={() => setStudentDetailModal(null)}
        title={`${studentDetailModal?.studentName || "Student"} (#${studentDetailModal?.rollNo || ""})`}
      >
        {studentDetailModal?.loading ? (
          <div className="py-8 space-y-3 animate-pulse">
            <Skeleton className="h-8 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : studentDetailModal?.error ? (
          <p className="py-6 text-center text-xs text-rose-600">{studentDetailModal.error}</p>
        ) : (
          <div className="space-y-4 text-left">
            <div className="flex items-center justify-between text-xs rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
              <span className="text-slate-500">
                Overall Rate ({historyMonth}/{historyYear}):
              </span>
              <Badge
                variant={
                  (studentDetailModal?.data?.overallPercentage ?? 0) < 75 ? "danger" : "success"
                }
                className="font-mono"
              >
                {studentDetailModal?.data?.overallPercentage ?? 0}%
              </Badge>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {(studentDetailModal?.data?.records || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  No daily records recorded for this month.
                </p>
              ) : (
                studentDetailModal.data.records.map((rec, i) => {
                  const badge = STATUS_BADGE_MAP[(rec.status || "").toLowerCase()] || {
                    label: rec.status,
                    variant: "outline",
                  };
                  return (
                    <div
                      key={`${rec.date}-${i}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatDateFriendly(String(rec.date).slice(0, 10))}
                        </p>
                        {rec.note && <p className="text-[11px] text-slate-400">{rec.note}</p>}
                      </div>
                      <Badge variant={badge.variant} className="text-[10px]">
                        {badge.label}
                      </Badge>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
