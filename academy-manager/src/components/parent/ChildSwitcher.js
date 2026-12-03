"use client";

import { motion } from "framer-motion";
import { Clock, UserCheck } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { cn, formatPKR } from "@/lib/utils";
import { resolveParentMediaUrl } from "./parentUtils";

export function ChildSwitcher({
  childrenList,
  selectedChildId,
  onSelectChild,
  activeChild,
  childSummary,
  isLoadingSummary,
  attendanceData,
  feesData,
  resultsData,
}) {
  if (!activeChild) return null;

  const summaryStudent = childSummary?.student;
  const displayName = summaryStudent?.name || activeChild.name;
  const displayClass = summaryStudent?.className || activeChild.className || "Class";
  const displaySection = summaryStudent?.classSection || activeChild.classSection;
  const displayRollNo = summaryStudent?.rollNo || activeChild.rollNo || "—";
  const displayPhoto = resolveParentMediaUrl(summaryStudent?.photoUrl || activeChild.photoUrl);

  const attendancePct =
    childSummary?.attendance?.percentage ??
    attendanceData?.summary?.percentage ??
    activeChild.attendancePercentageThisMonth ??
    null;

  const totalPendingFee =
    childSummary?.fees?.totalOutstanding ??
    feesData?.totalOutstanding ??
    activeChild.pendingFee ??
    0;

  const latestResultObj =
    childSummary?.latestExam ||
    (Array.isArray(resultsData) && resultsData.length > 0 ? resultsData[0] : null) ||
    activeChild.latestResult ||
    null;

  const latestPercentage =
    latestResultObj?.percentage !== undefined && latestResultObj?.percentage !== null
      ? `${latestResultObj.percentage}%`
      : "—";
  const latestSubtitle = latestResultObj?.grade
    ? `Grade ${latestResultObj.grade}`
    : "No published exam";

  return (
    <>
      {/* Multi-Child Switcher Pills */}
      {childrenList.length > 1 && (
        <div className="mt-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center justify-between">
            <span>Switch Child ({childrenList.length} enrolled)</span>
            <span className="text-[10px] font-normal text-slate-400">
              Select to view details
            </span>
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
            {childrenList.map((child) => {
              const isSelected = Number(child.id) === Number(selectedChildId);
              return (
                <button
                  key={`child-switch-${child.id}`}
                  type="button"
                  onClick={() => onSelectChild(child.id)}
                  className={cn(
                    "flex items-center gap-2.5 px-3.5 py-2 rounded-2xl text-xs font-semibold transition-all cursor-pointer border shadow-xs whitespace-nowrap",
                    isSelected
                      ? "bg-white text-slate-900 border-primary-500 ring-2 ring-primary-500/20 shadow-md dark:bg-[#131A2E] dark:text-white dark:border-primary-500 dark:ring-primary-500/30"
                      : "bg-white/70 text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-white dark:bg-[#131A2E]/60 dark:text-slate-400 dark:border-slate-800 dark:hover:bg-[#131A2E]"
                  )}
                >
                  <Avatar
                    name={child.name}
                    src={resolveParentMediaUrl(child.photoUrl)}
                    size="sm"
                    className={cn("h-7 w-7 text-[11px]", isSelected && "ring-2 ring-primary-500")}
                  />
                  <div className="text-left">
                    <p className="font-bold leading-tight">{child.name}</p>
                    <p className="text-[10px] text-slate-400 font-normal">
                      {child.className || "Class"}
                    </p>
                  </div>
                  {isSelected && <span className="h-2 w-2 rounded-full bg-emerald-500 ml-0.5" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Multi-Child Comparison Cards */}
      {childrenList.length > 1 && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {childrenList.map((child) => {
            const isSelected = Number(child.id) === Number(selectedChildId);
            const feePending = Number(child.pendingFee || 0);
            const attPct =
              child.attendancePercentageThisMonth !== undefined &&
              child.attendancePercentageThisMonth !== null
                ? `${child.attendancePercentageThisMonth}%`
                : "—";
            const resPct =
              child.latestResult?.percentage !== undefined &&
              child.latestResult?.percentage !== null
                ? `${child.latestResult.percentage}%`
                : "—";

            return (
              <button
                key={`child-card-${child.id}`}
                type="button"
                onClick={() => onSelectChild(child.id)}
                className={cn(
                  "text-left rounded-2xl p-3.5 border transition-all cursor-pointer relative",
                  isSelected
                    ? "bg-primary-50/60 border-primary-400 shadow-md ring-1 ring-primary-400/30 dark:bg-primary-950/20 dark:border-primary-600"
                    : "bg-white border-slate-200 hover:border-slate-300 dark:bg-[#131A2E] dark:border-slate-800 dark:hover:border-slate-700"
                )}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar
                      name={child.name}
                      src={resolveParentMediaUrl(child.photoUrl)}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="font-heading text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                        {child.name}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {child.className || "Class"} • Roll #{child.rollNo || "—"}
                      </p>
                    </div>
                  </div>
                  {isSelected ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-600 text-white shrink-0">
                      Active
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-slate-400 shrink-0">
                      Select →
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
                  <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg p-1.5">
                    <p className="text-[9px] text-slate-400 uppercase font-medium">Att</p>
                    <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      {attPct}
                    </p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg p-1.5">
                    <p className="text-[9px] text-slate-400 uppercase font-medium">Fee</p>
                    <p
                      className={cn(
                        "text-[11px] font-bold truncate",
                        feePending > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {feePending > 0 ? formatPKR(feePending) : "Cleared"}
                    </p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg p-1.5">
                    <p className="text-[9px] text-slate-400 uppercase font-medium">Result</p>
                    <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      {resPct}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Child Hero Summary Card */}
      <div className="mt-4">
        <motion.div
          key={activeChild.id}
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.22 }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-700 to-indigo-900 p-5 sm:p-7 text-white shadow-xl shadow-primary-500/10"
        >
          <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full bg-accent-400/20 blur-2xl" />
          <div className="pointer-events-none absolute -left-8 -bottom-8 h-40 w-40 rounded-full bg-primary-400/20 blur-2xl" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <Avatar
                name={displayName}
                src={displayPhoto}
                size="lg"
                className="border-2 border-white/30 shadow-md ring-2 ring-white/10"
              />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-heading text-lg sm:text-xl font-bold tracking-tight">
                    {displayName}
                  </h2>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
                    {summaryStudent?.status || activeChild.status || "active"}
                  </span>
                </div>
                <p className="text-xs text-indigo-100 font-medium mt-0.5">
                  {displayClass}
                  {displaySection ? ` (${displaySection})` : ""} • Roll #{displayRollNo}
                </p>
                {(summaryStudent?.classTeacherName || summaryStudent?.timingStart) && (
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-indigo-200">
                    {summaryStudent?.classTeacherName && (
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3 w-3" />
                        Teacher: {summaryStudent.classTeacherName}
                      </span>
                    )}
                    {summaryStudent?.timingStart && summaryStudent?.timingEnd && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {summaryStudent.timingStart} – {summaryStudent.timingEnd}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-5 grid grid-cols-3 gap-2.5 rounded-2xl bg-white/10 p-3 backdrop-blur-md border border-white/15 text-center">
            <div>
              <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-200">
                Attendance
              </span>
              <p className="mt-0.5 font-heading text-base sm:text-lg font-bold text-emerald-300">
                {isLoadingSummary && attendancePct === null
                  ? "..."
                  : attendancePct !== null
                    ? `${attendancePct}%`
                    : "—"}
              </p>
              <span className="text-[10px] text-white/70">This Month</span>
            </div>

            <div>
              <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-200">
                Pending Fee
              </span>
              <p
                className={cn(
                  "mt-0.5 font-heading text-base sm:text-lg font-bold",
                  Number(totalPendingFee) > 0 ? "text-amber-300" : "text-emerald-300"
                )}
              >
                {formatPKR(totalPendingFee)}
              </p>
              <span className="text-[10px] text-white/70">
                {Number(totalPendingFee) > 0 ? "Due Now" : "Cleared"}
              </span>
            </div>

            <div>
              <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-200">
                Latest Result
              </span>
              <p className="mt-0.5 font-heading text-base sm:text-lg font-bold text-white">
                {latestPercentage}
              </p>
              <span className="text-[10px] text-emerald-300 font-bold">
                {latestSubtitle}
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </>
  );
}
