"use client";

import { motion } from "framer-motion";
import { AlertCircle, Award, FileText, Loader2, Printer, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatDate } from "@/lib/utils";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function ParentResultsTab({
  resultsData,
  isLoading,
  error,
  onRetry,
  onOpenReportCard,
  isLoadingReportCard,
  viewingReportCard,
  onCloseReportCard,
}) {
  const handlePrintReportCard = (reportCard) => {
    if (!reportCard) return;
    const printWindow = window.open("", "_blank", "width=760,height=900");
    if (!printWindow) return;

    const subjectsHtml = (reportCard.subjects || [])
      .map(
        (s) =>
          `<tr>
            <td>${escapeHtml(s.subjectName)}</td>
            <td style="text-align:center;">${s.isAbsent ? "ABS" : escapeHtml(s.marksObtained ?? 0)}</td>
            <td style="text-align:center;">${escapeHtml(s.totalMarks ?? 0)}</td>
            <td style="text-align:center;">${escapeHtml(s.passingMarks ?? 0)}</td>
            <td style="text-align:center;">${escapeHtml(s.percentage ?? 0)}%</td>
            <td style="text-align:center;"><strong>${escapeHtml(s.grade || "-")}</strong></td>
          </tr>`
      )
      .join("");

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Report Card - ${escapeHtml(reportCard.student?.name)}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
            .card { max-width: 680px; margin: 0 auto; border: 2px solid #4f46e5; border-radius: 14px; padding: 24px; }
            .hdr { text-align: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 16px; }
            .hdr h2 { margin: 0 0 4px; color: #312e81; }
            .meta { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 14px; }
            table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
            th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
            th { background: #f8fafc; font-size: 11px; text-transform: uppercase; }
            .summary { margin-top: 16px; padding: 12px; background: #f8fafc; border-radius: 10px; font-size: 13px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="hdr">
              <h2>${escapeHtml(reportCard.academy?.name || "Academy Manager")}</h2>
              <p style="margin:4px 0;font-size:13px;"><strong>${escapeHtml(reportCard.exam?.name || "Examination Report Card")}</strong></p>
              ${reportCard.exam?.sessionLabel ? `<p style="margin:2px 0;font-size:12px;color:#64748b;">${escapeHtml(reportCard.exam.sessionLabel)}</p>` : ""}
            </div>
            <div class="meta">
              <div><strong>Student:</strong> ${escapeHtml(reportCard.student?.name)} (Roll #${escapeHtml(reportCard.student?.rollNo)})</div>
              <div><strong>Class:</strong> ${escapeHtml(reportCard.student?.className)}</div>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th style="text-align:center;">Obtained</th>
                  <th style="text-align:center;">Total</th>
                  <th style="text-align:center;">Passing</th>
                  <th style="text-align:center;">%</th>
                  <th style="text-align:center;">Grade</th>
                </tr>
              </thead>
              <tbody>${subjectsHtml}</tbody>
            </table>
            <div class="summary">
              <div><strong>Total:</strong> ${escapeHtml(reportCard.summary?.obtainedMarks ?? 0)} / ${escapeHtml(reportCard.summary?.totalMarks ?? 0)}</div>
              <div><strong>Percentage:</strong> ${escapeHtml(reportCard.summary?.percentage ?? 0)}%</div>
              <div><strong>Grade:</strong> ${escapeHtml(reportCard.summary?.grade || "-")}</div>
              <div><strong>Position:</strong> ${reportCard.summary?.classPosition ? `${escapeHtml(reportCard.summary.classPosition)} / ${escapeHtml(reportCard.summary.totalStudentsInClass || "-")}` : "-"}</div>
            </div>
            ${reportCard.summary?.teacherRemark ? `<p style="margin-top:14px;font-size:12px;font-style:italic;"><strong>Teacher Remarks:</strong> &ldquo;${escapeHtml(reportCard.summary.teacherRemark)}&rdquo;</p>` : ""}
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
        key="panel-results"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.2 }}
        className="space-y-4"
      >
        {isLoading ? (
          <div className="p-8 text-center text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-1 text-primary-600" />
            <p className="text-xs">Loading published exam results...</p>
          </div>
        ) : error ? (
          <Card className="p-8 text-center border-rose-200 dark:border-rose-900/50 space-y-2">
            <AlertCircle className="h-8 w-8 text-rose-500 mx-auto" />
            <p className="text-sm font-semibold text-rose-600">{error}</p>
            <Button variant="outline" size="sm" onClick={onRetry} leftIcon={RefreshCw}>
              Retry
            </Button>
          </Card>
        ) : resultsData.length === 0 ? (
          <Card className="p-8 text-center border-dashed">
            <Award className="h-8 w-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No Published Examination Results Yet
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Academic results will appear here once published by the academy faculty.
            </p>
          </Card>
        ) : (
          resultsData.map((res) => {
            const examId = res.examId || res.id;
            const positionVal = res.position ?? res.rank;
            const obtainedVal = res.obtainedMarks ?? 0;
            const totalVal = res.totalMarks ?? 0;

            return (
              <Card
                key={`parent-res-${examId}`}
                className="p-4 sm:p-5 border border-slate-200 dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="info" className="text-[10px]">
                        {formatDate(res.startDate)}
                      </Badge>
                      {res.sessionLabel && (
                        <Badge variant="neutral" className="text-[10px]">
                          {res.sessionLabel}
                        </Badge>
                      )}
                    </div>
                    <h4 className="mt-1.5 font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                      {res.examName}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Class Position:{" "}
                      <strong className="text-primary-600">
                        {positionVal
                          ? `${positionVal}${res.totalStudentsInClass ? ` of ${res.totalStudentsInClass}` : ""}`
                          : "—"}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-col items-end">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 font-heading text-base font-extrabold dark:bg-primary-950/60 dark:text-primary-400">
                      {res.percentage ?? 0}%
                    </div>
                    <Badge
                      variant={res.resultStatus === "fail" ? "danger" : "success"}
                      className="text-[10px] mt-1"
                    >
                      Grade {res.grade || "—"}
                    </Badge>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>Marks Obtained</span>
                    <span>
                      {obtainedVal} / {totalVal}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-primary-600"
                      style={{ width: `${Math.min(100, Number(res.percentage || 0))}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isLoadingReportCard}
                    onClick={() => onOpenReportCard(examId)}
                    className="flex items-center gap-1.5 text-xs font-semibold min-h-[44px]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>View Full Report Card</span>
                  </Button>
                </div>
              </Card>
            );
          })
        )}
      </motion.div>

      {/* Printable Report Card Modal */}
      <Modal
        isOpen={!!viewingReportCard}
        onClose={onCloseReportCard}
        title="Student Report Card"
        className="max-w-lg"
      >
        {viewingReportCard && (
          <div className="space-y-4 pt-1">
            <div className="rounded-2xl border border-slate-200 p-4 text-xs dark:border-slate-800">
              <div className="text-center pb-3 border-b border-slate-100 dark:border-slate-800">
                <h4 className="font-heading font-bold text-sm text-primary-600">
                  {viewingReportCard.exam?.name || "Examination Report"}
                </h4>
                <p className="text-[11px] text-slate-400">
                  {viewingReportCard.student?.name} • Roll #{viewingReportCard.student?.rollNo} •{" "}
                  {viewingReportCard.student?.className}
                </p>
              </div>

              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {(viewingReportCard.subjects || []).map((s, idx) => (
                  <div
                    key={`rc-subj-${s.subjectName}-${idx}`}
                    className="py-2 flex justify-between items-center"
                  >
                    <div>
                      <span className="font-medium text-slate-800 dark:text-slate-200 block">
                        {s.subjectName}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Pass marks: {s.passingMarks ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-mono">
                        {s.isAbsent ? "ABS" : `${s.marksObtained ?? 0} / ${s.totalMarks ?? 0}`}
                      </span>
                      <Badge
                        variant={s.isPassed ? "success" : "danger"}
                        className="text-[10px]"
                      >
                        {s.grade || "—"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex justify-between">
                  <span>Marks Obtained:</span>
                  <strong>
                    {viewingReportCard.summary?.obtainedMarks ?? 0} /{" "}
                    {viewingReportCard.summary?.totalMarks ?? 0}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Aggregate %:</span>
                  <strong>{viewingReportCard.summary?.percentage ?? 0}%</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span>Overall Grade:</span>
                  <Badge
                    variant={
                      viewingReportCard.summary?.resultStatus === "fail" ? "danger" : "success"
                    }
                  >
                    {viewingReportCard.summary?.grade || "—"}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span>Class Position:</span>
                  <strong>
                    {viewingReportCard.summary?.classPosition
                      ? `${viewingReportCard.summary.classPosition} of ${viewingReportCard.summary.totalStudentsInClass || "—"}`
                      : "—"}
                  </strong>
                </div>
              </div>

              {viewingReportCard.summary?.teacherRemark && (
                <div className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 italic">
                  &ldquo;{viewingReportCard.summary.teacherRemark}&rdquo;
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={Printer}
                onClick={() => handlePrintReportCard(viewingReportCard)}
              >
                Print Report Card
              </Button>
              <Button variant="primary" size="sm" onClick={onCloseReportCard}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
