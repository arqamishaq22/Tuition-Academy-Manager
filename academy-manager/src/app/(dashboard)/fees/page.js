"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import {
  Wallet,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Search,
  MessageCircle,
  Printer,
  Edit3,
  Send,
  Sparkles,
  Download,
  RefreshCw,
  Receipt,
  History,
  Undo2,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { Input } from "@/components/ui/Input";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { cn, formatPKR } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { useApi } from "@/hooks/useApi";
import { feeService } from "@/services/feeService";
import { classService } from "@/services/classService";
import { reminderService } from "@/services/reminderService";
import { ApiError } from "@/lib/api";

const PAYMENT_METHODS = [
  { id: "cash", label: "Cash" },
  { id: "jazzcash", label: "JazzCash" },
  { id: "easypaisa", label: "Easypaisa" },
  { id: "bank_transfer", label: "Bank Transfer" },
];

const PAYMENT_METHOD_LABELS = {
  cash: "Cash",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
  bank_transfer: "Bank Transfer",
};

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getTodayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function FeesPage() {
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();

  const canAccessFees = user?.role === "owner" || user?.role === "staff";
  const isOwner = user?.role === "owner";

  // Tabs: "vouchers" | "payments" | "defaulters" | "structure"
  const [activeTab, setActiveTab] = useState("vouchers");

  // Selected Month & Year
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const yearOptions = useMemo(() => [currentYear - 1, currentYear, currentYear + 1], [currentYear]);
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());

  // Vouchers Filter & Sort State
  const [selectedClass, setSelectedClass] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // all | pending | partial | paid | overdue
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("DESC");
  const [currentPage, setCurrentPage] = useState(1);

  // Payments / Receipts Tab Filters
  const [paymentSearch, setPaymentSearch] = useState("");
  const [debouncedPaymentSearch, setDebouncedPaymentSearch] = useState("");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("");
  const [paymentStartDate, setPaymentStartDate] = useState("");
  const [paymentEndDate, setPaymentEndDate] = useState("");
  const [paymentsPage, setPaymentsPage] = useState(1);

  // Defaulters Tab Filter
  const [defaultersMinMonths, setDefaultersMinMonths] = useState(1);

  // Debounce Voucher Search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Debounce Payment Search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPaymentSearch(paymentSearch.trim());
      setPaymentsPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [paymentSearch]);

  // Generation state & lock
  const generateLockRef = useRef(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Collect Payment Modal (supports single fee invoice OR multi-month student collection)
  const collectLockRef = useRef(false);
  const [collectModal, setCollectModal] = useState(null); // { mode: "single"|"multi", fee?, defaulter? }
  const [collectStep, setCollectStep] = useState("form"); // "form" | "success"
  const [collectForm, setCollectForm] = useState({
    amount: "",
    method: "cash",
    paidOn: getTodayDateStr(),
    note: "",
  });
  const [collectError, setCollectError] = useState("");
  const [collectFieldErrors, setCollectFieldErrors] = useState({});
  const [isCollecting, setIsCollecting] = useState(false);
  const [paymentSuccessData, setPaymentSuccessData] = useState(null); // { isMultiMonth, receipt?, payments? }

  // Receipt Viewer Modal (from real GET /fees/payments/:id/receipt)
  const [receiptModal, setReceiptModal] = useState(null); // { loading, data, error }

  // Student Ledger Modal (from real GET /fees/student/:studentId)
  const [ledgerModal, setLedgerModal] = useState(null); // { studentId, studentName, loading, data, error }

  // Owner-only Reverse Payment Modal
  const reverseLockRef = useRef(false);
  const [reversingPayment, setReversingPayment] = useState(null);
  const [reverseReason, setReverseReason] = useState("");
  const [reverseError, setReverseError] = useState("");
  const [isReversing, setIsReversing] = useState(false);

  // Owner-only Adjust Fee Modal
  const adjustLockRef = useRef(false);
  const [adjustingFee, setAdjustingFee] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ amount: "", lateFee: "", dueDate: "", note: "" });
  const [adjustError, setAdjustError] = useState("");
  const [isAdjusting, setIsAdjusting] = useState(false);

  // Reminders Modal
  const [isRemindersModalOpen, setIsRemindersModalOpen] = useState(false);
  const [previewReminders, setPreviewReminders] = useState([]);
  const [selectedReminderFeeIds, setSelectedReminderFeeIds] = useState([]);
  const [isLoadingReminders, setIsLoadingReminders] = useState(false);
  const [isSendingReminders, setIsSendingReminders] = useState(false);

  // Edit Fee Structure Modal
  const [editingStructure, setEditingStructure] = useState(null);
  const [structureFeeInput, setStructureFeeInput] = useState("");
  const [applyToActive, setApplyToActive] = useState(false);
  const [structureError, setStructureError] = useState("");
  const [isSavingStructure, setIsSavingStructure] = useState(false);

  // 1. Fetch Classes (only for authorized roles)
  const { data: classesData } = useApi(
    canAccessFees ? "classes" : null,
    () => classService.getClasses()
  );
  const classesList = useMemo(
    () => (Array.isArray(classesData) ? classesData : []),
    [classesData]
  );

  // 2. Fetch Monthly Summary Metrics
  const summaryKey = canAccessFees ? `fee-summary-${selectedMonth}-${selectedYear}` : null;
  const {
    data: summaryData,
    loading: summaryLoading,
    error: summaryError,
    refetch: refetchSummary,
  } = useApi(summaryKey, () => feeService.getSummary(selectedMonth, selectedYear));

  // 3. Fetch Fee Invoices List
  const feesQueryKey = canAccessFees
    ? `fees-${selectedMonth}-${selectedYear}-${selectedClass}-${statusFilter}-${debouncedSearch}-${sortBy}-${sortOrder}-${currentPage}`
    : null;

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
      status: statusFilter !== "all" ? statusFilter : undefined,
      q: debouncedSearch || undefined,
      sortBy,
      order: sortOrder,
      page: currentPage,
      limit: 10,
    })
  );

  const feeRecords = useMemo(() => (Array.isArray(feesData) ? feesData : []), [feesData]);
  const totalPages = feesMeta?.totalPages || 1;
  const totalCount = feesMeta?.total ?? feeRecords.length;

  // 4. Fetch Payments List (only when Payments tab is active)
  const paymentsQueryKey =
    canAccessFees && activeTab === "payments"
      ? `fee-payments-${debouncedPaymentSearch}-${paymentMethodFilter}-${paymentStartDate}-${paymentEndDate}-${paymentsPage}`
      : null;

  const {
    data: paymentsData,
    meta: paymentsMeta,
    loading: paymentsLoading,
    error: paymentsError,
    refetch: refetchPayments,
  } = useApi(paymentsQueryKey, () =>
    feeService.getPayments({
      q: debouncedPaymentSearch || undefined,
      method: paymentMethodFilter || undefined,
      startDate: paymentStartDate || undefined,
      endDate: paymentEndDate || undefined,
      page: paymentsPage,
      limit: 10,
    })
  );

  const paymentsList = useMemo(
    () => (Array.isArray(paymentsData) ? paymentsData : []),
    [paymentsData]
  );
  const paymentsTotalPages = paymentsMeta?.totalPages || 1;
  const paymentsRangeTotals = paymentsMeta?.rangeTotals || { totalAmount: 0, count: 0 };

  // 5. Fetch Defaulters (only when Defaulters tab is active)
  const defaultersQueryKey =
    canAccessFees && activeTab === "defaulters" ? `fee-defaulters-${defaultersMinMonths}` : null;

  const {
    data: defaultersData,
    loading: defaultersLoading,
    error: defaultersError,
    refetch: refetchDefaulters,
  } = useApi(defaultersQueryKey, () => feeService.getDefaulters(defaultersMinMonths));

  const defaultersList = useMemo(
    () => (Array.isArray(defaultersData?.defaulters) ? defaultersData.defaulters : []),
    [defaultersData]
  );

  // 6. Fetch Fee Structure (only when Structure tab is active)
  const structureQueryKey = canAccessFees && activeTab === "structure" ? "fee-structure" : null;
  const {
    data: structureData,
    loading: structureLoading,
    error: structureErrorFetch,
    refetch: refetchStructure,
  } = useApi(structureQueryKey, () => feeService.getStructure());
  const structureList = useMemo(
    () => (Array.isArray(structureData?.classes) ? structureData.classes : []),
    [structureData]
  );

  // Refresh all active financial views after a mutation
  const refreshAllViews = async () => {
    await Promise.all([
      refetchFees(),
      refetchSummary(),
      paymentsQueryKey ? refetchPayments() : Promise.resolve(),
      defaultersQueryKey ? refetchDefaulters() : Promise.resolve(),
      structureQueryKey ? refetchStructure() : Promise.resolve(),
    ]);
  };

  // Generate Monthly Invoices
  const handleGenerateInvoices = async () => {
    if (generateLockRef.current || isGenerating) return;
    generateLockRef.current = true;
    setIsGenerating(true);
    try {
      const res = await feeService.generateFees({
        month: selectedMonth,
        year: selectedYear,
        classId: selectedClass !== "all" ? Number(selectedClass) : undefined,
      });

      const created = res?.data?.created ?? 0;
      const skipped = res?.data?.skipped ?? 0;
      toast.success(`Generated ${created} monthly invoices (${skipped} already existed).`);
      await refreshAllViews();
    } catch (err) {
      toast.error(err?.message || "Failed to generate monthly fees.");
    } finally {
      generateLockRef.current = false;
      setIsGenerating(false);
    }
  };

  // Open Collect Payment Modal for a single fee invoice
  const handleOpenCollectForFee = (fee) => {
    setCollectModal({ mode: "single", fee });
    setCollectStep("form");
    setCollectForm({
      amount: String(fee.balance ?? ""),
      method: "cash",
      paidOn: getTodayDateStr(),
      note: "",
    });
    setCollectError("");
    setCollectFieldErrors({});
    setPaymentSuccessData(null);
  };

  // Open Collect Payment Modal for a defaulter (multi-month allocation)
  const handleOpenCollectMultiMonth = (defaulter) => {
    setCollectModal({ mode: "multi", defaulter });
    setCollectStep("form");
    setCollectForm({
      amount: String(defaulter.totalOutstandingBalance ?? ""),
      method: "cash",
      paidOn: getTodayDateStr(),
      note: "",
    });
    setCollectError("");
    setCollectFieldErrors({});
    setPaymentSuccessData(null);
  };

  // Fetch Official Receipt from Backend
  const handleViewReceipt = async (paymentId) => {
    if (!paymentId) return;
    setReceiptModal({ loading: true, data: null, error: "" });
    try {
      const res = await feeService.getReceipt(paymentId);
      setReceiptModal({ loading: false, data: res?.data || res, error: "" });
    } catch (err) {
      setReceiptModal({
        loading: false,
        data: null,
        error: err?.message || "Failed to load receipt details.",
      });
    }
  };

  // Print Official Receipt (using exact server receipt payload)
  const handlePrintReceipt = (receiptPayload) => {
    if (!receiptPayload) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      window.print();
      return;
    }

    const academyName = receiptPayload.academy?.name || "Academy Manager";
    const academyMeta = [receiptPayload.academy?.phone, receiptPayload.academy?.address]
      .filter(Boolean)
      .join(" • ");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Fee Receipt - ${escapeHtml(receiptPayload.payment?.receiptNo)}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #1e293b; background: #fff; }
            .receipt { border: 2px solid #4f46e5; border-radius: 14px; padding: 24px; max-width: 460px; margin: 20px auto; }
            .header { text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 14px; margin-bottom: 16px; }
            .brand { font-size: 19px; font-weight: 800; color: #3730a3; }
            .meta { font-size: 11px; color: #64748b; margin-top: 4px; }
            .rec-no { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 8px; }
            .row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 13px; gap: 12px; }
            .total-row { font-size: 15px; font-weight: 800; color: #059669; border-top: 1px solid #cbd5e1; padding-top: 10px; margin-top: 10px; }
            .footer { text-align: center; font-size: 11px; color: #64748b; margin-top: 18px; border-top: 1px dashed #cbd5e1; padding-top: 12px; }
          </style>
        </head>
        <body>
          <div class="receipt">
            <div class="header">
              <div class="brand">${escapeHtml(academyName)}</div>
              ${academyMeta ? `<div class="meta">${escapeHtml(academyMeta)}</div>` : ""}
              <div class="rec-no">Official Receipt #: ${escapeHtml(receiptPayload.payment?.receiptNo)}</div>
            </div>
            <div class="row"><span>Paid On:</span><strong>${escapeHtml(receiptPayload.payment?.paidOn)}</strong></div>
            <div class="row"><span>Student:</span><strong>${escapeHtml(receiptPayload.student?.name)}</strong></div>
            <div class="row"><span>Roll Number:</span><strong>${escapeHtml(receiptPayload.student?.rollNo)}</strong></div>
            <div class="row"><span>Class:</span><strong>${escapeHtml(receiptPayload.student?.className)}</strong></div>
            <div class="row"><span>Fee Period:</span><strong>${escapeHtml(receiptPayload.fee?.monthName)} ${escapeHtml(receiptPayload.fee?.year)}</strong></div>
            <div class="row"><span>Method:</span><strong>${escapeHtml(PAYMENT_METHOD_LABELS[receiptPayload.payment?.method] || receiptPayload.payment?.method)}</strong></div>
            <div class="row"><span>Total Invoice:</span><strong>${escapeHtml(formatPKR(receiptPayload.fee?.totalPayable))}</strong></div>
            <div class="row total-row"><span>Amount Paid:</span><span>${escapeHtml(formatPKR(receiptPayload.payment?.amount))}</span></div>
            <div class="row"><span>Invoice Balance:</span><strong>${escapeHtml(formatPKR(receiptPayload.balanceAfterPayment))}</strong></div>
            <div class="row"><span>Student Total Balance:</span><strong>${escapeHtml(formatPKR(receiptPayload.studentTotalBalance))}</strong></div>
            <div class="row"><span>Received By:</span><strong>${escapeHtml(receiptPayload.payment?.receivedBy)}</strong></div>
            ${receiptPayload.payment?.note ? `<div class="row"><span>Note:</span><strong>${escapeHtml(receiptPayload.payment.note)}</strong></div>` : ""}
            <div class="footer"><p>Official Academy Fee Receipt</p></div>
          </div>
          <script>window.onload = function() { window.print(); }<\/script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Submit Payment with strict double-submit prevention & backend overpayment error handling
  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (collectLockRef.current || isCollecting || !collectModal) return;

    const enteredAmount = Number(collectForm.amount);
    if (!Number.isInteger(enteredAmount) || enteredAmount <= 0) {
      setCollectError("Amount must be a positive whole PKR integer.");
      return;
    }

    collectLockRef.current = true;
    setIsCollecting(true);
    setCollectError("");
    setCollectFieldErrors({});

    try {
      const payload =
        collectModal.mode === "single"
          ? {
              feeId: Number(collectModal.fee.id),
              studentId: Number(collectModal.fee.studentId),
              amount: enteredAmount,
              method: collectForm.method,
              paidOn: collectForm.paidOn || undefined,
              note: collectForm.note.trim() || null,
            }
          : {
              studentId: Number(collectModal.defaulter.studentId),
              amount: enteredAmount,
              method: collectForm.method,
              paidOn: collectForm.paidOn || undefined,
              note: collectForm.note.trim() || null,
            };

      const res = await feeService.collectPayment(payload);
      const data = res?.data || res;

      if (!data?.isMultiMonth && data?.payment?.id) {
        // Fetch authoritative receipt payload from backend
        let receiptDetails = null;
        try {
          const recRes = await feeService.getReceipt(data.payment.id);
          receiptDetails = recRes?.data || recRes;
        } catch {
          receiptDetails = null;
        }
        setPaymentSuccessData({
          isMultiMonth: false,
          payment: data.payment,
          updatedFee: data.updatedFee,
          receipt: receiptDetails,
        });
        toast.success(`Payment recorded (${data.payment.receiptNo}).`);
      } else {
        setPaymentSuccessData({
          isMultiMonth: true,
          totalAllocated: data.totalAllocated,
          payments: Array.isArray(data.payments) ? data.payments : [],
          updatedFees: Array.isArray(data.updatedFees) ? data.updatedFees : [],
        });
        toast.success(`Allocated ${formatPKR(data.totalAllocated)} across invoices.`);
      }

      setCollectStep("success");
      await refreshAllViews();
    } catch (err) {
      // Surface overpayment & backend validation errors clearly without losing form state
      if (err instanceof ApiError && Array.isArray(err.fieldErrors) && err.fieldErrors.length > 0) {
        const fMap = {};
        err.fieldErrors.forEach((fe) => {
          if (fe.field) fMap[fe.field] = fe.message;
        });
        setCollectFieldErrors(fMap);
      }
      const message = err?.message || "Payment collection failed.";
      setCollectError(message);
      toast.error(message);
    } finally {
      collectLockRef.current = false;
      setIsCollecting(false);
    }
  };

  // Open Student Full Ledger & Payment History Modal
  const handleOpenStudentLedger = async (studentId, studentName) => {
    if (!studentId) return;
    setLedgerModal({ studentId, studentName, loading: true, data: null, error: "" });
    try {
      const res = await feeService.getStudentFees(studentId);
      setLedgerModal({
        studentId,
        studentName,
        loading: false,
        data: res?.data || res,
        error: "",
      });
    } catch (err) {
      setLedgerModal({
        studentId,
        studentName,
        loading: false,
        data: null,
        error: err?.message || "Failed to load student fee ledger.",
      });
    }
  };

  // Owner-only: Reverse Payment
  const handleConfirmReversePayment = async (e) => {
    e.preventDefault();
    if (reverseLockRef.current || isReversing || !reversingPayment) return;
    if (reverseReason.trim().length < 3) {
      setReverseError("Reversal reason must be at least 3 characters.");
      return;
    }

    reverseLockRef.current = true;
    setIsReversing(true);
    setReverseError("");
    try {
      await feeService.reversePayment(reversingPayment.id, reverseReason.trim());
      toast.success(`Payment ${reversingPayment.receiptNo} reversed.`);
      setReversingPayment(null);
      setReverseReason("");
      await refreshAllViews();
    } catch (err) {
      const msg = err?.message || "Failed to reverse payment.";
      setReverseError(msg);
      toast.error(msg);
    } finally {
      reverseLockRef.current = false;
      setIsReversing(false);
    }
  };

  // Owner-only: Open & Save Fee Adjustment
  const handleOpenAdjustFee = (fee) => {
    setAdjustingFee(fee);
    setAdjustForm({
      amount: String(fee.amount ?? ""),
      lateFee: String(fee.lateFee ?? 0),
      dueDate: fee.dueDate ? String(fee.dueDate).slice(0, 10) : "",
      note: "",
    });
    setAdjustError("");
  };

  const handleConfirmAdjustFee = async (e) => {
    e.preventDefault();
    if (adjustLockRef.current || isAdjusting || !adjustingFee) return;

    const payload = {};
    if (adjustForm.amount !== "") payload.amount = Number(adjustForm.amount);
    if (adjustForm.lateFee !== "") payload.lateFee = Number(adjustForm.lateFee);
    if (adjustForm.dueDate) payload.dueDate = adjustForm.dueDate;
    if (adjustForm.note.trim()) payload.note = adjustForm.note.trim();

    adjustLockRef.current = true;
    setIsAdjusting(true);
    setAdjustError("");
    try {
      await feeService.adjustFee(adjustingFee.id, payload);
      toast.success(`Adjusted fee invoice for ${adjustingFee.studentName}.`);
      setAdjustingFee(null);
      await refreshAllViews();
    } catch (err) {
      const msg = err?.message || "Failed to adjust fee invoice.";
      setAdjustError(msg);
      toast.error(msg);
    } finally {
      adjustLockRef.current = false;
      setIsAdjusting(false);
    }
  };

  // WhatsApp Fee Reminders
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
      const items = res?.data || [];
      setPreviewReminders(items);
      setSelectedReminderFeeIds(items.map((i) => i.feeId || i.id));
    } catch (err) {
      toast.error(err?.message || "Failed to preview fee reminders.");
    } finally {
      setIsLoadingReminders(false);
    }
  };

  const handleToggleReminder = (feeId) => {
    setSelectedReminderFeeIds((prev) =>
      prev.includes(feeId) ? prev.filter((id) => id !== feeId) : [...prev, feeId]
    );
  };

  const handleSendBatchReminders = async () => {
    if (selectedReminderFeeIds.length === 0 || isSendingReminders) return;
    setIsSendingReminders(true);
    try {
      const res = await reminderService.sendFees({
        feeIds: selectedReminderFeeIds,
        force: false,
      });

      const links = res?.data?.links || [];
      if (links.length > 0 && links[0].link) {
        window.open(links[0].link, "_blank");
      }

      toast.success(
        `Dispatched ${res?.data?.sentCount || 0} reminders (${res?.data?.skippedCount || 0} skipped).`
      );
      setIsRemindersModalOpen(false);
    } catch (err) {
      toast.error(err?.message || "Failed to dispatch reminders.");
    } finally {
      setIsSendingReminders(false);
    }
  };

  // Save updated fee structure
  const handleSaveFeeStructure = async (e) => {
    e.preventDefault();
    if (!editingStructure || isSavingStructure) return;

    const feeNum = Number(structureFeeInput);
    if (!Number.isInteger(feeNum) || feeNum < 0) {
      setStructureError("Monthly fee must be a non-negative whole PKR amount.");
      return;
    }

    setIsSavingStructure(true);
    setStructureError("");
    try {
      await feeService.updateStructure({
        updates: [
          {
            classId: Number(editingStructure.classId || editingStructure.id),
            monthlyFee: feeNum,
          },
        ],
        applyToActiveStudents: applyToActive,
      });

      toast.success(`Updated fee structure for ${editingStructure.className}.`);
      setEditingStructure(null);
      await refetchStructure();
    } catch (err) {
      const msg = err?.message || "Failed to update fee structure.";
      setStructureError(msg);
      toast.error(msg);
    } finally {
      setIsSavingStructure(false);
    }
  };

  // CSV Export
  const handleExportCsv = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await feeService.exportCsv({
        month: selectedMonth,
        year: selectedYear,
      });
      toast.success("Fee ledger downloaded as CSV.");
    } catch (err) {
      toast.error(err?.message || "Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (!canAccessFees || feesError?.status === 403 || summaryError?.status === 403) {
    return (
      <AccessDeniedCard
        title="Access Denied (403 Forbidden)"
        message={
          feesError?.message ||
          summaryError?.message ||
          "Fee invoices, payments, receipts, and defaulters are restricted to academy owners and authorized staff."
        }
      />
    );
  }

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Header & Quick Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Fee Management
            </h1>
            <Badge variant="info" className="text-xs">
              {totalCount} Invoices
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Generate monthly vouchers, record payments, print official receipts, and track defaulters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isExporting}
            onClick={handleExportCsv}
            leftIcon={Download}
            className="text-xs"
          >
            Export CSV
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGenerateInvoices}
            isLoading={isGenerating}
            disabled={isGenerating}
            leftIcon={Sparkles}
            className="text-xs"
          >
            Generate Monthly Fees
          </Button>

          <Button
            type="button"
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

      {/* 2. Top Summary Metric Cards (exact backend amounts) */}
      {summaryError ? (
        <Card className="p-4 flex items-center justify-between text-xs text-rose-600">
          <span>Failed to load monthly fee summary: {summaryError.message}</span>
          <Button size="sm" variant="outline" onClick={() => refetchSummary()} leftIcon={RefreshCw}>
            Retry
          </Button>
        </Card>
      ) : summaryLoading && !summaryData ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 animate-pulse">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="p-4">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Expected Revenue
            </span>
            <div className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-mono">
              {formatPKR(summaryData?.expected ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {summaryData?.monthName || "Month"} {summaryData?.year || selectedYear} ({summaryData?.countByStatus?.total ?? 0} vouchers)
            </p>
          </Card>

          <Card className="p-4">
            <span className="text-xs font-medium uppercase tracking-wider text-emerald-500">
              Collected (PKR)
            </span>
            <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">
              {formatPKR(summaryData?.collected ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
              {summaryData?.collectionPercent ?? 0}% collection rate
            </p>
          </Card>

          <Card className="p-4">
            <span className="text-xs font-medium uppercase tracking-wider text-amber-500">
              Pending Dues
            </span>
            <div className="mt-1 text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400 font-mono">
              {formatPKR(summaryData?.pending ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {(summaryData?.countByStatus?.pending ?? 0)} pending · {(summaryData?.countByStatus?.partial ?? 0)} partial
            </p>
          </Card>

          <Card className="p-4">
            <span className="text-xs font-medium uppercase tracking-wider text-rose-500">
              Overdue Fees
            </span>
            <div className="mt-1 text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400 font-mono">
              {formatPKR(summaryData?.overdue ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400 font-medium">
              {summaryData?.countByStatus?.overdue ?? 0} overdue invoices
            </p>
          </Card>
        </div>
      )}

      {/* 3. Navigation Tabs */}
      <div className="flex flex-wrap items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800 w-fit">
        {[
          { id: "vouchers", label: "Fee Vouchers" },
          { id: "payments", label: "Payments & Receipts" },
          { id: "defaulters", label: "Defaulters" },
          { id: "structure", label: "Fee Structure" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "rounded-lg px-3.5 py-2 text-xs font-semibold transition-all",
              activeTab === tab.id
                ? "bg-white text-slate-900 shadow-xs dark:bg-[#131A2E] dark:text-white"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 4A. TAB 1: FEE VOUCHERS */}
      {activeTab === "vouchers" && (
        <>
          <Card className="p-4">
            <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search student name, roll no, or father name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs text-slate-900 focus:border-primary-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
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

                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>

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

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Statuses</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="partial">Partial</option>
                  <option value="overdue">Overdue</option>
                </select>

                <select
                  value={`${sortBy}:${sortOrder}`}
                  onChange={(e) => {
                    const [field, ord] = e.target.value.split(":");
                    setSortBy(field);
                    setSortOrder(ord);
                    setCurrentPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="created_at:DESC">Newest First</option>
                  <option value="student_name:ASC">Name (A-Z)</option>
                  <option value="balance:DESC">Highest Balance</option>
                  <option value="due_date:ASC">Due Date</option>
                  <option value="status:ASC">Status</option>
                </select>
              </div>
            </div>
          </Card>

          {feesLoading ? (
            <Card className="p-6">
              <div className="space-y-3 animate-pulse">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            </Card>
          ) : feesError ? (
            <Card className="p-10 text-center space-y-3">
              <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                Failed to load fee vouchers
              </h3>
              <p className="text-xs text-slate-400">{feesError.message}</p>
              <Button variant="primary" size="sm" onClick={() => refetchFees()} leftIcon={RefreshCw}>
                Retry
              </Button>
            </Card>
          ) : feeRecords.length === 0 ? (
            <Card className="py-16 text-center">
              <Wallet className="h-12 w-12 text-slate-300 mx-auto mb-3" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No fee vouchers found
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                No invoices found for the selected month and filters. Generate monthly invoices to
                create vouchers for active students.
              </p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleGenerateInvoices}
                isLoading={isGenerating}
                leftIcon={Sparkles}
                className="mt-4"
              >
                Generate Monthly Fees
              </Button>
            </Card>
          ) : (
            <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Student</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Class</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Net Fee</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Late Fee</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Paid</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Balance</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Due Date</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Status</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {feeRecords.map((fee) => {
                      const isFullyPaid = fee.status === "paid" || fee.balance === 0;

                      return (
                        <tr key={fee.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleOpenStudentLedger(fee.studentId, fee.studentName)}
                              className="font-semibold text-slate-900 dark:text-white hover:text-primary-600 hover:underline text-left"
                            >
                              {fee.studentName}
                            </button>
                            <div className="font-mono text-[11px] text-slate-400">
                              #{fee.rollNo}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {fee.className}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {formatPKR(fee.amount)}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500">
                            {formatPKR(fee.lateFee)}
                          </td>
                          <td className="py-3 px-4 font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                            {formatPKR(fee.paidAmount)}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">
                            {formatPKR(fee.balance)}
                          </td>
                          <td className="py-3 px-4 text-slate-500 font-mono">
                            {fee.dueDate ? String(fee.dueDate).slice(0, 10) : "—"}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant={
                                fee.status === "paid"
                                  ? "success"
                                  : fee.status === "overdue"
                                    ? "danger"
                                    : fee.status === "partial"
                                      ? "info"
                                      : "warning"
                              }
                              className="capitalize text-[10px]"
                            >
                              {fee.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isFullyPaid && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="primary"
                                  onClick={() => handleOpenCollectForFee(fee)}
                                  className="h-7 text-xs px-2.5"
                                >
                                  Collect
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenStudentLedger(fee.studentId, fee.studentName)}
                                leftIcon={History}
                                className="h-7 text-xs px-2"
                                title="View payment history & receipts"
                              >
                                Ledger
                              </Button>
                              {isOwner && !isFullyPaid && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenAdjustFee(fee)}
                                  leftIcon={SlidersHorizontal}
                                  className="h-7 text-xs px-2"
                                  title="Adjust fee amount, late fee, or due date"
                                >
                                  Adjust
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

              {totalPages > 1 && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span>
                    Page {currentPage} of {totalPages} ({totalCount} total)
                  </span>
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
      )}

      {/* 4B. TAB 2: PAYMENTS & RECEIPTS */}
      {activeTab === "payments" && (
        <div className="space-y-5">
          <Card className="p-4">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search receipt #, student name, or roll no..."
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs text-slate-900 focus:border-primary-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={paymentMethodFilter}
                  onChange={(e) => {
                    setPaymentMethodFilter(e.target.value);
                    setPaymentsPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">All Methods</option>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  value={paymentStartDate}
                  onChange={(e) => {
                    setPaymentStartDate(e.target.value);
                    setPaymentsPage(1);
                  }}
                  title="Start Date"
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  type="date"
                  value={paymentEndDate}
                  onChange={(e) => {
                    setPaymentEndDate(e.target.value);
                    setPaymentsPage(1);
                  }}
                  title="End Date"
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between text-xs text-slate-500">
              <span>
                Matching Transactions:{" "}
                <strong className="text-slate-900 dark:text-slate-100 font-mono">
                  {paymentsRangeTotals.count}
                </strong>
              </span>
              <span>
                Range Total Received:{" "}
                <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
                  {formatPKR(paymentsRangeTotals.totalAmount)}
                </strong>
              </span>
            </div>
          </Card>

          {paymentsLoading ? (
            <Card className="p-6">
              <Skeleton className="h-48 w-full rounded-xl" />
            </Card>
          ) : paymentsError ? (
            <Card className="p-8 text-center space-y-3">
              <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                Failed to load payments
              </h3>
              <p className="text-xs text-slate-400">{paymentsError.message}</p>
              <Button variant="primary" size="sm" onClick={() => refetchPayments()} leftIcon={RefreshCw}>
                Retry
              </Button>
            </Card>
          ) : paymentsList.length === 0 ? (
            <Card className="py-16 text-center">
              <Receipt className="h-12 w-12 text-slate-300 mx-auto mb-3" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No payment transactions found
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Collected payments and official receipts will appear here.
              </p>
            </Card>
          ) : (
            <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Receipt #</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Student</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Period</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Method</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Paid On</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Amount</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">Received By</th>
                      <th className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {paymentsList.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono font-bold text-primary-600 dark:text-primary-400">
                          {p.receiptNo}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {p.student?.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.student?.className} · #{p.student?.rollNo}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          {p.monthName} {p.year}
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="text-[10px]">
                            {PAYMENT_METHOD_LABELS[p.method] || p.method}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500">
                          {p.paidOn ? String(p.paidOn).slice(0, 10) : "—"}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatPKR(p.amount)}
                        </td>
                        <td className="py-3 px-4 text-slate-500">{p.receivedBy}</td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              leftIcon={Receipt}
                              onClick={() => handleViewReceipt(p.id)}
                              className="h-7 text-xs px-2"
                            >
                              Receipt
                            </Button>
                            {isOwner && (
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                leftIcon={Undo2}
                                onClick={() => {
                                  setReverseError("");
                                  setReverseReason("");
                                  setReversingPayment(p);
                                }}
                                className="h-7 text-xs px-2"
                              >
                                Reverse
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {paymentsTotalPages > 1 && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span>
                    Page {paymentsPage} of {paymentsTotalPages}
                  </span>
                  <div className="flex space-x-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={paymentsPage === 1}
                      onClick={() => setPaymentsPage((p) => Math.max(p - 1, 1))}
                      className="h-7 px-2"
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={paymentsPage >= paymentsTotalPages}
                      onClick={() => setPaymentsPage((p) => Math.min(p + 1, paymentsTotalPages))}
                      className="h-7 px-2"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* 4C. TAB 3: DEFAULTERS */}
      {activeTab === "defaulters" && (
        <div className="space-y-5">
          <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-slate-400 block">Total Defaulters</span>
                <strong className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {defaultersData?.totalDefaulters ?? 0}
                </strong>
              </div>
              <div>
                <span className="text-rose-500 block">Total Overdue Balance</span>
                <strong className="text-lg font-extrabold font-mono text-rose-600 dark:text-rose-400">
                  {formatPKR(defaultersData?.totalOverdueAmount ?? 0)}
                </strong>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Minimum Overdue Months:
              </span>
              <select
                value={defaultersMinMonths}
                onChange={(e) => setDefaultersMinMonths(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value={1}>1+ Month</option>
                <option value={2}>2+ Months</option>
                <option value={3}>3+ Months</option>
                <option value={6}>6+ Months</option>
              </select>
            </div>
          </Card>

          {defaultersLoading ? (
            <Card className="p-6">
              <Skeleton className="h-48 w-full rounded-xl" />
            </Card>
          ) : defaultersError ? (
            <Card className="p-8 text-center space-y-3">
              <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                Failed to load defaulters
              </h3>
              <p className="text-xs text-slate-400">{defaultersError.message}</p>
              <Button variant="primary" size="sm" onClick={() => refetchDefaulters()} leftIcon={RefreshCw}>
                Retry
              </Button>
            </Card>
          ) : defaultersList.length === 0 ? (
            <Card className="py-16 text-center">
              <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto mb-3" />
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                No defaulters found
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                No active students have {defaultersMinMonths}+ overdue month(s).
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {defaultersList.map((d) => (
                <Card key={d.studentId} className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                        {d.studentName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {d.className} · Roll #{d.rollNo} · {d.parentPhone}
                      </p>
                    </div>
                    <Badge variant="danger" className="text-[11px] shrink-0">
                      {d.overdueMonthsCount} Month{d.overdueMonthsCount === 1 ? "" : "s"} Overdue
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-xs rounded-xl bg-rose-50/70 px-3 py-2.5 dark:bg-rose-950/30">
                    <span className="text-rose-700 dark:text-rose-300 font-semibold">
                      Total Outstanding Due
                    </span>
                    <span className="font-mono text-base font-extrabold text-rose-700 dark:text-rose-300">
                      {formatPKR(d.totalOutstandingBalance)}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {d.overdueMonths.map((om) => (
                      <div
                        key={om.feeId}
                        className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-none"
                      >
                        <span className="text-slate-600 dark:text-slate-300">
                          {om.monthName} {om.year}{" "}
                          <span className="text-rose-500 font-medium">({om.daysOverdue}d overdue)</span>
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {formatPKR(om.balance)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] text-slate-400">
                      Last paid: {d.lastPaymentDate ? String(d.lastPaymentDate).slice(0, 10) : "Never"}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenStudentLedger(d.studentId, d.studentName)}
                        className="h-7 text-xs"
                      >
                        Ledger
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        onClick={() => handleOpenCollectMultiMonth(d)}
                        className="h-7 text-xs"
                      >
                        Collect Payment
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4D. TAB 4: FEE STRUCTURE PER CLASS */}
      {activeTab === "structure" && (
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900 dark:text-white">
                Tuition Fee Schedule by Class
              </h3>
              <p className="text-xs text-slate-400">
                Default monthly tuition fee applied when enrolling students and generating monthly vouchers.
              </p>
            </div>
            {structureData && (
              <div className="text-xs text-slate-500">
                Projected Monthly Base:{" "}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {formatPKR(structureData.totalExpectedMonthlyRevenue)}
                </strong>
              </div>
            )}
          </div>

          {structureLoading ? (
            <div className="py-6 space-y-3 animate-pulse">
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          ) : structureErrorFetch ? (
            <div className="py-6 text-center space-y-2 text-xs text-rose-600">
              <p>{structureErrorFetch.message}</p>
              <Button size="sm" variant="outline" onClick={() => refetchStructure()}>
                Retry
              </Button>
            </div>
          ) : structureList.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No classes configured yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-4">
              {structureList.map((cls) => (
                <div key={cls.classId} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                      {cls.className} {cls.section ? `(${cls.section})` : ""}
                    </h4>
                    <p className="text-xs text-slate-400">
                      Active Students: {cls.activeStudentsCount} · Expected Revenue:{" "}
                      <span className="font-mono">{formatPKR(cls.expectedMonthlyRevenue)}</span>
                    </p>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    <span className="font-mono font-bold text-base text-slate-900 dark:text-white">
                      {formatPKR(cls.monthlyFee)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingStructure(cls);
                        setStructureFeeInput(String(cls.monthlyFee ?? 0));
                        setApplyToActive(false);
                        setStructureError("");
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
          )}
        </Card>
      )}

      {/* 5. COLLECT FEE MODAL (Single or Multi-Month, prevents double submit, handles backend overpayment errors) */}
      <Modal
        isOpen={Boolean(collectModal)}
        onClose={() => {
          if (!isCollecting) setCollectModal(null);
        }}
        title={collectStep === "success" ? "Payment Receipt" : "Collect Tuition Fee"}
      >
        {collectStep === "form" && collectModal && (
          <form onSubmit={handleSubmitPayment} className="space-y-4 text-left">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 space-y-1">
              <p className="font-bold text-sm text-slate-900 dark:text-white">
                {collectModal.mode === "single"
                  ? collectModal.fee.studentName
                  : collectModal.defaulter.studentName}
              </p>
              <p className="text-xs text-slate-400">
                {collectModal.mode === "single"
                  ? `${collectModal.fee.className} • Roll #${collectModal.fee.rollNo} • ${collectModal.fee.monthName} ${collectModal.fee.year}`
                  : `${collectModal.defaulter.className} • Roll #${collectModal.defaulter.rollNo} • Multi-Month Allocation`}
              </p>
              <p className="text-xs font-mono font-bold text-primary-600 pt-1">
                {collectModal.mode === "single"
                  ? `Remaining Invoice Balance: ${formatPKR(collectModal.fee.balance)}`
                  : `Total Overdue Balance: ${formatPKR(collectModal.defaulter.totalOutstandingBalance)}`}
              </p>
            </div>

            {collectError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{collectError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Amount Received (PKR) <span className="text-rose-500">*</span>
              </label>
              <Input
                id="collectAmount"
                type="number"
                min="1"
                step="1"
                disabled={isCollecting}
                value={collectForm.amount}
                onChange={(e) => {
                  setCollectError("");
                  setCollectForm({ ...collectForm, amount: e.target.value });
                }}
                error={collectFieldErrors.amount}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Payment Channel <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={isCollecting}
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
                  Payment Date
                </label>
                <Input
                  id="collectPaidOn"
                  type="date"
                  disabled={isCollecting}
                  value={collectForm.paidOn}
                  onChange={(e) => setCollectForm({ ...collectForm, paidOn: e.target.value })}
                  error={collectFieldErrors.paidOn}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Receipt Note / Reference
              </label>
              <Input
                id="collectNote"
                maxLength={255}
                disabled={isCollecting}
                placeholder="e.g. JazzCash TID #981294812"
                value={collectForm.note}
                onChange={(e) => setCollectForm({ ...collectForm, note: e.target.value })}
                error={collectFieldErrors.note}
              />
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isCollecting}
                onClick={() => setCollectModal(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isCollecting || !collectForm.amount || Number(collectForm.amount) <= 0}
                isLoading={isCollecting}
              >
                {isCollecting ? "Recording Payment..." : "Confirm Collection"}
              </Button>
            </div>
          </form>
        )}

        {collectStep === "success" && paymentSuccessData && (
          <div className="space-y-4 text-center">
            <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="font-heading text-base font-bold text-slate-900 dark:text-white">
              Payment Recorded Successfully!
            </h3>

            {!paymentSuccessData.isMultiMonth ? (
              <div className="space-y-2 text-xs text-left rounded-xl bg-slate-50 p-3.5 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="flex justify-between">
                  <span className="text-slate-500">Receipt #:</span>
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {paymentSuccessData.receipt?.payment?.receiptNo || paymentSuccessData.payment?.receiptNo}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount Paid:</span>
                  <strong className="font-mono text-emerald-600">
                    {formatPKR(paymentSuccessData.receipt?.payment?.amount ?? paymentSuccessData.payment?.amount)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Remaining Balance:</span>
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {formatPKR(paymentSuccessData.receipt?.balanceAfterPayment ?? paymentSuccessData.updatedFee?.balance)}
                  </strong>
                </div>
              </div>
            ) : (
              <div className="space-y-2 text-xs text-left rounded-xl bg-slate-50 p-3.5 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Allocated {formatPKR(paymentSuccessData.totalAllocated)} across{" "}
                  {paymentSuccessData.payments.length} invoice(s):
                </p>
                {paymentSuccessData.payments.map((pm) => (
                  <div key={pm.id} className="flex items-center justify-between py-1">
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {pm.receiptNo} ({pm.month}/{pm.year})
                    </span>
                    <div className="flex items-center gap-2">
                      <strong className="font-mono text-emerald-600">{formatPKR(pm.amount)}</strong>
                      <button
                        type="button"
                        onClick={() => handleViewReceipt(pm.id)}
                        className="text-primary-600 font-semibold hover:underline"
                      >
                        Receipt
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-center space-x-2 pt-3">
              {!paymentSuccessData.isMultiMonth && paymentSuccessData.receipt && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handlePrintReceipt(paymentSuccessData.receipt)}
                  leftIcon={Printer}
                >
                  Print Receipt
                </Button>
              )}
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setCollectModal(null)}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* 6. OFFICIAL RECEIPT VIEWER MODAL */}
      <Modal
        isOpen={Boolean(receiptModal)}
        onClose={() => setReceiptModal(null)}
        title="Official Payment Receipt"
      >
        {receiptModal?.loading ? (
          <div className="py-8 space-y-3 animate-pulse">
            <Skeleton className="h-8 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : receiptModal?.error ? (
          <p className="py-6 text-center text-xs text-rose-600">{receiptModal.error}</p>
        ) : receiptModal?.data ? (
          <div className="space-y-4 text-left text-xs">
            <div className="text-center border-b border-dashed border-slate-200 dark:border-slate-700 pb-3">
              <p className="font-heading text-base font-bold text-slate-900 dark:text-white">
                {receiptModal.data.academy?.name}
              </p>
              <p className="font-mono font-bold text-primary-600 mt-1">
                Receipt #{receiptModal.data.payment?.receiptNo}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Student:</span>
                <strong>{receiptModal.data.student?.name} (#{receiptModal.data.student?.rollNo})</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Class:</span>
                <strong>{receiptModal.data.student?.className}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fee Period:</span>
                <strong>
                  {receiptModal.data.fee?.monthName} {receiptModal.data.fee?.year}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Paid On:</span>
                <strong className="font-mono">
                  {String(receiptModal.data.payment?.paidOn || "").slice(0, 10)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Method:</span>
                <strong>
                  {PAYMENT_METHOD_LABELS[receiptModal.data.payment?.method] ||
                    receiptModal.data.payment?.method}
                </strong>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                <span className="text-slate-500">Invoice Total Payable:</span>
                <strong className="font-mono">{formatPKR(receiptModal.data.fee?.totalPayable)}</strong>
              </div>
              <div className="flex justify-between text-sm text-emerald-600 font-bold">
                <span>Amount Paid:</span>
                <span className="font-mono">{formatPKR(receiptModal.data.payment?.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Balance After Payment:</span>
                <strong className="font-mono">{formatPKR(receiptModal.data.balanceAfterPayment)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Student Total Balance:</span>
                <strong className="font-mono">{formatPKR(receiptModal.data.studentTotalBalance)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Received By:</span>
                <strong>{receiptModal.data.payment?.receivedBy}</strong>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button variant="outline" size="sm" onClick={() => setReceiptModal(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={Printer}
                onClick={() => handlePrintReceipt(receiptModal.data)}
              >
                Print Receipt
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* 7. STUDENT FEE LEDGER MODAL (exact backend ledger + payment receipts) */}
      <Modal
        isOpen={Boolean(ledgerModal)}
        onClose={() => setLedgerModal(null)}
        title={`Fee Ledger — ${ledgerModal?.studentName || ""}`}
      >
        {ledgerModal?.loading ? (
          <div className="py-8 space-y-3 animate-pulse">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : ledgerModal?.error ? (
          <p className="py-6 text-center text-xs text-rose-600">{ledgerModal.error}</p>
        ) : ledgerModal?.data ? (
          <div className="space-y-4 text-left text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                <span className="text-slate-400 block">Total Billed</span>
                <strong className="font-mono text-slate-900 dark:text-white">
                  {formatPKR(ledgerModal.data.summary?.totalBilled)}
                </strong>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/30">
                <span className="text-emerald-600 block">Total Paid</span>
                <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                  {formatPKR(ledgerModal.data.summary?.totalPaid)}
                </strong>
              </div>
              <div className="rounded-xl bg-rose-50 p-2.5 dark:bg-rose-950/30">
                <span className="text-rose-600 block">Total Balance</span>
                <strong className="font-mono text-rose-700 dark:text-rose-300">
                  {formatPKR(ledgerModal.data.summary?.totalBalance)}
                </strong>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
              {(ledgerModal.data.fees || []).map((f) => (
                <div
                  key={f.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {f.monthName} {f.year}
                    </span>
                    <Badge
                      variant={
                        f.status === "paid"
                          ? "success"
                          : f.status === "overdue"
                            ? "danger"
                            : "warning"
                      }
                      className="capitalize text-[10px]"
                    >
                      {f.status}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Total: {formatPKR(f.totalPayable)}</span>
                    <span>Paid: {formatPKR(f.paidAmount)}</span>
                    <span className="font-bold text-rose-600">Bal: {formatPKR(f.balance)}</span>
                  </div>

                  {Array.isArray(f.payments) && f.payments.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      {f.payments.map((pm) => (
                        <div key={pm.id} className="flex items-center justify-between text-[11px]">
                          <span className="font-mono text-slate-600 dark:text-slate-300">
                            {pm.receiptNo} · {String(pm.paidOn || "").slice(0, 10)} ({PAYMENT_METHOD_LABELS[pm.method] || pm.method})
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-emerald-600">
                              {formatPKR(pm.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleViewReceipt(pm.id)}
                              className="text-primary-600 font-semibold hover:underline"
                            >
                              Receipt
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* 8. OWNER-ONLY: REVERSE PAYMENT MODAL */}
      <Modal
        isOpen={Boolean(reversingPayment)}
        onClose={() => {
          if (!isReversing) setReversingPayment(null);
        }}
        title="Reverse Payment"
      >
        <form onSubmit={handleConfirmReversePayment} className="space-y-4 text-left">
          {reverseError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {reverseError}
            </div>
          )}

          <p className="text-xs text-slate-600 dark:text-slate-300">
            Reversing receipt <strong className="font-mono">{reversingPayment?.receiptNo}</strong> (
            <strong className="font-mono">{formatPKR(reversingPayment?.amount)}</strong>) will
            restore the invoice balance and delete this payment record.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Reason for Reversal <span className="text-rose-500">*</span>
            </label>
            <Input
              id="reverseReason"
              placeholder="e.g. Duplicate entry or bounced transfer"
              value={reverseReason}
              disabled={isReversing}
              onChange={(e) => setReverseReason(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isReversing}
              onClick={() => setReversingPayment(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm" isLoading={isReversing} disabled={isReversing}>
              Confirm Reversal
            </Button>
          </div>
        </form>
      </Modal>

      {/* 9. OWNER-ONLY: ADJUST FEE MODAL */}
      <Modal
        isOpen={Boolean(adjustingFee)}
        onClose={() => {
          if (!isAdjusting) setAdjustingFee(null);
        }}
        title={`Adjust Invoice — ${adjustingFee?.studentName || ""}`}
      >
        <form onSubmit={handleConfirmAdjustFee} className="space-y-4 text-left">
          {adjustError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {adjustError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Net Tuition Amount (PKR)
              </label>
              <Input
                id="adjustAmount"
                type="number"
                disabled={isAdjusting}
                value={adjustForm.amount}
                onChange={(e) => setAdjustForm({ ...adjustForm, amount: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Late Fee (PKR)
              </label>
              <Input
                id="adjustLateFee"
                type="number"
                disabled={isAdjusting}
                value={adjustForm.lateFee}
                onChange={(e) => setAdjustForm({ ...adjustForm, lateFee: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Due Date
            </label>
            <Input
              id="adjustDueDate"
              type="date"
              disabled={isAdjusting}
              value={adjustForm.dueDate}
              onChange={(e) => setAdjustForm({ ...adjustForm, dueDate: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Adjustment Note
            </label>
            <Input
              id="adjustNote"
              disabled={isAdjusting}
              placeholder="e.g. Late fee waived"
              value={adjustForm.note}
              onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isAdjusting}
              onClick={() => setAdjustingFee(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isAdjusting} disabled={isAdjusting}>
              Save Adjustment
            </Button>
          </div>
        </form>
      </Modal>

      {/* 10. SEND REMINDERS MODAL */}
      <Modal
        isOpen={isRemindersModalOpen}
        onClose={() => setIsRemindersModalOpen(false)}
        title="Send WhatsApp Fee Reminders"
      >
        <div className="space-y-4 text-left">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Preview WhatsApp reminder messages with formatted Pakistani phone links.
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
                const fId = rem.feeId || rem.id;
                const isSelected = selectedReminderFeeIds.includes(fId);
                return (
                  <div key={fId} className="py-2 flex items-start space-x-3 text-xs">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleReminder(fId)}
                      className="mt-1 rounded"
                    />
                    <div className="flex-1">
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {rem.studentName} ({rem.className})
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        Due: {formatPKR(rem.balance ?? 0)} • {rem.parentPhone}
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
              disabled={selectedReminderFeeIds.length === 0 || isSendingReminders}
              leftIcon={Send}
            >
              Log &amp; Dispatch ({selectedReminderFeeIds.length})
            </Button>
          </div>
        </div>
      </Modal>

      {/* 11. EDIT FEE STRUCTURE MODAL */}
      <Modal
        isOpen={Boolean(editingStructure)}
        onClose={() => {
          if (!isSavingStructure) setEditingStructure(null);
        }}
        title="Update Class Monthly Fee"
      >
        <form onSubmit={handleSaveFeeStructure} className="space-y-4 text-left">
          {structureError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {structureError}
            </div>
          )}

          <p className="text-xs text-slate-500">
            Editing base tuition for{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {editingStructure?.className}
            </strong>
            .
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Monthly Tuition Fee (PKR)
            </label>
            <Input
              id="structureFeeInput"
              type="number"
              disabled={isSavingStructure}
              value={structureFeeInput}
              onChange={(e) => setStructureFeeInput(e.target.value)}
            />
          </div>

          <label className="flex items-center space-x-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={applyToActive}
              disabled={isSavingStructure}
              onChange={(e) => setApplyToActive(e.target.checked)}
              className="rounded"
            />
            <span>Also update fee for currently enrolled active students in this class</span>
          </label>

          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSavingStructure}
              onClick={() => setEditingStructure(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSavingStructure} disabled={isSavingStructure}>
              Save Fee Structure
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
