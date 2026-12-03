"use client";

import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  MessageCircle,
  Printer,
  RefreshCw,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatDate, formatPKR } from "@/lib/utils";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getStatusVariant(status) {
  if (status === "paid") return "success";
  if (status === "partial") return "warning";
  return "danger";
}

export function ParentFeesTab({
  feesData,
  academyContact,
  isLoading,
  error,
  onRetry,
  onOpenReceipt,
  receiptModal,
  onCloseReceipt,
}) {
  const totalOutstanding = Number(feesData?.totalOutstanding ?? 0);
  const currentDueAmount = Number(feesData?.currentDueAmount ?? 0);
  const feeList = feesData?.fees || [];

  const handlePrintReceipt = (receipt) => {
    if (!receipt) return;
    const printWindow = window.open("", "_blank", "width=640,height=780");
    if (!printWindow) return;

    const paymentsHtml = (receipt.payments || [])
      .map(
        (pm) =>
          `<tr>
            <td>${escapeHtml(pm.receiptNo)}</td>
            <td>${escapeHtml(formatDate(pm.paidOn))}</td>
            <td style="text-transform:uppercase;">${escapeHtml(pm.method)}</td>
            <td style="text-align:right;font-weight:700;">${escapeHtml(formatPKR(pm.amount))}</td>
          </tr>`
      )
      .join("");

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Fee Receipt - ${escapeHtml(receipt.student?.name)}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
            .box { max-width: 520px; margin: 0 auto; border: 2px solid #4f46e5; border-radius: 14px; padding: 24px; }
            .hdr { text-align: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 16px; }
            .hdr h2 { margin: 0 0 4px; color: #312e81; }
            .hdr p { margin: 2px 0; font-size: 12px; color: #64748b; }
            .row { display: flex; justify-content: space-between; font-size: 13px; margin: 6px 0; }
            table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 12px; }
            th, td { border-bottom: 1px solid #e2e8f0; padding: 7px 4px; text-align: left; }
            th { color: #64748b; font-size: 11px; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <div class="box">
            <div class="hdr">
              <h2>${escapeHtml(receipt.academy?.name || "Academy Manager")}</h2>
              ${receipt.academy?.address ? `<p>${escapeHtml(receipt.academy.address)}${receipt.academy?.city ? `, ${escapeHtml(receipt.academy.city)}` : ""}</p>` : ""}
              ${receipt.academy?.phone ? `<p>${escapeHtml(receipt.academy.phone)}</p>` : ""}
              <p><strong>OFFICIAL FEE RECEIPT</strong></p>
            </div>
            <div class="row"><span>Student:</span><strong>${escapeHtml(receipt.student?.name)} (Roll #${escapeHtml(receipt.student?.rollNo)})</strong></div>
            <div class="row"><span>Father Name:</span><strong>${escapeHtml(receipt.student?.fatherName)}</strong></div>
            <div class="row"><span>Class:</span><strong>${escapeHtml(receipt.student?.className)}</strong></div>
            <div class="row"><span>Fee Period:</span><strong>${escapeHtml(receipt.invoice?.monthName)} ${escapeHtml(receipt.invoice?.year)}</strong></div>
            <div class="row"><span>Total Payable:</span><strong>${escapeHtml(formatPKR(receipt.invoice?.totalPayable))}</strong></div>
            <div class="row"><span>Paid Amount:</span><strong style="color:#059669;">${escapeHtml(formatPKR(receipt.invoice?.paidAmount))}</strong></div>
            <div class="row"><span>Remaining Balance:</span><strong>${escapeHtml(formatPKR(receipt.invoice?.balance))}</strong></div>
            <table>
              <thead>
                <tr><th>Receipt #</th><th>Date</th><th>Method</th><th style="text-align:right;">Amount</th></tr>
              </thead>
              <tbody>${paymentsHtml}</tbody>
            </table>
          </div>
          <script>window.onload = function() { window.print(); }<\/script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <>
      <motion.div
        key="panel-fees"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.2 }}
        className="space-y-4"
      >
        {isLoading ? (
          <Card className="p-8 text-center text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-1 text-primary-600" />
            <p className="text-xs">Loading fee ledger...</p>
          </Card>
        ) : error ? (
          <Card className="p-8 text-center border-rose-200 dark:border-rose-900/50 space-y-2">
            <AlertCircle className="h-8 w-8 text-rose-500 mx-auto" />
            <p className="text-sm font-semibold text-rose-600">{error}</p>
            <Button variant="outline" size="sm" onClick={onRetry} leftIcon={RefreshCw}>
              Retry
            </Button>
          </Card>
        ) : (
          <>
            {/* Outstanding Banner */}
            {totalOutstanding > 0 ? (
              <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 p-4 sm:p-5 dark:border-amber-900/60 dark:from-amber-950/30 dark:to-orange-950/30">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-300">
                      <AlertCircle className="h-3 w-3" /> Fee Balance Due
                    </span>
                    <h4 className="mt-1 font-heading text-lg font-bold text-amber-900 dark:text-amber-200">
                      {formatPKR(totalOutstanding)} Total Outstanding
                    </h4>
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      {currentDueAmount > 0
                        ? `Current month due: ${formatPKR(currentDueAmount)}. `
                        : ""}
                      Please clear pending vouchers with academy administration.
                    </p>
                  </div>

                  {academyContact?.whatsAppLink && (
                    <a
                      href={academyContact.whatsAppLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors shrink-0"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Contact Academy</span>
                    </a>
                  )}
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
                      No pending balance on this student account.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Fee Invoices List */}
            <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                Fee Invoices &amp; Receipts History
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {feeList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No billing invoices recorded yet.
                  </div>
                ) : (
                  feeList.map((fee) => {
                    const feeId = fee.feeId || fee.id;
                    const isPaid = fee.status === "paid";
                    const hasReceipt =
                      Number(fee.paidAmount || 0) > 0 ||
                      (Array.isArray(fee.payments) && fee.payments.length > 0);

                    return (
                      <div
                        key={`parent-fee-${feeId}`}
                        className="flex items-center justify-between gap-3 p-4 hover:bg-slate-50/60 dark:hover:bg-slate-900/40"
                      >
                        <div className="min-w-0">
                          <p className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                            {fee.monthName || fee.month} {fee.year}
                          </p>
                          <p className="text-xs text-slate-500">
                            {isPaid
                              ? `Paid: ${formatPKR(fee.paidAmount)}`
                              : `Paid: ${formatPKR(fee.paidAmount)} • Balance: ${formatPKR(fee.balance)} • Due: ${formatDate(fee.dueDate)}`}
                          </p>
                          {Number(fee.lateFee || 0) > 0 && (
                            <p className="text-[11px] text-rose-500 mt-0.5">
                              Includes late fee: {formatPKR(fee.lateFee)}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <span className="font-bold text-sm text-slate-900 dark:text-slate-100 block">
                              {formatPKR(fee.totalPayable ?? fee.amount)}
                            </span>
                            <Badge
                              variant={getStatusVariant(fee.status)}
                              className="text-[10px] capitalize"
                            >
                              {fee.status}
                            </Badge>
                          </div>

                          {hasReceipt && (
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(feeId)}
                              title="View official receipt"
                              aria-label="View official receipt"
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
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
          </>
        )}
      </motion.div>

      {/* Official Receipt Modal backed by GET /parent/children/:id/fees/:feeId/receipt */}
      <Modal
        isOpen={receiptModal.open}
        onClose={onCloseReceipt}
        title="Official Fee Receipt"
        className="max-w-md"
      >
        {receiptModal.loading ? (
          <div className="py-10 text-center text-xs text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary-600" />
            Loading official receipt...
          </div>
        ) : receiptModal.error ? (
          <div className="py-6 text-center space-y-2">
            <p className="text-xs text-rose-500">{receiptModal.error}</p>
            <Button variant="outline" size="sm" onClick={onCloseReceipt}>
              Close
            </Button>
          </div>
        ) : receiptModal.data ? (
          <div className="space-y-4 pt-1">
            <div className="rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-4 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <div className="text-center pb-3 border-b border-indigo-100 dark:border-indigo-900/50">
                <span className="font-heading font-extrabold text-sm text-primary-700 dark:text-primary-300">
                  {receiptModal.data.academy?.name || academyContact?.name || "Academy Manager"}
                </span>
                {receiptModal.data.academy?.phone && (
                  <p className="text-[11px] text-slate-500">{receiptModal.data.academy.phone}</p>
                )}
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-1">
                  Official Payment Receipt
                </p>
              </div>

              <div className="mt-3 space-y-1.5 text-slate-700 dark:text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500">Student:</span>
                  <strong>
                    {receiptModal.data.student?.name} (Roll #{receiptModal.data.student?.rollNo})
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Class:</span>
                  <span>{receiptModal.data.student?.className}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Billing Period:</span>
                  <span>
                    {receiptModal.data.invoice?.monthName} {receiptModal.data.invoice?.year}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Payable:</span>
                  <span>{formatPKR(receiptModal.data.invoice?.totalPayable)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Paid:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {formatPKR(receiptModal.data.invoice?.paidAmount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Remaining Balance:</span>
                  <span className="font-bold">
                    {formatPKR(receiptModal.data.invoice?.balance)}
                  </span>
                </div>
              </div>

              {Array.isArray(receiptModal.data.payments) &&
                receiptModal.data.payments.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-indigo-100 dark:border-indigo-900/50 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-500 uppercase">
                      Payment Transactions
                    </p>
                    {receiptModal.data.payments.map((pm) => (
                      <div
                        key={pm.id}
                        className="flex items-center justify-between text-[11px] bg-white/80 dark:bg-slate-900/60 px-2.5 py-1.5 rounded-lg"
                      >
                        <div>
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                            {pm.receiptNo}
                          </span>
                          <span className="text-slate-400 ml-1.5 uppercase">
                            ({pm.method} • {formatDate(pm.paidOn)})
                          </span>
                        </div>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {formatPKR(pm.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={Printer}
                onClick={() => handlePrintReceipt(receiptModal.data)}
              >
                Print Receipt
              </Button>
              <Button variant="primary" size="sm" onClick={onCloseReceipt}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
