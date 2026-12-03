"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function ParentAttendanceTab({
  attendanceData,
  selectedMonth,
  selectedYear,
  onChangeMonthYear,
  isLoading,
  error,
  onRetry,
}) {
  const summary = attendanceData?.summary || {
    present: 0,
    absent: 0,
    late: 0,
    leave: 0,
    totalMarked: 0,
    percentage: 0,
  };

  const { leadingBlanks, calendarDays, notedRecords } = useMemo(() => {
    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const firstWeekdaySunday0 = new Date(selectedYear, selectedMonth - 1, 1).getDay();
    const monFirstOffset = (firstWeekdaySunday0 + 6) % 7;

    const recordMap = new Map();
    const withNotes = [];

    (attendanceData?.records || []).forEach((rec) => {
      const dateStr = typeof rec.date === "string" ? rec.date.slice(0, 10) : "";
      const dayNum = parseInt(dateStr.split("-")[2], 10);
      if (dayNum) {
        recordMap.set(dayNum, rec);
      }
      if (rec.note) {
        withNotes.push(rec);
      }
    });

    const days = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const rec = recordMap.get(day);
      days.push({
        day,
        status: rec?.status || "unmarked",
        note: rec?.note || null,
      });
    }

    return {
      leadingBlanks: monFirstOffset,
      calendarDays: days,
      notedRecords: withNotes,
    };
  }, [attendanceData, selectedMonth, selectedYear]);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      onChangeMonthYear(12, selectedYear - 1);
    } else {
      onChangeMonthYear(selectedMonth - 1, selectedYear);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      onChangeMonthYear(1, selectedYear + 1);
    } else {
      onChangeMonthYear(selectedMonth + 1, selectedYear);
    }
  };

  const monthLabel =
    attendanceData?.monthName && attendanceData?.year
      ? `${attendanceData.monthName} ${attendanceData.year}`
      : `${MONTH_NAMES[selectedMonth - 1] || ""} ${selectedYear}`;

  return (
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
            {isLoading ? "—" : summary.present ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3 text-center dark:border-rose-900/40 dark:bg-rose-950/20">
          <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-400">
            Absent
          </span>
          <p className="font-heading text-lg font-bold text-rose-800 dark:text-rose-300">
            {isLoading ? "—" : summary.absent ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-center dark:border-amber-900/40 dark:bg-amber-950/20">
          <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
            Late
          </span>
          <p className="font-heading text-lg font-bold text-amber-800 dark:text-amber-300">
            {isLoading ? "—" : summary.late ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-100/70 p-3 text-center dark:border-slate-800 dark:bg-slate-900/60">
          <span className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400">
            Leave
          </span>
          <p className="font-heading text-lg font-bold text-slate-800 dark:text-slate-200">
            {isLoading ? "—" : summary.leave ?? 0}
          </p>
        </div>
      </div>

      {/* Monthly Calendar View */}
      <Card className="p-4 sm:p-5 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <h3 className="font-heading text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Monthly Attendance — {monthLabel}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-500">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Present
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Absent
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Late
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-400" /> Leave
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="mt-4 space-y-2">
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
        ) : error ? (
          <div className="py-8 text-center space-y-2">
            <AlertCircle className="h-7 w-7 text-rose-500 mx-auto" />
            <p className="text-xs font-medium text-rose-600">{error}</p>
            <Button variant="outline" size="sm" onClick={onRetry} leftIcon={RefreshCw}>
              Retry
            </Button>
          </div>
        ) : (
          <>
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

            {/* Calendar Grid */}
            <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2">
              {Array.from({ length: leadingBlanks }).map((_, idx) => (
                <div key={`blank-${idx}`} className="aspect-square" />
              ))}

              {calendarDays.map((d) => (
                <div
                  key={`cal-day-${d.day}`}
                  title={d.note || d.status}
                  className={cn(
                    "aspect-square rounded-xl border p-1 sm:p-1.5 flex flex-col items-center justify-between text-xs transition-colors",
                    d.status === "unmarked"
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
                    <span className="h-2 w-2 rounded-full bg-rose-500 ring-2 ring-rose-200 dark:ring-rose-900" />
                  )}
                  {d.status === "late" && (
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                  )}
                  {d.status === "leave" && (
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                  )}
                  {d.status === "unmarked" && (
                    <span className="text-[9px] text-slate-400">—</span>
                  )}
                </div>
              ))}
            </div>

            {summary.totalMarked === 0 && (
              <p className="mt-4 text-center text-xs text-slate-400">
                No attendance records marked for {monthLabel} yet.
              </p>
            )}

            {notedRecords.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Attendance Notes
                </p>
                {notedRecords.map((rec) => (
                  <div
                    key={`note-${rec.date}`}
                    className="text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 rounded-lg"
                  >
                    <span>
                      <strong className="capitalize">{rec.status}</strong> on {rec.date}
                    </span>
                    <span className="italic">{rec.note}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Card>
    </motion.div>
  );
}
