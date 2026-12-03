"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  MessageCircle,
  Send,
  Clock,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Search,
  RefreshCw,
  ExternalLink,
  UserX,
  ListChecks,
  History,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { reminderService } from "@/services/reminderService";
import { classService } from "@/services/classService";
import { cn, formatPKR } from "@/lib/utils";

const TABS = [
  { id: "fees", label: "Fee Reminders", icon: MessageCircle },
  { id: "queue", label: "Queued Reminders", icon: ListChecks },
  { id: "absent", label: "Absent Alerts", icon: UserX },
  { id: "logs", label: "Delivery Logs", icon: History },
];

const MONTHS = [
  { value: "", label: "All Months" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

function getTodayYmd() {
  return new Date().toISOString().slice(0, 10);
}

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-PK", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getLogStatusVariant(status) {
  if (status === "sent") return "success";
  if (status === "failed") return "danger";
  return "warning";
}

export default function RemindersPage() {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();

  const canManageReminders =
    !authLoading && (user?.role === "owner" || user?.role === "staff");

  const [activeTab, setActiveTab] = useState("fees");
  const [classesList, setClassesList] = useState([]);

  // 1. FEE REMINDERS STATE
  const now = new Date();
  const [feeFilters, setFeeFilters] = useState({
    month: String(now.getMonth() + 1),
    year: String(now.getFullYear()),
    classId: "",
    status: "all",
  });
  const [feePreviews, setFeePreviews] = useState([]);
  const [selectedFeeIds, setSelectedFeeIds] = useState([]);
  const [forceResend, setForceResend] = useState(false);
  const [loadingFees, setLoadingFees] = useState(false);
  const [feeError, setFeeError] = useState("");
  const [isSendingFees, setIsSendingFees] = useState(false);
  const [lastFeeSendResult, setLastFeeSendResult] = useState(null);

  // 2. QUEUE STATE
  const [queueItems, setQueueItems] = useState([]);
  const [selectedQueueIds, setSelectedQueueIds] = useState([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [queueError, setQueueError] = useState("");
  const [isSendingQueue, setIsSendingQueue] = useState(false);
  const [lastQueueResult, setLastQueueResult] = useState(null);

  // 3. ABSENT ALERTS STATE
  const [absentDate, setAbsentDate] = useState(() => getTodayYmd());
  const [absentClassId, setAbsentClassId] = useState("");
  const [absentItems, setAbsentItems] = useState([]);
  const [loadingAbsent, setLoadingAbsent] = useState(false);
  const [absentError, setAbsentError] = useState("");

  // 4. LOGS STATE
  const [logFilters, setLogFilters] = useState({
    date: "",
    student: "",
    status: "",
    channel: "",
  });
  const [debouncedStudent, setDebouncedStudent] = useState("");
  const [logsPage, setLogsPage] = useState(1);
  const [logs, setLogs] = useState([]);
  const [logsMeta, setLogsMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedStudent(logFilters.student.trim());
      setLogsPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [logFilters.student]);

  useEffect(() => {
    if (!canManageReminders) return;
    let ignore = false;
    classService
      .getClasses({ limit: 100 })
      .then((res) => {
        if (ignore) return;
        const list = res?.data?.classes || res?.data || [];
        setClassesList(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!ignore) setClassesList([]);
      });
    return () => {
      ignore = true;
    };
  }, [canManageReminders]);

  // Fetch Fee Previews
  const fetchFeePreviews = useCallback(async () => {
    if (!canManageReminders) return;
    setLoadingFees(true);
    setFeeError("");
    try {
      const payload = {
        month: feeFilters.month ? Number(feeFilters.month) : undefined,
        year: feeFilters.year ? Number(feeFilters.year) : undefined,
        classId: feeFilters.classId ? Number(feeFilters.classId) : undefined,
        status: feeFilters.status || "all",
      };
      const res = await reminderService.previewFees(payload);
      const items = Array.isArray(res?.data) ? res.data : [];
      setFeePreviews(items);
      setSelectedFeeIds(items.filter((i) => !i.sentWithin24h).map((i) => i.feeId));
    } catch (err) {
      setFeeError(err?.message || "Failed to load fee reminder previews.");
    } finally {
      setLoadingFees(false);
    }
  }, [canManageReminders, feeFilters]);

  // Fetch Queue
  const fetchQueue = useCallback(async () => {
    if (!canManageReminders) return;
    setLoadingQueue(true);
    setQueueError("");
    try {
      const res = await reminderService.getQueue();
      const items = Array.isArray(res?.data) ? res.data : [];
      setQueueItems(items);
      setSelectedQueueIds(items.map((i) => i.reminderId));
    } catch (err) {
      setQueueError(err?.message || "Failed to load queued reminders.");
    } finally {
      setLoadingQueue(false);
    }
  }, [canManageReminders]);

  // Fetch Absent Alerts
  const fetchAbsent = useCallback(async () => {
    if (!canManageReminders) return;
    setLoadingAbsent(true);
    setAbsentError("");
    try {
      const res = await reminderService.previewAbsent({
        date: absentDate || undefined,
        classId: absentClassId ? Number(absentClassId) : undefined,
      });
      setAbsentItems(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setAbsentError(err?.message || "Failed to load absent student alerts.");
    } finally {
      setLoadingAbsent(false);
    }
  }, [canManageReminders, absentDate, absentClassId]);

  // Fetch Delivery Logs
  const fetchLogs = useCallback(async () => {
    if (!canManageReminders) return;
    setLoadingLogs(true);
    setLogsError("");
    try {
      const res = await reminderService.getLogs({
        date: logFilters.date || undefined,
        student: debouncedStudent || undefined,
        status: logFilters.status || undefined,
        channel: logFilters.channel || undefined,
        page: logsPage,
        limit: 20,
      });
      const items = Array.isArray(res?.data) ? res.data : res?.data?.logs || [];
      setLogs(items);
      setLogsMeta(res?.meta || { page: logsPage, limit: 20, total: items.length, totalPages: 1 });
    } catch (err) {
      setLogsError(err?.message || "Failed to load reminder delivery logs.");
    } finally {
      setLoadingLogs(false);
    }
  }, [canManageReminders, logFilters.date, logFilters.status, logFilters.channel, debouncedStudent, logsPage]);

  useEffect(() => {
    if (!canManageReminders) return;
    let ignore = false;
    Promise.resolve().then(() => {
      if (ignore) return;
      if (activeTab === "fees") fetchFeePreviews();
      else if (activeTab === "queue") fetchQueue();
      else if (activeTab === "absent") fetchAbsent();
      else if (activeTab === "logs") fetchLogs();
    });
    return () => {
      ignore = true;
    };
  }, [canManageReminders, activeTab, fetchFeePreviews, fetchQueue, fetchAbsent, fetchLogs]);

  const handleToggleFee = (feeId) => {
    setSelectedFeeIds((prev) =>
      prev.includes(feeId) ? prev.filter((id) => id !== feeId) : [...prev, feeId]
    );
  };

  const handleSendFeeReminders = async () => {
    if (selectedFeeIds.length === 0 || isSendingFees) return;
    setIsSendingFees(true);
    setLastFeeSendResult(null);
    try {
      const res = await reminderService.sendFees({
        feeIds: selectedFeeIds,
        force: forceResend,
      });
      const result = res?.data || {};
      setLastFeeSendResult(result);
      toast.success(
        `Sent ${result.sentCount || 0} fee reminder(s), skipped ${result.skippedCount || 0}.`
      );
      await fetchFeePreviews();
    } catch (err) {
      toast.error(err?.message || "Failed to dispatch fee reminders.");
    } finally {
      setIsSendingFees(false);
    }
  };

  const handleToggleQueueItem = (reminderId) => {
    setSelectedQueueIds((prev) =>
      prev.includes(reminderId)
        ? prev.filter((id) => id !== reminderId)
        : [...prev, reminderId]
    );
  };

  const handleSendQueued = async () => {
    if (selectedQueueIds.length === 0 || isSendingQueue) return;
    setIsSendingQueue(true);
    setLastQueueResult(null);
    try {
      const res = await reminderService.sendQueue({
        reminderIds: selectedQueueIds,
      });
      const result = res?.data || {};
      setLastQueueResult(result);
      toast.success(`Dispatched ${result.sentCount || 0} queued reminder(s).`);
      await fetchQueue();
    } catch (err) {
      toast.error(err?.message || "Failed to dispatch queued reminders.");
    } finally {
      setIsSendingQueue(false);
    }
  };

  if (authLoading) {
    return (
      <div className="py-16 text-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary-600" />
      </div>
    );
  }

  if (!canManageReminders) {
    return (
      <AccessDeniedCard
        title="Access Denied (403 Forbidden)"
        message="The Reminders Center is available only to Academy Owners and Staff members."
      />
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <MessageCircle className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
            <span>WhatsApp Reminders Center</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Preview fee alerts, process due-soon reminder queues, notify parents of absences, and review dispatch logs.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer",
                isActive
                  ? "bg-primary-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: FEE REMINDERS */}
      {activeTab === "fees" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Month</label>
                  <select
                    value={feeFilters.month}
                    onChange={(e) => setFeeFilters({ ...feeFilters, month: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value || "all"} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Year</label>
                  <input
                    type="number"
                    min="2020"
                    max="2100"
                    value={feeFilters.year}
                    onChange={(e) => setFeeFilters({ ...feeFilters, year: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Class</label>
                  <select
                    value={feeFilters.classId}
                    onChange={(e) => setFeeFilters({ ...feeFilters, classId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="">All Classes</option>
                    {classesList.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                        {cls.section ? ` - ${cls.section}` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Fee Status</label>
                  <select
                    value={feeFilters.status}
                    onChange={(e) => setFeeFilters({ ...feeFilters, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="all">All Unpaid</option>
                    <option value="pending">Pending</option>
                    <option value="partial">Partial</option>
                    <option value="overdue">Overdue</option>
                  </select>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchFeePreviews}
                  isLoading={loadingFees}
                  leftIcon={RefreshCw}
                  className="text-xs h-9"
                >
                  Preview
                </Button>
              </div>
            </CardContent>
          </Card>

          {lastFeeSendResult && (
            <Card className="p-4 border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    Dispatched {lastFeeSendResult.sentCount || 0} reminder(s), skipped{" "}
                    {lastFeeSendResult.skippedCount || 0} (24-hour rate limit).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setLastFeeSendResult(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {Array.isArray(lastFeeSendResult.sent) && lastFeeSendResult.sent.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {lastFeeSendResult.sent.map((s) => (
                    <a
                      key={s.feeId}
                      href={s.waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                    >
                      <span>Open WhatsApp: {s.studentName}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}

              {Array.isArray(lastFeeSendResult.skipped) && lastFeeSendResult.skipped.length > 0 && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
                  {lastFeeSendResult.skipped.map((sk) => (
                    <p key={sk.feeId}>
                      • Skipped {sk.studentName}: {sk.reason}
                    </p>
                  ))}
                </div>
              )}
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
              <div>
                <CardTitle className="text-base font-bold">
                  Unpaid Fee Reminder Previews ({feePreviews.length})
                </CardTitle>
                <CardDescription>
                  Select invoices to log and launch WhatsApp messages.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceResend}
                    onChange={(e) => setForceResend(e.target.checked)}
                    className="rounded border-slate-300 text-primary-600"
                  />
                  <span>Override 24h limit</span>
                </label>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSendFeeReminders}
                  isLoading={isSendingFees}
                  disabled={selectedFeeIds.length === 0 || isSendingFees}
                  leftIcon={Send}
                  className="text-xs"
                >
                  Log &amp; Send ({selectedFeeIds.length})
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {loadingFees ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={`fee-skel-${i}`} className="h-20 w-full rounded-xl" />
                  ))}
                </div>
              ) : feeError ? (
                <div className="py-8 text-center space-y-2">
                  <AlertCircle className="h-7 w-7 text-rose-500 mx-auto" />
                  <p className="text-xs text-rose-600">{feeError}</p>
                  <Button variant="outline" size="sm" onClick={fetchFeePreviews}>
                    Retry
                  </Button>
                </div>
              ) : feePreviews.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No unpaid fee reminders found for the selected filters.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 pb-1">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFeeIds(
                          selectedFeeIds.length === feePreviews.length
                            ? []
                            : feePreviews.map((i) => i.feeId)
                        )
                      }
                      className="font-semibold text-primary-600 hover:underline"
                    >
                      {selectedFeeIds.length === feePreviews.length ? "Deselect All" : "Select All"}
                    </button>
                  </div>

                  {feePreviews.map((item) => {
                    const checked = selectedFeeIds.includes(item.feeId);
                    return (
                      <div
                        key={item.feeId}
                        className={cn(
                          "rounded-xl border p-3.5 transition-colors",
                          checked
                            ? "border-primary-300 bg-primary-50/30 dark:border-primary-800 dark:bg-primary-950/20"
                            : "border-slate-200 dark:border-slate-800"
                        )}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <label className="flex items-start gap-3 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleFee(item.feeId)}
                              className="mt-1 rounded border-slate-300 text-primary-600"
                            />
                            <div className="space-y-1 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-slate-900 dark:text-white">
                                  {item.studentName}
                                </span>
                                <Badge variant="neutral" className="text-[10px]">
                                  {item.className} • Roll #{item.rollNo}
                                </Badge>
                                <Badge variant="warning" className="text-[10px] font-mono">
                                  Balance: {formatPKR(item.balance)}
                                </Badge>
                                {item.sentWithin24h && (
                                  <Badge variant="info" className="text-[10px]">
                                    Sent in last 24h
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500">
                                Parent: {item.formattedPhone || item.parentPhone} • {item.monthName} {item.year} • Due: {item.dueDate}
                              </p>
                              <p className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 rounded-lg border border-slate-100 dark:border-slate-800 p-2 mt-1">
                                {item.message}
                              </p>
                            </div>
                          </label>

                          <a
                            href={item.waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 shrink-0"
                          >
                            <span>WhatsApp</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: QUEUED REMINDERS */}
      {activeTab === "queue" && (
        <div className="space-y-4">
          {lastQueueResult && (
            <Card className="p-4 border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                Marked {lastQueueResult.sentCount || 0} queued reminder(s) as sent.
              </p>
              {Array.isArray(lastQueueResult.sent) && lastQueueResult.sent.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {lastQueueResult.sent.map((item) => (
                    <a
                      key={item.reminderId}
                      href={item.waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                    >
                      <span>WhatsApp #{item.reminderId}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
              <div>
                <CardTitle className="text-base font-bold">
                  Pending Queue ({queueItems.length})
                </CardTitle>
                <CardDescription>
                  Automated fee due-soon reminders waiting to be dispatched.
                </CardDescription>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchQueue}
                  isLoading={loadingQueue}
                  leftIcon={RefreshCw}
                  className="text-xs"
                >
                  Refresh
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSendQueued}
                  isLoading={isSendingQueue}
                  disabled={selectedQueueIds.length === 0 || isSendingQueue}
                  leftIcon={Send}
                  className="text-xs"
                >
                  Dispatch Selected ({selectedQueueIds.length})
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {loadingQueue ? (
                <Skeleton className="h-28 w-full rounded-xl" />
              ) : queueError ? (
                <div className="py-8 text-center text-xs text-rose-500">{queueError}</div>
              ) : queueItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  The reminder queue is currently empty.
                </div>
              ) : (
                queueItems.map((q) => {
                  const checked = selectedQueueIds.includes(q.reminderId);
                  return (
                    <div
                      key={q.reminderId}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                    >
                      <label className="flex items-start gap-3 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleQueueItem(q.reminderId)}
                          className="mt-1 rounded border-slate-300 text-primary-600"
                        />
                        <div className="space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-slate-900 dark:text-white">
                              {q.studentName}
                            </span>
                            <Badge variant="neutral" className="text-[10px]">{q.className}</Badge>
                            {q.balance !== null && q.balance !== undefined && (
                              <Badge variant="warning" className="text-[10px] font-mono">
                                Balance: {formatPKR(q.balance)}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Queued: {formatDateTime(q.queuedAt)} • Phone: {q.parentPhone}
                          </p>
                          <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 rounded-lg p-2">
                            {q.message}
                          </p>
                        </div>
                      </label>

                      <a
                        href={q.waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 shrink-0"
                      >
                        <span>WhatsApp</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: ABSENT STUDENT ALERTS */}
      {activeTab === "absent" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="w-full sm:w-48">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Attendance Date
                  </label>
                  <input
                    type="date"
                    value={absentDate}
                    onChange={(e) => setAbsentDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>

                <div className="w-full sm:w-56">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Filter Class
                  </label>
                  <select
                    value={absentClassId}
                    onChange={(e) => setAbsentClassId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="">All Classes</option>
                    {classesList.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                        {cls.section ? ` - ${cls.section}` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchAbsent}
                  isLoading={loadingAbsent}
                  leftIcon={RefreshCw}
                  className="text-xs h-9"
                >
                  Load Absent Students
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-bold">
                Absent Students ({absentItems.length})
              </CardTitle>
              <CardDescription>
                One-click WhatsApp absence alerts for parents on {absentDate}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingAbsent ? (
                <Skeleton className="h-24 w-full rounded-xl" />
              ) : absentError ? (
                <div className="py-8 text-center text-xs text-rose-500">{absentError}</div>
              ) : absentItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No absent students recorded for this date and filter.
                </div>
              ) : (
                absentItems.map((item) => (
                  <div
                    key={item.attendanceId}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {item.studentName}
                        </span>
                        <Badge variant="danger" className="text-[10px]">Absent</Badge>
                        <Badge variant="neutral" className="text-[10px]">
                          {item.className} • Roll #{item.rollNo}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Parent Phone: {item.parentPhone} • Date: {item.date}
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 rounded-lg p-2">
                        {item.message}
                      </p>
                    </div>

                    <a
                      href={item.waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 shrink-0"
                    >
                      <span>Notify Parent</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: DELIVERY LOGS */}
      {activeTab === "logs" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="relative lg:col-span-2">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={logFilters.student}
                    onChange={(e) => setLogFilters({ ...logFilters, student: e.target.value })}
                    placeholder="Search student name, roll no, or phone..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
                  />
                </div>

                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                  <input
                    type="date"
                    value={logFilters.date}
                    onChange={(e) => {
                      setLogFilters({ ...logFilters, date: e.target.value });
                      setLogsPage(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
                  />
                </div>

                <select
                  value={logFilters.status}
                  onChange={(e) => {
                    setLogFilters({ ...logFilters, status: e.target.value });
                    setLogsPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="">All Statuses</option>
                  <option value="sent">Sent</option>
                  <option value="queued">Queued</option>
                  <option value="failed">Failed</option>
                </select>

                <select
                  value={logFilters.channel}
                  onChange={(e) => {
                    setLogFilters({ ...logFilters, channel: e.target.value });
                    setLogsPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="">All Channels</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                  <option value="email">Email</option>
                </select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-bold">Dispatch Audit History</CardTitle>
                <CardDescription>
                  Total records: {logsMeta.total}
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchLogs}
                isLoading={loadingLogs}
                leftIcon={RefreshCw}
                className="text-xs"
              >
                Refresh
              </Button>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Recipient</th>
                      <th className="py-3 px-4">Fee / Channel</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Message</th>
                      <th className="py-3 px-4">Sent At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {loadingLogs ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <tr key={`log-skel-${i}`} className="animate-pulse">
                          <td className="py-3 px-4"><Skeleton className="h-4 w-28" /></td>
                          <td className="py-3 px-4"><Skeleton className="h-4 w-24" /></td>
                          <td className="py-3 px-4"><Skeleton className="h-4 w-20" /></td>
                          <td className="py-3 px-4"><Skeleton className="h-4 w-16" /></td>
                          <td className="py-3 px-4"><Skeleton className="h-4 w-48" /></td>
                          <td className="py-3 px-4"><Skeleton className="h-4 w-24" /></td>
                        </tr>
                      ))
                    ) : logsError ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-rose-500">
                          {logsError}
                        </td>
                      </tr>
                    ) : logs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          No reminder logs match your filters.
                        </td>
                      </tr>
                    ) : (
                      logs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {log.student?.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {log.student?.className} • #{log.student?.rollNo}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {log.recipientPhone}
                          </td>
                          <td className="py-3 px-4">
                            <span className="capitalize font-medium text-slate-700 dark:text-slate-200">
                              {log.channel}
                            </span>
                            {log.fee && (
                              <p className="text-[10px] text-slate-400">
                                {log.fee.monthName} {log.fee.year}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant={getLogStatusVariant(log.status)} className="text-[10px] capitalize">
                              {log.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <p className="line-clamp-2 text-slate-600 dark:text-slate-300" title={log.message}>
                              {log.message}
                            </p>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {formatDateTime(log.sentAt)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {logsMeta.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-4 py-3">
                  <span className="text-xs text-slate-500">
                    Page {logsMeta.page} of {logsMeta.totalPages} ({logsMeta.total} records)
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={logsPage <= 1 || loadingLogs}
                      onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                      leftIcon={ChevronLeft}
                      className="h-8 text-xs"
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={logsPage >= logsMeta.totalPages || loadingLogs}
                      onClick={() => setLogsPage((p) => p + 1)}
                      className="h-8 text-xs"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
