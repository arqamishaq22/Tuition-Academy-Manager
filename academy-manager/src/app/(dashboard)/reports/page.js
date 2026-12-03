"use client";

import { useState, useMemo, useSyncExternalStore } from "react";
import {
  BarChart3,
  Wallet,
  AlertTriangle,
  CalendarCheck,
  Users,
  TrendingUp,
  Award,
  Download,
  RefreshCw,
  AlertCircle,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { useTheme } from "@/components/ThemeProvider";
import { cn, formatPKR } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useApi } from "@/hooks/useApi";
import { reportService } from "@/services/reportService";
import { classService } from "@/services/classService";
import { examService } from "@/services/examService";

const emptySubscribe = () => () => {};

function getDefaultDateRange() {
  const now = new Date();
  const y = now.getFullYear();
  const to = now.toISOString().slice(0, 10);
  return { from: `${y}-01-01`, to };
}

const REPORT_TABS = [
  { id: "fee-collection", label: "Fee Collection", icon: Wallet },
  { id: "outstanding", label: "Outstanding Dues", icon: AlertTriangle },
  { id: "attendance", label: "Attendance Summary", icon: CalendarCheck },
  { id: "strength", label: "Student Strength", icon: Users },
  { id: "income-salary", label: "Income vs Salaries", icon: TrendingUp },
  { id: "performance", label: "Exam Performance", icon: Award },
];

export default function ReportsPage() {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const canAccessReports = !authLoading && (user?.role === "owner" || user?.role === "staff");

  const [activeTab, setActiveTab] = useState("fee-collection");
  const [isExporting, setIsExporting] = useState(false);

  const defaults = useMemo(() => getDefaultDateRange(), []);
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const currentMonth = useMemo(() => new Date().getMonth() + 1, []);
  const yearOptions = useMemo(() => [currentYear - 1, currentYear, currentYear + 1], [currentYear]);

  // Filter states per report
  const [feeFrom, setFeeFrom] = useState(defaults.from);
  const [feeTo, setFeeTo] = useState(defaults.to);
  const [feeGroupBy, setFeeGroupBy] = useState("month");
  const [feeClassId, setFeeClassId] = useState("");

  const [outstandingClassId, setOutstandingClassId] = useState("");

  const [attMonth, setAttMonth] = useState(currentMonth);
  const [attYear, setAttYear] = useState(currentYear);
  const [attClassId, setAttClassId] = useState("");

  const [salaryYear, setSalaryYear] = useState(currentYear);
  const [selectedExamId, setSelectedExamId] = useState("");

  // Supporting Lists
  const { data: classesData } = useApi(
    canAccessReports ? "reports-classes" : null,
    () => classService.getClasses({ limit: 100 })
  );
  const classesList = useMemo(() => (Array.isArray(classesData) ? classesData : []), [classesData]);

  const { data: examsData } = useApi(
    canAccessReports && activeTab === "performance" ? "reports-exams" : null,
    () => examService.getExams({ limit: 100 })
  );
  const examsList = useMemo(
    () => (Array.isArray(examsData) ? examsData : examsData?.exams || []),
    [examsData]
  );

  // 1. Fee Collection Report
  const {
    data: feeColData,
    loading: feeColLoading,
    error: feeColError,
    refetch: refetchFeeCol,
  } = useApi(
    canAccessReports && activeTab === "fee-collection"
      ? ["report-fee-col", feeFrom, feeTo, feeGroupBy, feeClassId]
      : null,
    () =>
      reportService.getFeeCollection({
        from: feeFrom || undefined,
        to: feeTo || undefined,
        groupBy: feeGroupBy,
        classId: feeClassId ? Number(feeClassId) : undefined,
      })
  );

  // 2. Outstanding Report
  const {
    data: outstandingData,
    loading: outstandingLoading,
    error: outstandingError,
    refetch: refetchOutstanding,
  } = useApi(
    canAccessReports && activeTab === "outstanding"
      ? ["report-outstanding", outstandingClassId]
      : null,
    () =>
      reportService.getOutstanding({
        classId: outstandingClassId ? Number(outstandingClassId) : undefined,
      })
  );

  // 3. Attendance Summary Report
  const {
    data: attData,
    loading: attLoading,
    error: attError,
    refetch: refetchAtt,
  } = useApi(
    canAccessReports && activeTab === "attendance"
      ? ["report-attendance", attMonth, attYear, attClassId]
      : null,
    () =>
      reportService.getAttendanceSummary({
        month: attMonth,
        year: attYear,
        classId: attClassId ? Number(attClassId) : undefined,
      })
  );

  // 4. Student Strength Report
  const {
    data: strengthData,
    loading: strengthLoading,
    error: strengthError,
    refetch: refetchStrength,
  } = useApi(
    canAccessReports && activeTab === "strength" ? "report-strength" : null,
    () => reportService.getStudentStrength()
  );

  // 5. Income vs Teacher Salary Report
  const {
    data: salaryData,
    loading: salaryLoading,
    error: salaryError,
    refetch: refetchSalary,
  } = useApi(
    canAccessReports && activeTab === "income-salary" ? ["report-income-salary", salaryYear] : null,
    () => reportService.getIncomeVsSalary({ year: salaryYear })
  );

  // 6. Class Performance Report
  const {
    data: perfData,
    loading: perfLoading,
    error: perfError,
    refetch: refetchPerf,
  } = useApi(
    canAccessReports && activeTab === "performance" ? ["report-perf", selectedExamId] : null,
    () =>
      reportService.getClassPerformance({
        examId: selectedExamId ? Number(selectedExamId) : undefined,
      })
  );

  const handleExportCurrentCsv = async () => {
    if (!canAccessReports || isExporting) return;
    setIsExporting(true);
    try {
      if (activeTab === "fee-collection") {
        await reportService.exportFeeCollection({
          from: feeFrom || undefined,
          to: feeTo || undefined,
          groupBy: feeGroupBy,
          classId: feeClassId ? Number(feeClassId) : undefined,
        });
      } else if (activeTab === "outstanding") {
        await reportService.exportOutstanding({
          classId: outstandingClassId ? Number(outstandingClassId) : undefined,
        });
      } else if (activeTab === "attendance") {
        await reportService.exportAttendanceSummary({
          month: attMonth,
          year: attYear,
          classId: attClassId ? Number(attClassId) : undefined,
        });
      } else if (activeTab === "strength") {
        await reportService.exportStudentStrength();
      } else if (activeTab === "income-salary") {
        await reportService.exportIncomeVsSalary({ year: salaryYear });
      } else if (activeTab === "performance") {
        await reportService.exportClassPerformance({
          examId: selectedExamId ? Number(selectedExamId) : undefined,
        });
      }
      toast.success("Report CSV exported successfully.");
    } catch (err) {
      toast.error(err?.message || "Failed to export report CSV.");
    } finally {
      setIsExporting(false);
    }
  };

  const chartStroke = isDark ? "#334155" : "#E2E8F0";
  const chartText = isDark ? "#94A3B8" : "#64748B";

  if (authLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <Skeleton className="h-10 w-56 rounded-xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (!canAccessReports) {
    return (
      <AccessDeniedCard
        title="Access Denied (403 Forbidden)"
        message="Academy financial and analytics reports are available only to academy owners and staff."
      />
    );
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Academy Reports &amp; Analytics
            </h1>
            <Badge variant="info" className="text-xs">
              Live Data
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Financial collections, overdue arrears, attendance trends, strength, salaries, and exam analytics.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={handleExportCurrentCsv}
          isLoading={isExporting}
          disabled={isExporting}
          leftIcon={Download}
          className="text-xs font-semibold shadow-sm"
        >
          Export Current Report CSV
        </Button>
      </div>

      {/* Report Tab Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-100 p-1.5 dark:bg-slate-800/80">
        {REPORT_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all",
                isActive
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[#131A2E] dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              )}
            >
              <Icon className="h-3.5 w-3.5 text-primary-600 dark:text-primary-400" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: FEE COLLECTION */}
      {activeTab === "fee-collection" && (
        <div className="space-y-6">
          <Card className="p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
              <input
                type="date"
                value={feeFrom}
                onChange={(e) => setFeeFrom(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
              <input
                type="date"
                value={feeTo}
                onChange={(e) => setFeeTo(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Class</label>
              <select
                value={feeClassId}
                onChange={(e) => setFeeClassId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
              >
                <option value="">All Classes</option>
                {classesList.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Group By</label>
              <select
                value={feeGroupBy}
                onChange={(e) => setFeeGroupBy(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
              >
                <option value="month">Monthly</option>
                <option value="day">Daily</option>
              </select>
            </div>
          </Card>

          {feeColLoading && !feeColData ? (
            <Skeleton className="h-80 w-full rounded-2xl" />
          ) : feeColError ? (
            <ReportErrorState error={feeColError} onRetry={() => refetchFeeCol()} />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Grand Total</span>
                  <p className="mt-1 text-lg font-extrabold font-mono text-emerald-600">
                    {formatPKR(feeColData?.grandTotal ?? 0)}
                  </p>
                  <span className="text-[11px] text-slate-400">
                    {feeColData?.totalTransactions ?? 0} payments
                  </span>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Cash</span>
                  <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                    {formatPKR(feeColData?.methodTotals?.cash ?? 0)}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">JazzCash</span>
                  <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                    {formatPKR(feeColData?.methodTotals?.jazzcash ?? 0)}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Easypaisa</span>
                  <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                    {formatPKR(feeColData?.methodTotals?.easypaisa ?? 0)}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Bank Transfer</span>
                  <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                    {formatPKR(feeColData?.methodTotals?.bank_transfer ?? 0)}
                  </p>
                </Card>
              </div>

              <Card className="p-5">
                <CardHeader className="mb-3">
                  <CardTitle className="text-base">Fee Collection by Period &amp; Channel</CardTitle>
                  <CardDescription>
                    Showing {feeColData?.range?.from} to {feeColData?.range?.to}
                  </CardDescription>
                </CardHeader>
                {!Array.isArray(feeColData?.data) || feeColData.data.length === 0 ? (
                  <EmptyChartMessage message="No payment transactions recorded for the selected date range." />
                ) : (
                  <div className="h-72 w-full">
                    {isMounted && (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={feeColData.data}>
                          <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                          <XAxis dataKey="period" stroke={chartText} fontSize={11} />
                          <YAxis stroke={chartText} fontSize={11} />
                          <Tooltip formatter={(val) => formatPKR(val)} />
                          <Legend />
                          <Bar dataKey="cash" name="Cash" stackId="a" fill="#10B981" />
                          <Bar dataKey="jazzcash" name="JazzCash" stackId="a" fill="#F59E0B" />
                          <Bar dataKey="easypaisa" name="Easypaisa" stackId="a" fill="#3B82F6" />
                          <Bar dataKey="bank_transfer" name="Bank" stackId="a" fill="#6366F1" />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 2: OUTSTANDING DUES */}
      {activeTab === "outstanding" && (
        <div className="space-y-6">
          <Card className="p-4 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-6 text-xs">
              <div>
                <span className="text-slate-400 block">Grand Total Arrears</span>
                <strong className="text-xl font-extrabold font-mono text-rose-600">
                  {formatPKR(outstandingData?.grandTotalOutstanding ?? 0)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">Students With Dues</span>
                <strong className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {outstandingData?.totalStudentsWithDues ?? 0}
                </strong>
              </div>
            </div>

            <select
              value={outstandingClassId}
              onChange={(e) => setOutstandingClassId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
            >
              <option value="">All Classes</option>
              {classesList.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </Card>

          {outstandingLoading && !outstandingData ? (
            <Skeleton className="h-80 w-full rounded-2xl" />
          ) : outstandingError ? (
            <ReportErrorState error={outstandingError} onRetry={() => refetchOutstanding()} />
          ) : !Array.isArray(outstandingData?.classes) || outstandingData.classes.length === 0 ? (
            <Card className="p-12 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Zero Outstanding Balances
              </p>
              <p className="text-xs text-slate-400 mt-1">
                All student fee invoices in this scope are settled.
              </p>
            </Card>
          ) : (
            <>
              <Card className="p-5">
                <CardHeader className="mb-3">
                  <CardTitle className="text-base">Outstanding Balance by Class</CardTitle>
                </CardHeader>
                <div className="h-64 w-full">
                  {isMounted && (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={outstandingData.classes}>
                        <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                        <XAxis dataKey="className" stroke={chartText} fontSize={11} />
                        <YAxis stroke={chartText} fontSize={11} />
                        <Tooltip formatter={(val) => [formatPKR(val), "Outstanding"]} />
                        <Bar dataKey="totalOutstanding" fill="#F43F5E" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Card>

              <div className="space-y-4">
                {outstandingData.classes.map((cls) => (
                  <Card key={cls.classId} className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                    <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {cls.className} ({cls.studentCount} students)
                      </span>
                      <span className="font-mono font-bold text-rose-600">
                        {formatPKR(cls.totalOutstanding)}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                            <th className="py-2 px-4">Roll #</th>
                            <th className="py-2 px-4">Student</th>
                            <th className="py-2 px-4">Phone</th>
                            <th className="py-2 px-4 text-center">Unpaid Months</th>
                            <th className="py-2 px-4 text-right">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {cls.students.map((s) => (
                            <tr key={s.studentId}>
                              <td className="py-2 px-4 font-mono text-slate-500">{s.rollNo}</td>
                              <td className="py-2 px-4 font-semibold">{s.studentName}</td>
                              <td className="py-2 px-4 font-mono text-slate-500">{s.parentPhone}</td>
                              <td className="py-2 px-4 text-center">{s.unpaidMonthsCount}</td>
                              <td className="py-2 px-4 text-right font-mono font-bold text-rose-600">
                                {formatPKR(s.totalBalance)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: ATTENDANCE SUMMARY */}
      {activeTab === "attendance" && (
        <div className="space-y-6">
          <Card className="p-4 flex flex-wrap items-center gap-3">
            <select
              value={attMonth}
              onChange={(e) => setAttMonth(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {new Date(2026, i, 1).toLocaleString("default", { month: "long" })}
                </option>
              ))}
            </select>
            <select
              value={attYear}
              onChange={(e) => setAttYear(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={attClassId}
              onChange={(e) => setAttClassId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
            >
              <option value="">All Classes</option>
              {classesList.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </Card>

          {attLoading && !attData ? (
            <Skeleton className="h-80 w-full rounded-2xl" />
          ) : attError ? (
            <ReportErrorState error={attError} onRetry={() => refetchAtt()} />
          ) : (
            <>
              <Card className="p-5">
                <CardHeader className="mb-3">
                  <CardTitle className="text-base">
                    Class Attendance Rate ({attData?.monthName} {attData?.year})
                  </CardTitle>
                </CardHeader>
                {!Array.isArray(attData?.classes) || attData.classes.length === 0 ? (
                  <EmptyChartMessage message="No class attendance data recorded for this period." />
                ) : (
                  <div className="h-64 w-full">
                    {isMounted && (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={attData.classes}>
                          <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                          <XAxis dataKey="className" stroke={chartText} fontSize={11} />
                          <YAxis domain={[0, 100]} stroke={chartText} fontSize={11} tickFormatter={(v) => `${v}%`} />
                          <Tooltip formatter={(val) => [`${val}%`, "Attendance Rate"]} />
                          <Bar dataKey="attendanceRate" fill="#10B981" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                )}
              </Card>

              <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">
                    Low Attendance Alert Students (&lt;75%)
                  </span>
                  <Badge variant="danger">{attData?.lowAttendanceCount ?? 0} Students</Badge>
                </div>
                {!Array.isArray(attData?.lowAttendanceStudents) ||
                attData.lowAttendanceStudents.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No students below 75% attendance in this month.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                          <th className="py-2.5 px-4">Roll #</th>
                          <th className="py-2.5 px-4">Student</th>
                          <th className="py-2.5 px-4">Class</th>
                          <th className="py-2.5 px-4 text-center">Present</th>
                          <th className="py-2.5 px-4 text-center">Absent</th>
                          <th className="py-2.5 px-4 text-right">Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {attData.lowAttendanceStudents.map((st) => (
                          <tr key={st.studentId}>
                            <td className="py-2.5 px-4 font-mono">{st.rollNo}</td>
                            <td className="py-2.5 px-4 font-semibold">{st.studentName}</td>
                            <td className="py-2.5 px-4">{st.className}</td>
                            <td className="py-2.5 px-4 text-center text-emerald-600">{st.present}</td>
                            <td className="py-2.5 px-4 text-center text-rose-600">{st.absent}</td>
                            <td className="py-2.5 px-4 text-right">
                              <Badge variant="danger" className="font-mono">
                                {st.attendancePercentage}%
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 4: STUDENT STRENGTH */}
      {activeTab === "strength" && (
        <div className="space-y-6">
          {strengthLoading && !strengthData ? (
            <Skeleton className="h-80 w-full rounded-2xl" />
          ) : strengthError ? (
            <ReportErrorState error={strengthError} onRetry={() => refetchStrength()} />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Active Students</span>
                  <p className="mt-1 text-2xl font-extrabold">
                    {strengthData?.summary?.totalActiveStudents ?? 0}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Active Males</span>
                  <p className="mt-1 text-2xl font-extrabold text-blue-600">
                    {strengthData?.summary?.totalActiveMales ?? 0}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Active Females</span>
                  <p className="mt-1 text-2xl font-extrabold text-pink-600">
                    {strengthData?.summary?.totalActiveFemales ?? 0}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Gender Ratio</span>
                  <p className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-100">
                    {strengthData?.summary?.genderRatio || "N/A"}
                  </p>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="p-5">
                  <CardHeader className="mb-3">
                    <CardTitle className="text-base">Class Enrollment Breakdown</CardTitle>
                  </CardHeader>
                  {!Array.isArray(strengthData?.classBreakdown) ||
                  strengthData.classBreakdown.length === 0 ? (
                    <EmptyChartMessage message="No active classes or students found." />
                  ) : (
                    <div className="h-64 w-full">
                      {isMounted && (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={strengthData.classBreakdown}>
                            <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                            <XAxis dataKey="className" stroke={chartText} fontSize={11} />
                            <YAxis stroke={chartText} fontSize={11} allowDecimals={false} />
                            <Tooltip />
                            <Legend />
                            <Bar dataKey="activeMales" name="Male" fill="#3B82F6" />
                            <Bar dataKey="activeFemales" name="Female" fill="#EC4899" />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  )}
                </Card>

                <Card className="p-5">
                  <CardHeader className="mb-3">
                    <CardTitle className="text-base">12-Month Admissions vs Departures</CardTitle>
                  </CardHeader>
                  {!Array.isArray(strengthData?.monthlyFlow) ||
                  strengthData.monthlyFlow.every((m) => m.admissions === 0 && m.departures === 0) ? (
                    <EmptyChartMessage message="No admissions or departures recorded in the last 12 months." />
                  ) : (
                    <div className="h-64 w-full">
                      {isMounted && (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={strengthData.monthlyFlow}>
                            <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                            <XAxis dataKey="label" stroke={chartText} fontSize={11} />
                            <YAxis stroke={chartText} fontSize={11} allowDecimals={false} />
                            <Tooltip />
                            <Legend />
                            <Area
                              type="monotone"
                              dataKey="admissions"
                              name="Admissions"
                              stroke="#10B981"
                              fill="#10B981"
                              fillOpacity={0.2}
                            />
                            <Area
                              type="monotone"
                              dataKey="departures"
                              name="Left"
                              stroke="#F43F5E"
                              fill="#F43F5E"
                              fillOpacity={0.15}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 5: INCOME VS TEACHER SALARIES */}
      {activeTab === "income-salary" && (
        <div className="space-y-6">
          <Card className="p-4 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Active Faculty Monthly Salary Commitment:{" "}
              <strong className="font-mono text-slate-900 dark:text-white">
                {formatPKR(salaryData?.monthlySalaryBill ?? 0)}
              </strong>{" "}
              ({salaryData?.activeTeachersCount ?? 0} teachers)
            </span>
            <select
              value={salaryYear}
              onChange={(e) => setSalaryYear(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </Card>

          {salaryLoading && !salaryData ? (
            <Skeleton className="h-80 w-full rounded-2xl" />
          ) : salaryError ? (
            <ReportErrorState error={salaryError} onRetry={() => refetchSalary()} />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Annual Fee Income</span>
                  <p className="mt-1 text-lg font-extrabold font-mono text-emerald-600">
                    {formatPKR(salaryData?.annualSummary?.annualIncome ?? 0)}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Annual Teacher Salaries</span>
                  <p className="mt-1 text-lg font-extrabold font-mono text-amber-600">
                    {formatPKR(salaryData?.annualSummary?.annualSalaries ?? 0)}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Annual Net Balance</span>
                  <p className="mt-1 text-lg font-extrabold font-mono text-primary-600">
                    {formatPKR(salaryData?.annualSummary?.annualNetProfit ?? 0)}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="text-[11px] text-slate-400">Annual Margin</span>
                  <p className="mt-1 text-lg font-extrabold font-mono">
                    {salaryData?.annualSummary?.annualMarginPercent ?? 0}%
                  </p>
                </Card>
              </div>

              <Card className="p-5">
                <CardHeader className="mb-3">
                  <CardTitle className="text-base">
                    Monthly Income vs Teacher Salaries ({salaryYear})
                  </CardTitle>
                </CardHeader>
                {!Array.isArray(salaryData?.monthlyData) ||
                salaryData.monthlyData.every((m) => m.income === 0 && m.teacherSalaries === 0) ? (
                  <EmptyChartMessage message="No fee income or teacher salary data for this year." />
                ) : (
                  <div className="h-72 w-full">
                    {isMounted && (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={salaryData.monthlyData}>
                          <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                          <XAxis dataKey="monthName" stroke={chartText} fontSize={11} />
                          <YAxis stroke={chartText} fontSize={11} />
                          <Tooltip formatter={(val) => formatPKR(val)} />
                          <Legend />
                          <Bar dataKey="income" name="Fee Income" fill="#10B981" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="teacherSalaries" name="Salaries" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 6: EXAM PERFORMANCE */}
      {activeTab === "performance" && (
        <div className="space-y-6">
          <Card className="p-4 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Select Examination (defaults to latest published exam):
            </span>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
            >
              <option value="">Latest Published Exam</option>
              {examsList.map((ex) => (
                <option key={ex.id} value={String(ex.id)}>
                  {ex.name} ({ex.className})
                </option>
              ))}
            </select>
          </Card>

          {perfLoading && !perfData ? (
            <Skeleton className="h-80 w-full rounded-2xl" />
          ) : perfError ? (
            <ReportErrorState error={perfError} onRetry={() => refetchPerf()} />
          ) : !Array.isArray(perfData?.subjects) || perfData.subjects.length === 0 ? (
            <Card className="p-12 text-center">
              <Award className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No Examination Performance Data Available
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {perfData?.message || "Publish an exam with recorded marks to analyze subject performance."}
              </p>
            </Card>
          ) : (
            <>
              <Card className="p-5">
                <CardHeader className="mb-3">
                  <CardTitle className="text-base">
                    {perfData.exam?.name} — Subject Average % &amp; Pass Rate
                  </CardTitle>
                  <CardDescription>
                    {perfData.exam?.className} • Session {perfData.exam?.sessionLabel}
                  </CardDescription>
                </CardHeader>
                <div className="h-72 w-full">
                  {isMounted && (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={perfData.subjects}>
                        <CartesianGrid strokeDasharray="3 3" stroke={chartStroke} vertical={false} />
                        <XAxis dataKey="subjectName" stroke={chartText} fontSize={11} />
                        <YAxis domain={[0, 100]} stroke={chartText} fontSize={11} tickFormatter={(v) => `${v}%`} />
                        <Tooltip formatter={(v) => `${v}%`} />
                        <Legend />
                        <Bar dataKey="averagePercentage" name="Average %" fill="#6366F1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="passRate" name="Pass Rate %" fill="#10B981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Card>

              <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-3 px-4 font-bold">Subject</th>
                        <th className="py-3 px-4 font-bold text-center">Max</th>
                        <th className="py-3 px-4 font-bold text-center">Evaluated</th>
                        <th className="py-3 px-4 font-bold text-center">Avg Marks</th>
                        <th className="py-3 px-4 font-bold text-center">Highest / Lowest</th>
                        <th className="py-3 px-4 font-bold text-right">Pass Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {perfData.subjects.map((sub) => (
                        <tr key={sub.examSubjectId}>
                          <td className="py-3 px-4 font-semibold">{sub.subjectName}</td>
                          <td className="py-3 px-4 text-center font-mono">{sub.totalMarks}</td>
                          <td className="py-3 px-4 text-center font-mono">{sub.evaluatedStudents}</td>
                          <td className="py-3 px-4 text-center font-mono font-bold text-primary-600">
                            {sub.averageMarks} ({sub.averagePercentage}%)
                          </td>
                          <td className="py-3 px-4 text-center font-mono">
                            {sub.highestMarks} / {sub.lowestMarks}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Badge variant={sub.passRate >= 70 ? "success" : "warning"}>
                              {sub.passRate}%
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ReportErrorState({ error, onRetry }) {
  if (error?.status === 403) {
    return (
      <AccessDeniedCard
        message={error.message || "You do not have permission to view this report."}
      />
    );
  }
  return (
    <Card className="p-8 text-center space-y-3">
      <AlertCircle className="h-8 w-8 text-rose-500 mx-auto" />
      <p className="text-sm font-semibold text-rose-600">
        {error?.message || "Failed to load report data."}
      </p>
      <Button type="button" size="sm" variant="outline" leftIcon={RefreshCw} onClick={onRetry}>
        Retry
      </Button>
    </Card>
  );
}

function EmptyChartMessage({ message }) {
  return (
    <div className="h-48 flex flex-col items-center justify-center text-center text-xs text-slate-400 space-y-2">
      <BarChart3 className="h-8 w-8 text-slate-300 dark:text-slate-600" />
      <p>{message}</p>
    </div>
  );
}
