"use client";

import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wallet,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  Search,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  FileText,
  Printer,
  X,
  Receipt,
  MoreVertical,
  Edit3,
  BookOpen,
  Users,
  Check,
  Send,
  ArrowRight,
  Sparkles,
  Download,
  Plus,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { cn, formatPKR } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useApi, globalMutate } from "@/hooks/useApi";
import { feeService } from "@/services/feeService";
import { classService } from "@/services/classService";
import { studentService } from "@/services/studentService";
import { reminderService } from "@/services/reminderService";

const PAYMENT_METHODS = [
  { id: "cash", label: "Cash" },
  { id: "jazzcash", label: "JazzCash" },
  { id: "easypaisa", label: "Easypaisa" },
  { id: "bank_transfer", label: "Bank Transfer" },
];

export default function FeesPage() {
  const toast = useToast();

  // Active view tab: "vouchers" | "structure"
  const [activeTab, setActiveTab] = useState("vouchers");

  // Selected Month & Year (Default to current)
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());

  // Filter state
  const [selectedClass, setSelectedClass] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All"); // All | Paid | Pending | Overdue | Partial
  const [currentPage, setCurrentPage] = useState(1);

  // Debounce search by 400ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Modals state
  const [isCollectModalOpen, setIsCollectModalOpen] = useState(false);
  const [collectStep, setCollectStep] = useState(1); // 1: Pick Student, 2: Payment Details, 3: Success Receipt
  const [collectForm, setCollectForm] = useState({
    fee: null,
    amount: "",
    method: "cash",
    note: "",
    date: new Date().toISOString().slice(0, 10),
  });
  const [collectError, setCollectError] = useState("");
  const [isCollecting, setIsCollecting] = useState(false);
  const [latestReceipt, setLatestReceipt] = useState(null);

  // Reminders Modal state
  const [isRemindersModalOpen, setIsRemindersModalOpen] = useState(false);
  const [previewReminders, setPreviewReminders] = useState([]);
  const [selectedReminderFeeIds, setSelectedReminderFeeIds] = useState([]);
  const [isLoadingReminders, setIsLoadingReminders] = useState(false);
  const [isSendingReminders, setIsSendingReminders] = useState(false);

  // View Receipt Modal state
  const [viewingReceipt, setViewingReceipt] = useState(null);

  // Edit Fee Structure Modal state
  const [editingStructure, setEditingStructure] = useState(null);
  const [structureFeeInput, setStructureFeeInput] = useState("");
  const [applyToActive, setApplyToActive] = useState(false);
  const [isSavingStructure, setIsSavingStructure] = useState(false);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);

  // 1. Fetch Classes for dropdown
  const { data: classesData } = useApi("classes", () => classService.getClasses());
  const classesList = useMemo(() => (Array.isArray(classesData) ? classesData : []), [classesData]);

  // 2. Fetch Fee Summary Metrics
  const summaryKey = `fee-summary-${selectedMonth}-${selectedYear}`;
  const { data: summaryData, loading: summaryLoading, refetch: refetchSummary } = useApi(
    summaryKey,
    () => feeService.getSummary(selectedMonth, selectedYear)
  );

  // 3. Fetch Fee Invoices List
  const feesQueryKey = `fees-${selectedMonth}-${selectedYear}-${selectedClass}-${statusFilter}-${debouncedSearch}-${currentPage}`;
  const {
    data: feesData,
    meta: feesMeta,
    loading: feesLoading,
    error: feesError,
    refetch: refetchFees,
  } = useApi(feesQueryKey, () =>
    feeService.getFees({
      month: selectedMonth,
      year: selectedYear,
      classId: selectedClass !== "all" ? selectedClass : undefined,
      status: statusFilter !== "All" ? statusFilter.toLowerCase() : undefined,
      q: debouncedSearch || undefined,
      page: currentPage,
      limit: 10,
    })
  );

  const feeRecords = useMemo(() => (Array.isArray(feesData) ? feesData : []), [feesData]);
  const totalPages = feesMeta?.totalPages || 1;
  const totalCount = feesMeta?.total || feeRecords.length;

  // 4. Fetch Fee Structure
  const {
    data: structureData,
    loading: structureLoading,
    refetch: refetchStructure,
  } = useApi("fee-structure", () => feeService.getStructure());
  const structureList = useMemo(
    () => (Array.isArray(structureData?.classes) ? structureData.classes : []),
    [structureData]
  );

  // Generate Monthly Invoices
  const handleGenerateInvoices = async () => {
    setIsGenerating(true);
    try {
      const res = await feeService.generateFees({
        month: selectedMonth,
        year: selectedYear,
        classId: selectedClass !== "all" ? Number(selectedClass) : undefined,
      });

      toast.success(
        `Generated ${res.data?.created || 0} monthly invoices (${res.data?.skipped || 0} already generated).`
      );
      refetchFees();
      refetchSummary();
    } catch (err) {
      toast.error(err.message || "Failed to generate monthly fees.");
    } finally {
      setIsGenerating(false);
    }
  };

  // Pick Student from Invoice row to Collect Payment
  const handleOpenCollectForFee = (record) => {
    setCollectForm({
      fee: record,
      amount: String(record.balance > 0 ? record.balance : record.amount),
      method: "cash",
      note: "",
      date: new Date().toISOString().slice(0, 10),
    });
    setCollectError("");
    setCollectStep(2);
    setIsCollectModalOpen(true);
  };

  // Submit Payment in Collect Modal
  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    const feeItem = collectForm.fee;
    if (!feeItem) return;

    const enteredAmount = Number(collectForm.amount);
    if (!enteredAmount || enteredAmount <= 0) {
      setCollectError("Please enter a valid amount in PKR");
      return;
    }

    setIsCollecting(true);
    setCollectError("");
    try {
      const res = await feeService.collectPayment({
        feeId: feeItem.id,
        studentId: feeItem.studentId,
        amount: enteredAmount,
        method: collectForm.method,
        note: collectForm.note || undefined,
      });

      const payment = res.data?.payment;
      const receiptObj = {
        receiptNumber: payment?.receiptNo || `REC-${Date.now().toString().slice(-6)}`,
        studentName: feeItem.studentName,
        rollNumber: feeItem.rollNo || feeItem.rollNumber || "N/A",
        className: feeItem.className,
        amount: enteredAmount,
        balance: res.data?.updatedFee?.balance || 0,
        paymentMethod: collectForm.method.toUpperCase(),
        date: collectForm.date,
        parentPhone: feeItem.parentPhone || feeItem.phone,
      };

      setLatestReceipt(receiptObj);
      setCollectStep(3);
      toast.success(`Received ${formatPKR(enteredAmount)} from ${feeItem.studentName}.`);
      refetchFees();
      refetchSummary();
    } catch (err) {
      setCollectError(err.message || "Payment collection failed.");
    } finally {
      setIsCollecting(false);
    }
  };

  // Open Preview Reminders Modal
  const handleOpenReminders = async () => {
    setIsLoadingReminders(true);
    setIsRemindersModalOpen(true);
    try {
      const res = await reminderService.previewFees({
        month: selectedMonth,
        year: selectedYear,
        classId: selectedClass !== "all" ? Number(selectedClass) : undefined,
        status: "pending",
      });
      const items = res.data || [];
      setPreviewReminders(items);
      setSelectedReminderFeeIds(items.map((i) => i.feeId || i.id));
    } catch (err) {
      toast.error(err.message || "Failed to preview fee reminders.");
    } finally {
      setIsLoadingReminders(false);
    }
  };

  // Toggle Reminder Selection
  const handleToggleReminder = (feeId) => {
    setSelectedReminderFeeIds((prev) =>
      prev.includes(feeId) ? prev.filter((id) => id !== feeId) : [...prev, feeId]
    );
  };

  // Send WhatsApp Reminders
  const handleSendBatchReminders = async () => {
    if (selectedReminderFeeIds.length === 0) return;
    setIsSendingReminders(true);
    try {
      const res = await reminderService.sendFees({
        feeIds: selectedReminderFeeIds,
        force: false,
      });

      const links = res.data?.links || [];
      if (links.length > 0 && links[0].link) {
        window.open(links[0].link, "_blank");
      }

      toast.success(
        `Dispatched ${res.data?.sentCount || 0} reminders (${res.data?.skippedCount || 0} skipped under 24h limit).`
      );
      setIsRemindersModalOpen(false);
    } catch (err) {
      toast.error(err.message || "Failed to dispatch reminders.");
    } finally {
      setIsSendingReminders(false);
    }
  };

  // Save updated fee structure
  const handleSaveFeeStructure = async (e) => {
    e.preventDefault();
    if (!editingStructure || !structureFeeInput) return;

    setIsSavingStructure(true);
    try {
      await feeService.updateStructure({
        updates: [
          {
            classId: editingStructure.classId || editingStructure.id,
            monthlyFee: Number(structureFeeInput),
          },
        ],
        applyToActiveStudents: applyToActive,
      });

      toast.success(`Updated fee structure for ${editingStructure.className || editingStructure.name}.`);
      setEditingStructure(null);
      refetchStructure();
    } catch (err) {
      toast.error(err.message || "Failed to update fee structure.");
    } finally {
      setIsSavingStructure(false);
    }
  };

  // Print Receipt
  const handlePrintReceipt = (receipt) => {
    if (!receipt) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      window.print();
      return;
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Fee Receipt - ${receipt.receiptNumber}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #1e293b; background: #fff; }
            .receipt { border: 2px solid #6366f1; border-radius: 14px; padding: 24px; max-width: 440px; margin: 20px auto; }
            .header { text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 14px; margin-bottom: 16px; }
            .brand { font-size: 20px; font-weight: 800; color: #4338ca; }
            .rec-no { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 6px; }
            .row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 13px; }
            .total-row { font-size: 16px; font-weight: 800; color: #059669; border-top: 1px solid #cbd5e1; padding-top: 10px; margin-top: 10px; }
            .footer { text-align: center; font-size: 11px; color: #94a3b8; margin-top: 20px; border-top: 1px dashed #cbd5e1; padding-top: 12px; }
          </style>
        </head>
        <body>
          <div class="receipt">
            <div class="header">
              <div class="brand">ACADEMY MANAGER</div>
              <div class="rec-no">Receipt #: ${receipt.receiptNumber}</div>
            </div>
            <div class="row"><span>Date:</span><strong>${receipt.date}</strong></div>
            <div class="row"><span>Student Name:</span><strong>${receipt.studentName}</strong></div>
            <div class="row"><span>Roll Number:</span><strong>${receipt.rollNumber}</strong></div>
            <div class="row"><span>Class / Batch:</span><strong>${receipt.className}</strong></div>
            <div class="row"><span>Payment Method:</span><strong>${receipt.paymentMethod}</strong></div>
            <div class="row total-row"><span>Amount Received:</span><span>Rs. ${Number(receipt.amount || 0).toLocaleString()}</span></div>
            <div class="row"><span>Remaining Balance:</span><strong>Rs. ${Number(receipt.balance || 0).toLocaleString()}</strong></div>
            <div class="footer"><p>Thank you for the fee payment.</p></div>
          </div>
          <script>window.onload = function() { window.print(); }<\/script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // CSV Export
  const handleExportCsv = async () => {
    try {
      await feeService.exportCsv({
        month: selectedMonth,
        year: selectedYear,
        classId: selectedClass !== "all" ? Number(selectedClass) : undefined,
      });
      toast.success("Fee report downloaded as CSV.");
    } catch (err) {
      toast.error(err.message || "Export failed.");
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Header & Tab Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Fee Management
            </h1>
            <Badge variant="info" className="text-xs">
              {totalCount} Invoices
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Monthly PKR tuition vouchers, JazzCash/Easypaisa tracking, receipts, and WhatsApp reminders.
          </p>
        </div>

        {/* Tab Switcher & Quick Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              onClick={() => setActiveTab("vouchers")}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
                activeTab === "vouchers"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[#131A2E] dark:text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              )}
            >
              Fee Vouchers
            </button>
            <button
              onClick={() => setActiveTab("structure")}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
                activeTab === "structure"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[#131A2E] dark:text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              )}
            >
              Fee Structure
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            leftIcon={Download}
            className="text-xs"
          >
            Export CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateInvoices}
            isLoading={isGenerating}
            leftIcon={Sparkles}
            className="text-xs"
          >
            Generate Invoices
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenReminders}
            leftIcon={MessageCircle}
            className="text-xs shadow-md shadow-primary-500/20"
          >
            Send Reminders
          </Button>
        </div>
      </div>

      {/* 2. Top Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {/* Expected */}
        <Card className="p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Expected Revenue
          </span>
          <div className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-mono">
            {formatPKR(summaryData?.expected || 0)}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Total billable tuition</p>
        </Card>

        {/* Collected */}
        <Card className="p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-emerald-500">
            Collected (PKR)
          </span>
          <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">
            {formatPKR(summaryData?.collected || 0)}
          </div>
          <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
            {summaryData?.collectionPercent || 0}% collection rate
          </p>
        </Card>

        {/* Pending */}
        <Card className="p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-amber-500">
            Pending Dues
          </span>
          <div className="mt-1 text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400 font-mono">
            {formatPKR(summaryData?.pending || 0)}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Awaiting collection</p>
        </Card>

        {/* Overdue */}
        <Card className="p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-rose-500">
            Overdue Fees
          </span>
          <div className="mt-1 text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400 font-mono">
            {formatPKR(summaryData?.overdue || 0)}
          </div>
          <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400 font-medium">Past due deadline</p>
        </Card>
      </div>

      {activeTab === "vouchers" ? (
        <>
          {/* 3. Filter Controls Bar */}
          <Card className="p-4">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              {/* Search */}
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search student name or roll number..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs text-slate-900 focus:border-primary-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Month, Class, Status Filters */}
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Month Picker */}
                <select
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {new Date(2026, i, 1).toLocaleString("default", { month: "long" })}
                    </option>
                  ))}
                </select>

                {/* Class Filter */}
                <select
                  value={selectedClass}
                  onChange={(e) => {
                    setSelectedClass(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Classes</option>
                  {classesList.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>

                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="All">All Statuses</option>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                  <option value="Partial">Partial</option>
                  <option value="Overdue">Overdue</option>
                </select>
              </div>
            </div>
          </Card>

          {/* 4. Fee Invoices Table */}
          {feesLoading ? (
            <Card className="p-6">
              <div className="space-y-3 animate-pulse">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            </Card>
          ) : feeRecords.length === 0 ? (
            <Card className="py-16 text-center">
              <Wallet className="h-12 w-12 text-slate-300 mx-auto mb-3" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No fee vouchers found
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                No fee invoices generated for this period and filter criteria. Click &quot;Generate Invoices&quot; to create monthly vouchers.
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={handleGenerateInvoices}
                leftIcon={Sparkles}
                className="mt-4"
              >
                Generate Monthly Invoices
              </Button>
            </Card>
          ) : (
            <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Student</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Roll No</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Class</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Total Fee</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Paid Amount</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Balance</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Due Date</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Status</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {feeRecords.map((fee, idx) => {
                      const balance = fee.balance !== undefined ? fee.balance : Math.max(0, (fee.amount || 0) - (fee.paidAmount || 0));
                      const isFullyPaid = fee.status === "paid" || balance === 0;

                      return (
                        <tr key={`fee-row-${fee.id || fee.feeId || idx}-${idx}`} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                            {fee.studentName}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-500">
                            {fee.rollNo || fee.rollNumber || "N/A"}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {fee.className}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                            Rs. {Number(fee.amount || 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                            Rs. {Number(fee.paidAmount || fee.paid_amount || 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">
                            Rs. {Number(balance).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-slate-500 font-mono">
                            {fee.dueDate ? fee.dueDate.slice(0, 10) : "10th of month"}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant={
                                fee.status === "paid" ? "success" : fee.status === "overdue" ? "danger" : "warning"
                              }
                              className="capitalize text-[10px]"
                            >
                              {fee.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              {!isFullyPaid ? (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => handleOpenCollectForFee(fee)}
                                  className="h-7 text-xs px-2.5 shadow-xs"
                                >
                                  Collect
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    handlePrintReceipt({
                                      receiptNumber: fee.receiptNumber || `BFA-REC-${fee.id}`,
                                      studentName: fee.studentName,
                                      rollNumber: fee.rollNo || fee.rollNumber,
                                      className: fee.className,
                                      amount: fee.paidAmount || fee.amount,
                                      balance: 0,
                                      paymentMethod: "CASH",
                                      date: fee.dueDate,
                                    })
                                  }
                                  leftIcon={Printer}
                                  className="h-7 text-xs px-2"
                                >
                                  Receipt
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span>Page {currentPage} of {totalPages}</span>
                  <div className="flex space-x-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                      className="h-7 px-2"
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                      className="h-7 px-2"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </>
      ) : (
        /* 5. TAB 2: FEE STRUCTURE PER CLASS */
        <Card className="p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900 dark:text-white">
                Tuition Fee Schedule by Class
              </h3>
              <p className="text-xs text-slate-400">
                Default monthly tuition fee applied when enrolling students and generating monthly vouchers.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-4">
            {structureList.map((cls) => (
              <div key={cls.classId || cls.id} className="py-3.5 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                    {cls.className || cls.name}
                  </h4>
                  <p className="text-xs text-slate-400">
                    Enrolled Students: {cls.totalStudents || 0}
                  </p>
                </div>

                <div className="flex items-center space-x-3">
                  <span className="font-mono font-bold text-base text-slate-900 dark:text-white">
                    Rs. {Number(cls.monthlyFee || 0).toLocaleString()}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingStructure(cls);
                      setStructureFeeInput(String(cls.monthlyFee || 3500));
                      setApplyToActive(false);
                    }}
                    leftIcon={Edit3}
                    className="h-8 text-xs"
                  >
                    Edit Fee
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 6. COLLECT FEE MODAL */}
      <Modal
        isOpen={isCollectModalOpen}
        onClose={() => setIsCollectModalOpen(false)}
        title={collectStep === 3 ? "Payment Receipt" : "Collect Tuition Fee"}
      >
        {collectStep === 2 && collectForm.fee && (
          <form onSubmit={handleSubmitPayment} className="space-y-4 text-left">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
              <p className="font-bold text-sm text-slate-900 dark:text-white">
                {collectForm.fee.studentName}
              </p>
              <p className="text-xs text-slate-400">
                {collectForm.fee.className} • Roll #{collectForm.fee.rollNo || collectForm.fee.rollNumber || "N/A"}
              </p>
              <p className="text-xs font-mono font-bold text-primary-600 mt-1">
                Outstanding Balance: Rs. {Number(collectForm.fee.balance || collectForm.fee.amount).toLocaleString()}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Amount Received (PKR) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                value={collectForm.amount}
                onChange={(e) => setCollectForm({ ...collectForm, amount: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Payment Channel <span className="text-rose-500">*</span>
              </label>
              <select
                value={collectForm.method}
                onChange={(e) => setCollectForm({ ...collectForm, method: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Receipt Note / Transaction Reference
              </label>
              <input
                type="text"
                placeholder="e.g. JazzCash TID #981294812"
                value={collectForm.note}
                onChange={(e) => setCollectForm({ ...collectForm, note: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            {collectError && <p className="text-xs text-rose-500">{collectError}</p>}

            <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsCollectModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={isCollecting}>
                Confirm Collection
              </Button>
            </div>
          </form>
        )}

        {collectStep === 3 && latestReceipt && (
          <div className="space-y-4 text-center">
            <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="font-heading text-base font-bold text-slate-900 dark:text-white">
              Fee Received Successfully!
            </h3>
            <p className="text-xs text-slate-400">
              Official Receipt #: <strong className="text-slate-800 dark:text-slate-200 font-mono">{latestReceipt.receiptNumber}</strong>
            </p>

            <div className="flex justify-center space-x-2 pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePrintReceipt(latestReceipt)}
                leftIcon={Printer}
              >
                Print Receipt
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsCollectModalOpen(false)}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* 7. SEND REMINDERS MODAL */}
      <Modal
        isOpen={isRemindersModalOpen}
        onClose={() => setIsRemindersModalOpen(false)}
        title="Send WhatsApp Fee Reminders"
      >
        <div className="space-y-4 text-left">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Preview WhatsApp reminder messages with formatted Pakistani phone links (923XXXXXXXXX).
          </p>

          {isLoadingReminders ? (
            <div className="py-8 text-center text-xs text-slate-400 animate-pulse">
              Generating reminder preview links...
            </div>
          ) : previewReminders.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              No pending fee reminders found for this period.
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl p-2">
              {previewReminders.map((rem) => {
                const isSelected = selectedReminderFeeIds.includes(rem.feeId || rem.id);
                return (
                  <div key={rem.feeId || rem.id} className="py-2 flex items-start space-x-3 text-xs">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleReminder(rem.feeId || rem.id)}
                      className="mt-1 rounded"
                    />
                    <div className="flex-1">
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {rem.studentName} ({rem.className})
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        Due: Rs. {Number(rem.balance || 0).toLocaleString()} • {rem.parentPhone}
                      </p>
                    </div>
                    {rem.waLink && (
                      <a
                        href={rem.waLink}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary-600 hover:text-primary-700 font-semibold shrink-0"
                      >
                        Open WA
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setIsRemindersModalOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSendBatchReminders}
              isLoading={isSendingReminders}
              disabled={selectedReminderFeeIds.length === 0}
              leftIcon={Send}
            >
              Log & Dispatch ({selectedReminderFeeIds.length})
            </Button>
          </div>
        </div>
      </Modal>

      {/* 8. EDIT FEE STRUCTURE MODAL */}
      <Modal
        isOpen={Boolean(editingStructure)}
        onClose={() => setEditingStructure(null)}
        title="Update Class Monthly Fee"
      >
        <form onSubmit={handleSaveFeeStructure} className="space-y-4 text-left">
          <p className="text-xs text-slate-500">
            Editing base tuition for <strong className="text-slate-800 dark:text-slate-200">{editingStructure?.className || editingStructure?.name}</strong>.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Monthly Tuition Fee (PKR)
            </label>
            <input
              type="number"
              value={structureFeeInput}
              onChange={(e) => setStructureFeeInput(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <label className="flex items-center space-x-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={applyToActive}
              onChange={(e) => setApplyToActive(e.target.checked)}
              className="rounded"
            />
            <span>Also update fee for currently enrolled active students in this class</span>
          </label>

          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setEditingStructure(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSavingStructure}>
              Save Fee Structure
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
