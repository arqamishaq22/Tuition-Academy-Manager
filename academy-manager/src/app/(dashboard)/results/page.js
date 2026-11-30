"use client";

import { useState, useMemo, useRef, useSyncExternalStore, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit,
  GraduationCap,
  Medal,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Share2,
  Trophy,
  Users,
  AlertCircle,
  TrendingUp,
  FileText,
  Check,
  Loader2,
  ChevronRight,
  Sparkles,
  Trash2,
  Send,
  Eye,
  RefreshCw,
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
} from "recharts";

import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { cn, calculateGrade, getGradeBadgeVariant, formatDate } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { examService } from "@/services/examService";
import { classService } from "@/services/classService";
import { studentService } from "@/services/studentService";

// Grade distribution palette
const GRADE_COLORS = {
  "A+": "#10B981", // Emerald 500
  A: "#059669", // Emerald 600
  B: "#6366F1", // Indigo 500
  C: "#F59E0B", // Amber 500
  D: "#D97706", // Amber 600
  F: "#F43F5E", // Rose 500
};

const emptySubscribe = () => () => {};

export default function ResultsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const showSuccess = useCallback(
    (title, msg) => {
      if (typeof toast?.showSuccess === "function") return toast.showSuccess(title, msg);
      if (typeof toast?.success === "function") return toast.success(msg || title, title);
    },
    [toast]
  );
  const showError = useCallback(
    (title, msg) => {
      if (typeof toast?.showError === "function") return toast.showError(title, msg);
      if (typeof toast?.error === "function") return toast.error(msg || title, title);
    },
    [toast]
  );
  const showInfo = useCallback(
    (title, msg) => {
      if (typeof toast?.showInfo === "function") return toast.showInfo(title, msg);
      if (typeof toast?.info === "function") return toast.info(msg || title, title);
    },
    [toast]
  );
  const isTeacher = user?.role === "teacher";

  // Prevent SSR dimension mismatch for Recharts
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  // Main Tabs: "exams" | "enter-marks" | "report-cards"
  const [tabState, setTabState] = useState("exams");
  const activeTab = isTeacher && tabState === "report-cards" ? "exams" : tabState;
  const setActiveTab = setTabState;

  // Global Lists
  const [classesList, setClassesList] = useState([]);
  const [academySubjects, setAcademySubjects] = useState([]);
  const [examsList, setExamsList] = useState([]);
  const [isLoadingExams, setIsLoadingExams] = useState(true);
  const [examsError, setExamsError] = useState(null);

  // Tab 1 state: Selected Exam for detailed analytics
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [examDetails, setExamDetails] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // Create Exam Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);

  // Delete Exam Confirmation Modal state
  const [examToDelete, setExamToDelete] = useState(null);
  const [isDeletingExam, setIsDeletingExam] = useState(false);
  const [newExamForm, setNewExamForm] = useState({
    name: "",
    classId: "",
    examType: "monthly",
    startDate: new Date().toISOString().split("T")[0],
    sessionLabel: "2026-27",
    subjectId: "",
    newSubjectName: "",
    totalMarks: 50,
    passingMarks: 20,
  });
  const [createErrors, setCreateErrors] = useState({});

  // Tab 2 state: Enter Marks
  const [marksExamId, setMarksExamId] = useState(null);
  const [marksSubjectId, setMarksSubjectId] = useState(null);
  const [scoreSheet, setScoreSheet] = useState(null);
  const [isLoadingScoreSheet, setIsLoadingScoreSheet] = useState(false);
  const [draftMarks, setDraftMarks] = useState({});
  const [draftAbsent, setDraftAbsent] = useState({});
  const [draftRemarks, setDraftRemarks] = useState({});
  const [isSavingMarks, setIsSavingMarks] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const inputRefs = useRef([]);

  // Tab 3 state: Report Cards
  const [reportClassId, setReportClassId] = useState("");
  const [reportStudentId, setReportStudentId] = useState("");
  const [reportExamId, setReportExamId] = useState("");
  const [classStudents, setClassStudents] = useState([]);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [reportCardData, setReportCardData] = useState(null);
  const [isLoadingReportCard, setIsLoadingReportCard] = useState(false);
  const [studentHistory, setStudentHistory] = useState([]);
  const [teacherRemarks, setTeacherRemarks] = useState("");
  const [isSavingRemark, setIsSavingRemark] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  // 1. Initial Load: Fetch Classes, Academy Subjects, and Exams
  const loadInitialData = useCallback(async () => {
    setIsLoadingExams(true);
    setExamsError(null);
    try {
      const [classesRes, subjectsRes, examsRes] = await Promise.all([
        classService.getClasses({ limit: 100 }),
        classService.getSubjects().catch(() => ({ data: [] })),
        examService.getExams({ limit: 50 }),
      ]);

      const fetchedClasses = classesRes.data?.classes || classesRes.data || [];
      const fetchedSubjects = subjectsRes.data || [];
      const fetchedExams = examsRes.data?.exams || examsRes.data || [];

      setClassesList(fetchedClasses);
      setAcademySubjects(fetchedSubjects);
      setExamsList(fetchedExams);

      if (fetchedClasses.length > 0 && !newExamForm.classId) {
        setNewExamForm((prev) => ({
          ...prev,
          classId: String(fetchedClasses[0].id),
        }));
        setReportClassId(String(fetchedClasses[0].id));
      }

      if (fetchedSubjects.length > 0 && !newExamForm.subjectId) {
        setNewExamForm((prev) => ({
          ...prev,
          subjectId: String(fetchedSubjects[0].id),
        }));
      }

      if (fetchedExams.length > 0) {
        setSelectedExamId(fetchedExams[0].id);
        setMarksExamId(fetchedExams[0].id);
        setReportExamId(fetchedExams[0].id);
      }
    } catch (err) {
      setExamsError(err.message || "Failed to load examination data.");
    } finally {
      setIsLoadingExams(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // 2. Load Selected Exam Details for Tab 1 Analytics
  const loadExamDetails = useCallback(async (examId) => {
    if (!examId) return;
    setIsLoadingDetails(true);
    try {
      const res = await examService.getExamById(examId);
      setExamDetails(res.data);
    } catch (err) {
      showError(err.message || "Failed to load exam details.");
    } finally {
      setIsLoadingDetails(false);
    }
  }, [showError]);

  useEffect(() => {
    if (selectedExamId) {
      loadExamDetails(selectedExamId);
    }
  }, [selectedExamId, loadExamDetails]);

  // 3. Tab 2: Load Score Sheet when exam or subject changes
  const activeMarksExamObj = useMemo(() => {
    return examsList.find((e) => String(e.id) === String(marksExamId)) || null;
  }, [examsList, marksExamId]);

  // Exam details for the exam selected in Tab 2
  const [marksExamDetails, setMarksExamDetails] = useState(null);

  useEffect(() => {
    if (!marksExamId) return;
    let isCancelled = false;
    examService.getExamById(marksExamId).then((res) => {
      if (!isCancelled) {
        setMarksExamDetails(res.data);
        const subs = res.data?.subjects || [];
        if (subs.length > 0) {
          setMarksSubjectId(subs[0].subject_id || subs[0].subjectId || subs[0].id);
        } else {
          setMarksSubjectId(null);
        }
      }
    }).catch(() => {});

    return () => { isCancelled = true; };
  }, [marksExamId]);

  const loadScoreSheet = useCallback(async (examId, subId) => {
    if (!examId || !subId) return;
    setIsLoadingScoreSheet(true);
    try {
      const res = await examService.getScoreSheet(examId, subId);
      setScoreSheet(res.data);

      // Hydrate local draft state
      const initialMarks = {};
      const initialAbsent = {};
      const initialRosterRemarks = {};
      (res.data?.roster || []).forEach((r) => {
        initialMarks[r.studentId] = r.marksObtained !== null && r.marksObtained !== undefined ? String(r.marksObtained) : "";
        initialAbsent[r.studentId] = Boolean(r.isAbsent);
        initialRosterRemarks[r.studentId] = r.remarks || "";
      });
      setDraftMarks(initialMarks);
      setDraftAbsent(initialAbsent);
      setDraftRemarks(initialRosterRemarks);
    } catch (err) {
      showError(err.message || "Failed to load marks score sheet.");
    } finally {
      setIsLoadingScoreSheet(false);
    }
  }, [showError]);

  useEffect(() => {
    if (marksExamId && marksSubjectId) {
      loadScoreSheet(marksExamId, marksSubjectId);
    }
  }, [marksExamId, marksSubjectId, loadScoreSheet]);

  // 4. Tab 3: Load Students when report class changes
  useEffect(() => {
    if (!reportClassId) return;
    let isCancelled = false;
    setIsLoadingStudents(true);
    classService.getClassById(reportClassId).then((res) => {
      if (!isCancelled) {
        const stds = res.data?.students || [];
        setClassStudents(stds);
        if (stds.length > 0) {
          setReportStudentId(String(stds[0].id));
        } else {
          setReportStudentId("");
          setReportCardData(null);
        }
      }
    }).catch(() => {}).finally(() => {
      if (!isCancelled) setIsLoadingStudents(false);
    });

    return () => { isCancelled = true; };
  }, [reportClassId]);

  // 5. Tab 3: Load Report Card & Student History
  const loadReportCard = useCallback(async (examId, studentId) => {
    if (!examId || !studentId) return;
    setIsLoadingReportCard(true);
    try {
      const [reportRes, histRes] = await Promise.all([
        examService.getReportCard(examId, studentId),
        examService.getStudentHistory(studentId).catch(() => ({ data: [] })),
      ]);

      setReportCardData(reportRes.data);
      setTeacherRemarks(reportRes.data?.teacherRemark || reportRes.data?.teacher_remark || "");

      const rawHist = histRes.data?.results || histRes.data || [];
      const formattedHist = rawHist.map((h) => ({
        exam: h.examName || h.exam_name || h.name || "Exam",
        percentage: Number(h.percentage || 0),
      }));
      setStudentHistory(formattedHist.length > 0 ? formattedHist : [
        { exam: reportRes.data?.exam?.name || "Current Exam", percentage: Number(reportRes.data?.grandTotal?.percentage || 0) },
      ]);
    } catch (err) {
      setReportCardData(null);
    } finally {
      setIsLoadingReportCard(false);
    }
  }, []);

  useEffect(() => {
    if (reportExamId && reportStudentId) {
      loadReportCard(reportExamId, reportStudentId);
    }
  }, [reportExamId, reportStudentId, loadReportCard]);

  // Computed Analytics for Tab 1
  const examAnalytics = useMemo(() => {
    if (!examDetails || !examDetails.summary) {
      return {
        avg: 0,
        avgPct: 0,
        highest: 0,
        lowest: 0,
        passPct: 0,
        podium: [],
        gradeDist: ["A+", "A", "B", "C", "D", "F"].map((g) => ({ grade: g, count: 0 })),
      };
    }

    const { summary, subjects, exam } = examDetails;
    const totalMax = (subjects || []).reduce((acc, s) => acc + Number(s.total_marks || 0), 0) || 100;
    const rawDist = summary.gradeDistribution || {};
    const gradeDist = ["A+", "A", "B", "C", "D", "F"].map((grade) => ({
      grade,
      count: Number(rawDist[grade] || 0),
    }));

    const podium = (summary.topStudents || []).map((s) => ({
      student: { id: s.studentId, name: s.studentName, rollNumber: s.rollNo },
      mark: s.totalObtained !== undefined ? s.totalObtained : Math.round((Number(s.percentage || 0) / 100) * totalMax),
      pct: Number(s.percentage || 0),
      grade: s.grade || calculateGrade(Number(s.percentage || 0)),
    }));

    return {
      avg: Math.round(Number(summary.average || 0)),
      avgPct: Math.round((Number(summary.average || 0) / (totalMax || 100)) * 100),
      highest: Number(summary.highest || 0),
      lowest: Number(summary.lowest || 0),
      passPct: Math.round(Number(summary.passPercentage || 0)),
      podium,
      gradeDist,
    };
  }, [examDetails]);

  // Active marks exam total marks
  const currentSubjectMeta = useMemo(() => {
    if (!scoreSheet || !scoreSheet.subject) return null;
    return scoreSheet.subject;
  }, [scoreSheet]);

  const maxSubjectMarks = currentSubjectMeta?.totalMarks || currentSubjectMeta?.total_marks || 100;
  const passingSubjectMarks = currentSubjectMeta?.passingMarks || currentSubjectMeta?.passing_marks || 40;

  // Handle Mark Input Change
  const handleMarkChange = (studentId, val) => {
    if (val === "") {
      setDraftMarks((prev) => ({ ...prev, [studentId]: "" }));
      return;
    }
    const num = Number(val);
    if (!isNaN(num)) {
      if (num < 0) return;
      if (num > maxSubjectMarks) return;
      setDraftMarks((prev) => ({ ...prev, [studentId]: String(num) }));
    }
  };

  // Keyboard navigation: Enter moves to the next student row
  const handleKeyDown = (e, index) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const nextInput = inputRefs.current[index + 1];
      if (nextInput) {
        nextInput.focus();
      }
    }
  };

  // Save Marks to Database
  const handleSaveMarks = async () => {
    if (!marksExamId || !marksSubjectId || !scoreSheet?.roster) return;

    setIsSavingMarks(true);
    try {
      const records = scoreSheet.roster.map((r) => {
        const val = draftMarks[r.studentId];
        const isAbsent = Boolean(draftAbsent[r.studentId]);
        const marksObtained = isAbsent ? null : val !== "" && val !== undefined ? Number(val) : null;
        return {
          studentId: Number(r.studentId),
          marksObtained,
          isAbsent,
          remarks: draftRemarks[r.studentId] || null,
        };
      });

      await examService.saveMarks(marksExamId, {
        subjectId: Number(marksSubjectId),
        records,
      });

      showSuccess("Marks Saved", `Recorded marks for ${scoreSheet.subject?.name || "Subject"}.`);
      await loadScoreSheet(marksExamId, marksSubjectId);
      if (String(selectedExamId) === String(marksExamId)) {
        await loadExamDetails(marksExamId);
      }
    } catch (err) {
      showError(err.message || "Failed to save marks.");
    } finally {
      setIsSavingMarks(false);
    }
  };

  // Publish / Unpublish Exam
  const handleTogglePublish = async (examId, currentStatus) => {
    setIsPublishing(true);
    try {
      if (currentStatus === "published") {
        await examService.unpublishExam(examId);
        showInfo("Exam Unpublished", "Result is now restricted from parents.");
      } else {
        await examService.publishExam(examId);
        showSuccess("Exam Published", "Results and report cards are now accessible to parents.");
      }
      await loadInitialData();
      if (selectedExamId) await loadExamDetails(selectedExamId);
    } catch (err) {
      showError(err.message || "Failed to update exam publication status.");
    } finally {
      setIsPublishing(false);
    }
  };

  // Delete Exam Handlers
  const handleDeleteExam = (exam) => {
    setExamToDelete(exam);
  };

  const confirmDeleteExam = async () => {
    if (!examToDelete?.id) return;
    setIsDeletingExam(true);
    try {
      await examService.deleteExam(examToDelete.id, true);
      showSuccess("Exam Deleted", "The exam record was successfully removed.");
      setExamToDelete(null);
      setExamDetails(null);
      setSelectedExamId(null);
      await loadInitialData();
    } catch (err) {
      showError(err.message || "Failed to delete exam.");
    } finally {
      setIsDeletingExam(false);
    }
  };

  // Create Exam Handler
  const handleCreateExam = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!newExamForm.name.trim()) errors.name = "Exam name is required";
    if (!newExamForm.classId) errors.classId = "Please select a class";
    if (!newExamForm.subjectId && !newExamForm.newSubjectName.trim()) {
      errors.subjectId = "Subject is required";
    }
    if (!newExamForm.totalMarks || newExamForm.totalMarks <= 0) {
      errors.totalMarks = "Total marks must be > 0";
    }
    if (Number(newExamForm.passingMarks) > Number(newExamForm.totalMarks)) {
      errors.passingMarks = "Passing marks cannot exceed total marks";
    }

    if (Object.keys(errors).length > 0) {
      setCreateErrors(errors);
      return;
    }

    setIsSubmittingExam(true);
    try {
      let resolvedSubjectId = newExamForm.subjectId;
      if (!resolvedSubjectId && newExamForm.newSubjectName.trim()) {
        const subRes = await classService.createSubject({ name: newExamForm.newSubjectName.trim() });
        resolvedSubjectId = subRes.data?.id;
      }

      const payload = {
        classId: Number(newExamForm.classId),
        name: newExamForm.name.trim(),
        examType: newExamForm.examType,
        startDate: newExamForm.startDate,
        sessionLabel: newExamForm.sessionLabel.trim(),
        subjects: [
          {
            subjectId: Number(resolvedSubjectId),
            totalMarks: Number(newExamForm.totalMarks),
            passingMarks: Number(newExamForm.passingMarks),
          },
        ],
      };

      const res = await examService.createExam(payload);
      showSuccess("Exam Created", `${payload.name} scheduled successfully.`);
      setIsCreateModalOpen(false);
      setNewExamForm({
        name: "",
        classId: classesList[0]?.id ? String(classesList[0].id) : "",
        examType: "monthly",
        startDate: new Date().toISOString().split("T")[0],
        sessionLabel: "2026-27",
        subjectId: academySubjects[0]?.id ? String(academySubjects[0].id) : "",
        newSubjectName: "",
        totalMarks: 50,
        passingMarks: 20,
      });
      await loadInitialData();
      if (res.data?.id) {
        setSelectedExamId(res.data.id);
      }
    } catch (err) {
      if (err.fieldErrors) {
        setCreateErrors(err.fieldErrors);
      }
      showError(err.message || "Failed to schedule examination.");
    } finally {
      setIsSubmittingExam(false);
    }
  };

  // Save Teacher Remark
  const handleSaveRemark = async () => {
    if (!reportExamId || !reportStudentId) return;
    setIsSavingRemark(true);
    try {
      await examService.updateRemark(reportExamId, reportStudentId, teacherRemarks);
      showSuccess("Remarks Updated", "Teacher remarks saved successfully to the student report card.");
    } catch (err) {
      showError(err.message || "Failed to update teacher remarks.");
    } finally {
      setIsSavingRemark(false);
    }
  };

  // Export Results CSV
  const handleExportCsv = async () => {
    const examIdToExport = reportExamId || selectedExamId;
    if (!examIdToExport) return;
    setIsExportingCsv(true);
    try {
      await examService.exportResults(examIdToExport);
      showSuccess("Export Completed", "Class result sheet CSV downloaded.");
    } catch (err) {
      showError(err.message || "Failed to export results CSV.");
    } finally {
      setIsExportingCsv(false);
    }
  };

  // Printable Report Card in a clean A4 pop-up window
  const handlePrintReportCard = () => {
    if (!reportCardData || !reportCardData.student) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      window.print();
      return;
    }

    const { academy, student, exam, subjects, grandTotal } = reportCardData;

    const rowsHtml = (subjects || [])
      .map(
        (s) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 600;">${s.subjectName || s.subject_name || "Subject"}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center;">${s.totalMarks || s.total_marks || "-"}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center; font-weight: bold;">${s.isAbsent || s.is_absent ? "ABS" : s.marksObtained !== null ? s.marksObtained : "-"}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center;">${s.percentage !== undefined ? `${s.percentage}%` : "-"}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center; font-weight: bold; color: ${(s.grade || "").startsWith("A") ? "#059669" : "#4338ca"};">${s.grade || "-"}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center;">${s.isPassed || s.is_passed ? "Pass" : "Fail"}</td>
      </tr>
    `
      )
      .join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Report Card - ${student.name} (${student.rollNo || student.roll_no})</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 20px; background: #fff; }
            .report-card { border: 2px solid #4338ca; border-radius: 12px; padding: 24px; max-width: 780px; margin: auto; }
            .header { text-align: center; border-bottom: 2px solid #e0e7ff; padding-bottom: 14px; margin-bottom: 18px; }
            .logo-title { font-size: 24px; font-weight: 800; color: #3730a3; letter-spacing: -0.5px; }
            .sub-title { font-size: 13px; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; }
            .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; font-size: 13px; }
            .meta-item span { color: #64748b; font-weight: 500; }
            .meta-item strong { color: #0f172a; margin-left: 6px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
            th { background: #eef2ff; color: #3730a3; padding: 10px 12px; text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; }
            .summary-box { display: flex; justify-content: space-between; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 14px 20px; margin-bottom: 20px; }
            .summary-item { text-align: center; }
            .summary-item .label { font-size: 11px; text-transform: uppercase; color: #15803d; font-weight: bold; }
            .summary-item .val { font-size: 18px; font-weight: 800; color: #166534; margin-top: 2px; }
            .remarks-box { border: 1px dashed #cbd5e1; border-radius: 8px; padding: 12px 16px; margin-bottom: 30px; font-size: 12px; background: #fafafa; }
            .signatures { display: flex; justify-content: space-between; padding-top: 40px; }
            .sig-line { width: 200px; text-align: center; border-top: 1.5px solid #0f172a; padding-top: 6px; font-size: 12px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="report-card">
            <div class="header">
              <div class="logo-title">${academy?.name || "ACADEMY MANAGER"}</div>
              <div class="sub-title">${exam?.name || "Academic Evaluation"} • Session ${exam?.sessionLabel || exam?.session_label || "2026-27"}</div>
            </div>

            <div class="meta-grid">
              <div class="meta-item"><span>Student Name:</span><strong>${student.name}</strong></div>
              <div class="meta-item"><span>Roll Number:</span><strong>${student.rollNo || student.roll_no}</strong></div>
              <div class="meta-item"><span>Father Name:</span><strong>${student.fatherName || student.father_name || "-"}</strong></div>
              <div class="meta-item"><span>Class / Batch:</span><strong>${student.className || student.class_name || "-"}</strong></div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th style="text-align: center;">Total</th>
                  <th style="text-align: center;">Obtained</th>
                  <th style="text-align: center;">%</th>
                  <th style="text-align: center;">Grade</th>
                  <th style="text-align: center;">Status</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>

            <div class="summary-box">
              <div class="summary-item"><div class="label">Grand Total</div><div class="val">${grandTotal?.totalObtained || grandTotal?.total_obtained || 0} / ${grandTotal?.totalMaxMarks || grandTotal?.total_max_marks || 0}</div></div>
              <div class="summary-item"><div class="label">Aggregate %</div><div class="val">${grandTotal?.percentage || 0}%</div></div>
              <div class="summary-item"><div class="label">Final Grade</div><div class="val">${grandTotal?.grade || "-"}</div></div>
              <div class="summary-item"><div class="label">Class Position</div><div class="val">${grandTotal?.rank ? `${grandTotal.rank}${grandTotal.rank === 1 ? "st" : grandTotal.rank === 2 ? "nd" : grandTotal.rank === 3 ? "rd" : "th"} Rank` : "-"}</div></div>
              <div class="summary-item"><div class="label">Attendance</div><div class="val">${grandTotal?.attendancePercentage || grandTotal?.attendance_percentage || 0}%</div></div>
            </div>

            <div class="remarks-box">
              <strong>Teacher Remarks:</strong><br />
              <p style="margin-top: 4px; font-style: italic; color: #334155;">&ldquo;${teacherRemarks || "Diligent learner with consistent performance."}&rdquo;</p>
            </div>

            <div class="signatures">
              <div class="sig-line">Class Instructor Signature</div>
              <div class="sig-line">Principal / Controller Exams</div>
            </div>
          </div>
          <script>window.onload = function() { window.print(); }<\/script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // WhatsApp Result Sharing
  const handleShareWhatsApp = () => {
    if (!reportCardData || !reportCardData.student) return;
    const { academy, student, exam, grandTotal } = reportCardData;
    const rawPhone = student.parentPhone || student.parent_phone || "";
    const cleanPhone = rawPhone.replace(/[^0-9]/g, "");
    const waPhone = cleanPhone.startsWith("0") ? "92" + cleanPhone.slice(1) : cleanPhone;

    const msg = `Assalam o Alaikum, here is the official academic report for ${student.name} (Roll #${student.rollNo || student.roll_no}, ${student.className || student.class_name}): Total Marks: ${grandTotal?.totalObtained || 0}/${grandTotal?.totalMaxMarks || 0} (${grandTotal?.percentage || 0}%), Overall Grade: ${grandTotal?.grade || "-"}, Class Rank: ${grandTotal?.rank ? `${grandTotal.rank}` : "-"}, Attendance: ${grandTotal?.attendancePercentage || 0}%. Remarks: "${teacherRemarks || "Satisfactory progress"}". - ${academy?.name || "Academy Manager"}`;

    window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  return (
    <div className="space-y-6 pb-24 md:pb-16">
      {/* 1. Header & Sliding Tabs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Exam Results &amp; Grading
            </h1>
            <Badge variant="info" className="text-xs">
              {examsList.length} Assessments
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Schedule exams, enter student marks with auto-calculated grades, and generate printable report cards.
          </p>
        </div>

        {/* Sliding Tabs Switcher */}
        <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800 self-start sm:self-auto">
          {[
            { id: "exams", label: "Exams", icon: BookOpen },
            { id: "enter-marks", label: "Enter Marks", icon: Edit },
            ...(!isTeacher ? [{ id: "report-cards", label: "Report Cards", icon: Award }] : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors min-h-[44px]",
                  isActive
                    ? "text-slate-900 dark:text-slate-100"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="results-active-tab"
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

      {/* ============================================================ */}
      {/* TAB 1: EXAMS & RESULTS ANALYTICS                             */}
      {/* ============================================================ */}
      {activeTab === "exams" && (
        <motion.div
          key="tab-exams"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {/* Header Row & Create Exam Button */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                Scheduled Tests &amp; Examinations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click on any exam card below to inspect class analytics, grade curves, and the top podium.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={loadInitialData}
                disabled={isLoadingExams}
                isLoading={isLoadingExams}
                leftIcon={RefreshCw}
                className="text-xs font-semibold min-h-[44px]"
              >
                Refresh
              </Button>

              {!isTeacher && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsCreateModalOpen(true)}
                  leftIcon={Plus}
                  className="text-xs font-semibold shadow-sm min-h-[44px]"
                >
                  Create Exam
                </Button>
              )}
            </div>
          </div>

          {/* Exam Loading & Error States */}
          {isLoadingExams ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-36 rounded-2xl border border-slate-200 bg-slate-100 animate-pulse dark:border-slate-800 dark:bg-slate-900" />
              ))}
            </div>
          ) : examsError ? (
            <Card className="p-8 text-center border-rose-200 dark:border-rose-900/50">
              <AlertCircle className="h-8 w-8 text-rose-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-rose-600">{examsError}</p>
              <Button variant="outline" size="sm" onClick={loadInitialData} className="mt-4">
                Try Again
              </Button>
            </Card>
          ) : examsList.length === 0 ? (
            <Card className="p-12 text-center border-dashed">
              <BookOpen className="h-10 w-10 text-slate-400 mx-auto mb-3" />
              <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                No Examinations Scheduled Yet
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Schedule your first monthly assessment or term exam to start recording marks and calculating GPA.
              </p>
              {!isTeacher && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsCreateModalOpen(true)}
                  leftIcon={Plus}
                  className="mt-4"
                >
                  Schedule Exam
                </Button>
              )}
            </Card>
          ) : (
            /* Exam Cards Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {examsList.map((exam) => {
                const isSelected = String(exam.id) === String(selectedExamId);
                const subCount = exam.subject_count || exam.subjects?.length || 1;
                const status = exam.status || "upcoming";

                return (
                  <div
                    key={exam.id}
                    onClick={() => setSelectedExamId(exam.id)}
                    className={cn(
                      "cursor-pointer rounded-2xl border p-4 sm:p-5 transition-all select-none shadow-2xs hover:shadow-md",
                      isSelected
                        ? "border-primary-500 bg-primary-50/20 ring-2 ring-primary-500/20 dark:border-primary-500/80 dark:bg-primary-950/20"
                        : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#131A2E]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {subCount} {subCount === 1 ? "Subject" : "Subjects"}
                      </span>
                      <Badge
                        variant={
                          status === "published"
                            ? "success"
                            : status === "completed"
                            ? "info"
                            : status === "in_progress"
                            ? "warning"
                            : "neutral"
                        }
                        className="text-[10px] capitalize"
                      >
                        {status.replace("_", " ")}
                      </Badge>
                    </div>

                    <h3 className="mt-2.5 font-heading text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {exam.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {exam.class_name || exam.className || "Class"} {exam.class_section ? `(${exam.class_section})` : ""}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>{formatDate(exam.start_date || exam.startDate)}</span>
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 capitalize">
                        {exam.session_label || exam.sessionLabel || exam.exam_type || "Session"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Active Exam Results Summary */}
          {examDetails && (
            <Card className="p-5 sm:p-6 space-y-6 border border-slate-200 dark:border-slate-800">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-heading text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
                      {examDetails.exam?.name} - Performance Summary
                    </h3>
                    <Badge variant={examDetails.exam?.status === "published" ? "success" : "neutral"} className="text-xs capitalize shrink-0">
                      {examDetails.exam?.status || "upcoming"}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {examDetails.exam?.class_name || "Class"} • Conducted on {formatDate(examDetails.exam?.start_date)}
                  </p>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                  {!isTeacher && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleTogglePublish(examDetails.exam?.id, examDetails.exam?.status)}
                      disabled={isPublishing}
                      isLoading={isPublishing}
                      leftIcon={Send}
                      className="text-xs font-semibold min-h-[40px] whitespace-nowrap"
                    >
                      {examDetails.exam?.status === "published" ? "Unpublish Result" : "Publish Result"}
                    </Button>
                  )}

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setMarksExamId(examDetails.exam?.id);
                      setActiveTab("enter-marks");
                    }}
                    leftIcon={Edit}
                    className="text-xs font-semibold min-h-[40px] whitespace-nowrap"
                  >
                    Enter / Edit Marks
                  </Button>

                  {!isTeacher && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteExam(examDetails.exam)}
                      leftIcon={Trash2}
                      className="text-xs font-semibold text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/30 min-h-[40px] whitespace-nowrap"
                    >
                      Delete this Exam
                    </Button>
                  )}
                </div>
              </div>

              {/* Tab 1 Summary Analytics: Owner/Staff sees Class KPI & Podium; Teacher sees Assigned Subjects */}
              {!isTeacher ? (
                <>
                  {/* 4 Stat KPI Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        Class Average
                      </span>
                      <div className="mt-1 text-2xl font-bold text-primary-600 dark:text-primary-400">
                        {examAnalytics.avg} Marks
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{examAnalytics.avgPct}% mean aggregate</p>
                    </div>

                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                        Highest Score
                      </span>
                      <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                        {examAnalytics.highest} Marks
                      </div>
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">Top student score</p>
                    </div>

                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                        Lowest Score
                      </span>
                      <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">
                        {examAnalytics.lowest} Marks
                      </div>
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">Needs remedial help</p>
                    </div>

                    <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                      <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider">
                        Pass Percentage
                      </span>
                      <div className="mt-1 text-2xl font-bold text-indigo-700 dark:text-indigo-300">
                        {examAnalytics.passPct}%
                      </div>
                      <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-0.5">
                        {examDetails.summary?.studentsAssessed || 0} students assessed
                      </p>
                    </div>
                  </div>

                  {/* Two Column Grid: Grade Distribution Bar Chart + Top 3 Podium Card */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
                    {/* Left: Grade Distribution Bar Chart */}
                    <div className="rounded-2xl border border-slate-200 p-4 sm:p-5 dark:border-slate-800">
                      <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                        Grade Distribution Curve
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                        Student count categorized across letter grades (A+ to F).
                      </p>

                      <div className="h-56 w-full">
                        {isMounted && (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={examAnalytics.gradeDist}
                              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                              <XAxis dataKey="grade" tick={{ fontSize: 12 }} />
                              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                              <Tooltip
                                formatter={(val) => [`${val} Students`, "Count"]}
                                contentStyle={{
                                  borderRadius: "12px",
                                  backgroundColor: "#1e293b",
                                  border: "none",
                                  color: "#fff",
                                  fontSize: "12px",
                                }}
                              />
                              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                                {examAnalytics.gradeDist.map((entry) => (
                                  <Cell
                                    key={`cell-${entry.grade}`}
                                    fill={GRADE_COLORS[entry.grade] || "#6366F1"}
                                  />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </div>

                    {/* Right: Top 3 Podium Card */}
                    <div className="rounded-2xl border border-slate-200 p-4 sm:p-5 dark:border-slate-800 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <Trophy className="h-4 w-4 text-amber-500" />
                            <span>Class Toppers Podium</span>
                          </h4>
                          <Badge variant="success" className="text-[10px]">
                            Top 3 Honors
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                          Highest achieving learners in {examDetails.exam?.name}.
                        </p>

                        {examAnalytics.podium.length === 0 ? (
                          <div className="py-8 text-center text-xs text-slate-400">
                            No marks recorded for this assessment yet.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {examAnalytics.podium.map((pod, idx) => {
                              const medals = [
                                { rank: "1st", color: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300", icon: Trophy },
                                { rank: "2nd", color: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300", icon: Medal },
                                { rank: "3rd", color: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400", icon: Medal },
                              ];
                              const m = medals[idx] || medals[2];
                              const MedalIcon = m.icon;

                              return (
                                <motion.div
                                  key={pod.student.id}
                                  initial={{ opacity: 0, x: -10 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  transition={{ delay: idx * 0.1 }}
                                  className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900/60"
                                >
                                  <div className="flex items-center gap-3">
                                    <div className={cn("flex h-8 w-8 items-center justify-center rounded-lg font-bold text-xs shrink-0", m.color)}>
                                      <MedalIcon className="h-4 w-4" />
                                    </div>
                                    <Avatar name={pod.student.name} size="sm" />
                                    <div>
                                      <p className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                                        {pod.student.name}
                                      </p>
                                      <p className="text-[11px] text-slate-400">
                                        Roll #{pod.student.rollNumber}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="text-right">
                                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                                      {pod.mark} Marks
                                    </span>
                                    <Badge variant="success" className="text-[10px] ml-2">
                                      {pod.pct}% ({pod.grade})
                                    </Badge>
                                  </div>
                                </motion.div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <p className="mt-4 text-[11px] text-slate-400 italic text-center">
                        Podium rankings update live as marks are entered or revised.
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                /* Teacher View: Your Assigned Subjects in Exam */
                <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800 bg-amber-500/[0.03]">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <BookOpen className="h-5 w-5 text-amber-500" />
                        <span>Your Assigned Subjects in this Examination</span>
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        You can enter, edit, and review student marks only for the subjects you teach.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(examDetails.subjects || []).map((sub) => (
                      <div
                        key={sub.subject_id || sub.subjectId || sub.id}
                        className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-slate-900 flex items-center justify-between"
                      >
                        <div>
                          <h5 className="font-bold text-sm text-slate-900 dark:text-white">
                            {sub.subject_name || sub.name}
                          </h5>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Total: {sub.total_marks || sub.totalMarks} Marks • Passing: {sub.passing_marks || sub.passingMarks} Marks
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setMarksExamId(examDetails.exam?.id);
                            setMarksSubjectId(sub.subject_id || sub.subjectId || sub.id);
                            setActiveTab("enter-marks");
                          }}
                          className="text-xs font-semibold border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300"
                        >
                          Enter Marks
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}
        </motion.div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: ENTER MARKS                                           */}
      {/* ============================================================ */}
      {activeTab === "enter-marks" && (
        <motion.div
          key="tab-enter-marks"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {/* Controls Bar: Exam selection & Subject selection */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
                <div className="w-full sm:w-64">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Select Examination
                  </label>
                  <select
                    value={marksExamId || ""}
                    onChange={(e) => setMarksExamId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                  >
                    {examsList.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.class_name || ex.className || "Class"})
                      </option>
                    ))}
                  </select>
                </div>

                {marksExamDetails?.subjects && marksExamDetails.subjects.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Subject
                    </label>
                    {marksExamDetails.subjects.length === 1 ? (
                      /* If only one subject, show it directly */
                      <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 font-bold text-xs sm:text-sm min-h-[44px]">
                        <BookOpen className="h-4 w-4 text-amber-500 shrink-0" />
                        <span>
                          {marksExamDetails.subjects[0].subject_name || marksExamDetails.subjects[0].name}
                        </span>
                        <span className="text-xs font-normal opacity-80">
                          ({marksExamDetails.subjects[0].total_marks || marksExamDetails.subjects[0].totalMarks} Marks)
                        </span>
                      </div>
                    ) : (
                      /* If several subjects, show them as tabs or chips */
                      <div className="flex items-center gap-2 flex-wrap">
                        {marksExamDetails.subjects.map((sub) => {
                          const sId = sub.subject_id || sub.subjectId || sub.id;
                          const isSelected = String(marksSubjectId) === String(sId);
                          return (
                            <button
                              key={sId}
                              type="button"
                              onClick={() => setMarksSubjectId(sId)}
                              className={cn(
                                "px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all border flex items-center gap-1.5 cursor-pointer min-h-[44px]",
                                isSelected
                                  ? "bg-amber-500 text-white border-amber-600 shadow-sm shadow-amber-500/30"
                                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                              )}
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              <span>{sub.subject_name || sub.name}</span>
                              <span className="text-[11px] opacity-75">
                                ({sub.total_marks || sub.totalMarks}m)
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2 sm:pt-4 flex-wrap">
                  <Badge variant="info" className="text-xs">
                    Subject: {scoreSheet?.subject?.name || "Subject"}
                  </Badge>
                  <Badge variant="neutral" className="text-xs">
                    Max Marks: {maxSubjectMarks}
                  </Badge>
                  <Badge variant="neutral" className="text-xs">
                    Pass Cut: {passingSubjectMarks}
                  </Badge>
                </div>
              </div>

              {/* Progress Indicator */}
              <div className="w-full lg:w-64">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  <span>Entry Progress</span>
                  <span className="text-primary-600 dark:text-primary-400">
                    {scoreSheet?.progress?.entered || 0} of {scoreSheet?.progress?.total || 0} Students
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{
                      width: `${scoreSheet?.progress?.percentage || 0}%`,
                    }}
                    transition={{ duration: 0.4 }}
                    className="h-full rounded-full bg-primary-600"
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Marks Input Table / Cards */}
          <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
            <div className="p-4 sm:p-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                  Student Marks Entry Sheet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tip: Press <kbd className="rounded border bg-slate-100 px-1 py-0.5 text-[10px] dark:bg-slate-800">Enter</kbd> to jump automatically to the next row.
                </p>
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveMarks}
                disabled={isSavingMarks || isLoadingScoreSheet}
                className="flex items-center gap-2 min-h-[44px]"
              >
                {isSavingMarks ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Save Marks</span>
                  </>
                )}
              </Button>
            </div>

            {isLoadingScoreSheet ? (
              <div className="p-8 text-center text-slate-400">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-primary-600" />
                <p className="text-xs">Loading student score sheet...</p>
              </div>
            ) : !scoreSheet?.roster || scoreSheet.roster.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No active students enrolled in this examination's class.
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden sm:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-20">Roll No</TableHead>
                        <TableHead>Student</TableHead>
                        <TableHead className="w-24 text-center">Absent</TableHead>
                        <TableHead className="w-40 text-center">Marks Obtained (/{maxSubjectMarks})</TableHead>
                        <TableHead className="w-28 text-center">Percentage</TableHead>
                        <TableHead className="w-28 text-center">Grade</TableHead>
                        <TableHead className="w-28 text-right">Status</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {scoreSheet.roster.map((std, idx) => {
                        const isAbsent = Boolean(draftAbsent[std.studentId]);
                        const rawVal = draftMarks[std.studentId] ?? "";
                        const numVal = Number(rawVal);
                        const hasValue = !isAbsent && rawVal !== "" && !isNaN(numVal);
                        const pct = hasValue ? Math.round((numVal / maxSubjectMarks) * 100) : null;
                        const grade = isAbsent ? "F" : pct !== null ? calculateGrade(pct) : "-";
                        const isPassed = isAbsent ? false : hasValue ? numVal >= passingSubjectMarks : null;

                        return (
                          <TableRow key={std.studentId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                            <TableCell className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {std.rollNo}
                            </TableCell>

                            <TableCell>
                              <div className="flex items-center gap-3">
                                <Avatar name={std.studentName} size="sm" />
                                <div>
                                  <p className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                                    {std.studentName}
                                  </p>
                                  <p className="text-xs text-slate-400">
                                    {std.fatherName || "Father"}
                                  </p>
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="text-center">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
                                <input
                                  type="checkbox"
                                  checked={isAbsent}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setDraftAbsent((prev) => ({ ...prev, [std.studentId]: checked }));
                                    if (checked) {
                                      setDraftMarks((prev) => ({ ...prev, [std.studentId]: "" }));
                                    }
                                  }}
                                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                                />
                                <span className={cn("text-[11px] font-medium", isAbsent ? "text-rose-600 font-bold" : "text-slate-400")}>
                                  Absent
                                </span>
                              </label>
                            </TableCell>

                            <TableCell className="text-center">
                              <input
                                ref={(el) => (inputRefs.current[idx] = el)}
                                type="number"
                                min="0"
                                max={maxSubjectMarks}
                                disabled={isAbsent}
                                value={rawVal}
                                onChange={(e) => handleMarkChange(std.studentId, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(e, idx)}
                                placeholder={isAbsent ? "ABS" : "0"}
                                className={cn(
                                  "w-24 mx-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-center text-sm font-bold text-slate-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100",
                                  isAbsent && "bg-slate-100 text-slate-400 cursor-not-allowed dark:bg-slate-800"
                                )}
                              />
                            </TableCell>

                            <TableCell className="text-center font-bold text-xs text-slate-700 dark:text-slate-300">
                              {isAbsent ? "0%" : pct !== null ? `${pct}%` : "-"}
                            </TableCell>

                            <TableCell className="text-center">
                              {isAbsent ? (
                                <Badge variant="danger" className="text-xs font-bold">F</Badge>
                              ) : pct !== null ? (
                                <Badge variant={getGradeBadgeVariant(grade)} className="text-xs font-bold">
                                  {grade}
                                </Badge>
                              ) : (
                                <span className="text-slate-400 text-xs">-</span>
                              )}
                            </TableCell>

                            <TableCell className="text-right">
                              {isAbsent ? (
                                <span className="text-xs font-bold text-rose-600">Absent</span>
                              ) : isPassed !== null ? (
                                <span className={cn("text-xs font-bold", isPassed ? "text-emerald-600" : "text-rose-600")}>
                                  {isPassed ? "Pass" : "Fail"}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">Pending</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile View: Cards */}
                <div className="block sm:hidden p-4 space-y-3">
                  {scoreSheet.roster.map((std, idx) => {
                    const isAbsent = Boolean(draftAbsent[std.studentId]);
                    const rawVal = draftMarks[std.studentId] ?? "";
                    const numVal = Number(rawVal);
                    const hasValue = !isAbsent && rawVal !== "" && !isNaN(numVal);
                    const pct = hasValue ? Math.round((numVal / maxSubjectMarks) * 100) : null;
                    const grade = isAbsent ? "F" : pct !== null ? calculateGrade(pct) : "-";

                    return (
                      <div
                        key={std.studentId}
                        className="rounded-xl border border-slate-200 p-3.5 bg-white dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={std.studentName} size="sm" />
                            <div>
                              <p className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                                {std.studentName}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                Roll #{std.rollNo}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <label className="text-[11px] font-medium flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isAbsent}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setDraftAbsent((prev) => ({ ...prev, [std.studentId]: checked }));
                                  if (checked) {
                                    setDraftMarks((prev) => ({ ...prev, [std.studentId]: "" }));
                                  }
                                }}
                                className="rounded text-rose-600"
                              />
                              <span className={isAbsent ? "text-rose-600 font-bold" : "text-slate-400"}>ABS</span>
                            </label>

                            {pct !== null && !isAbsent && (
                              <Badge variant={getGradeBadgeVariant(grade)} className="text-xs">
                                {grade} ({pct}%)
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                          <span className="text-xs font-medium text-slate-500">
                            Marks (out of {maxSubjectMarks}):
                          </span>
                          <input
                            ref={(el) => (inputRefs.current[idx] = el)}
                            type="number"
                            min="0"
                            max={maxSubjectMarks}
                            disabled={isAbsent}
                            value={rawVal}
                            onChange={(e) => handleMarkChange(std.studentId, e.target.value)}
                            onKeyDown={(e) => handleKeyDown(e, idx)}
                            placeholder={isAbsent ? "ABS" : "0"}
                            className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 text-center text-sm font-bold text-slate-900 focus:outline-none focus:border-primary-500 min-h-[44px] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Card>
        </motion.div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: REPORT CARDS & PRINTABLE CERTIFICATES                 */}
      {/* ============================================================ */}
      {activeTab === "report-cards" && (
        <motion.div
          key="tab-report-cards"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {/* Controls: Class, Student, and Exam Pickers */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Select Class / Batch
                  </label>
                  <select
                    value={reportClassId}
                    onChange={(e) => setReportClassId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                  >
                    {classesList.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} {cls.section ? `(${cls.section})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Select Student
                  </label>
                  <select
                    value={reportStudentId}
                    onChange={(e) => setReportStudentId(e.target.value)}
                    disabled={isLoadingStudents || classStudents.length === 0}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                  >
                    {classStudents.map((std) => (
                      <option key={std.id} value={std.id}>
                        {std.name} (Roll #{std.roll_no || std.rollNo})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Select Assessment
                  </label>
                  <select
                    value={reportExamId}
                    onChange={(e) => setReportExamId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                  >
                    {examsList.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Action Buttons: Print PDF, Export CSV, and WhatsApp */}
              <div className="flex items-center gap-2 self-start lg:self-auto flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCsv}
                  disabled={isExportingCsv}
                  isLoading={isExportingCsv}
                  leftIcon={Download}
                  className="text-xs font-semibold min-h-[44px]"
                >
                  Export CSV
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintReportCard}
                  disabled={!reportCardData}
                  leftIcon={Printer}
                  className="text-xs font-semibold min-h-[44px]"
                >
                  Print / Save PDF
                </Button>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleShareWhatsApp}
                  disabled={!reportCardData}
                  leftIcon={MessageCircle}
                  className="text-xs font-semibold shadow-sm min-h-[44px]"
                >
                  Share on WhatsApp
                </Button>
              </div>
            </div>
          </Card>

          {/* Official Report Card Preview Document */}
          {isLoadingReportCard ? (
            <div className="p-12 text-center text-slate-400">
              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-primary-600" />
              <p className="text-xs">Generating student report card...</p>
            </div>
          ) : !reportCardData ? (
            <Card className="p-12 text-center border-dashed">
              <FileText className="h-10 w-10 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No report card data found for the selected student and examination.
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Please verify that marks have been recorded for this student.
              </p>
            </Card>
          ) : (
            <div className="overflow-x-auto pb-4">
              <Card className="max-w-4xl mx-auto p-6 sm:p-10 border-2 border-indigo-100 dark:border-indigo-950/60 shadow-lg bg-white dark:bg-[#131A2E]">
                {/* Document Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b-2 border-indigo-100 dark:border-indigo-900/50">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 text-white shadow-md">
                      <GraduationCap className="h-7 w-7" />
                    </div>
                    <div>
                      <h2 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-primary-700 dark:text-primary-300">
                        {reportCardData.academy?.name || "ACADEMY MANAGER"}
                      </h2>
                      <p className="text-xs uppercase tracking-wider font-semibold text-slate-500">
                        Official Academic Evaluation Report
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right text-xs text-slate-500">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                      Session {reportCardData.exam?.sessionLabel || reportCardData.exam?.session_label || "2026 - 2027"}
                    </span>
                    <span>Date of Issue: {formatDate(new Date().toISOString().split("T")[0])}</span>
                  </div>
                </div>

                {/* Student Info Block */}
                <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-slate-50 p-4 border border-slate-200/80 dark:bg-slate-900/60 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-400 block font-medium">Student Name:</span>
                    <strong className="text-slate-900 dark:text-slate-100 text-sm font-heading">
                      {reportCardData.student?.name}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Roll Number:</span>
                    <strong className="text-slate-900 dark:text-slate-100 font-mono text-sm">
                      {reportCardData.student?.rollNo || reportCardData.student?.roll_no}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Father Name:</span>
                    <strong className="text-slate-900 dark:text-slate-100 font-medium">
                      {reportCardData.student?.fatherName || reportCardData.student?.father_name || "-"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Class / Batch:</span>
                    <strong className="text-slate-900 dark:text-slate-100 font-medium">
                      {reportCardData.student?.className || reportCardData.student?.class_name || "-"}
                    </strong>
                  </div>
                </div>

                {/* Subject Assessment Table */}
                <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-3 px-4">Subject</th>
                        <th className="py-3 px-4 text-center">Max Marks</th>
                        <th className="py-3 px-4 text-center">Obtained</th>
                        <th className="py-3 px-4 text-center">Percentage</th>
                        <th className="py-3 px-4 text-center">Grade</th>
                        <th className="py-3 px-4 text-right">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(reportCardData.subjects || []).map((item, idx) => (
                        <tr key={`subject-row-${item.subjectId || item.subject_id || idx}-${idx}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40">
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                            {item.subjectName || item.subject_name || "Subject"}
                          </td>
                          <td className="py-3 px-4 text-center text-slate-500 font-medium">
                            {item.totalMarks || item.total_marks || "-"}
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-slate-900 dark:text-slate-100">
                            {item.isAbsent || item.is_absent ? "ABS" : item.marksObtained !== null ? item.marksObtained : "-"}
                          </td>
                          <td className="py-3 px-4 text-center font-semibold text-slate-700 dark:text-slate-300">
                            {item.percentage !== undefined ? `${item.percentage}%` : "-"}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Badge variant={getGradeBadgeVariant(item.grade || "F")} className="text-[11px] font-bold">
                              {item.grade || "-"}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right text-xs">
                            <span className={cn("font-medium", (item.isPassed || item.is_passed) ? "text-emerald-600" : "text-rose-600")}>
                              {(item.isPassed || item.is_passed) ? "Passed" : "Retake Required"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Grand Summary Metrics Banner */}
                <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-2xl bg-emerald-50/70 p-4 border border-emerald-200/80 dark:bg-emerald-950/20 dark:border-emerald-900/40 text-center">
                  <div className="p-2">
                    <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                      Total Marks
                    </span>
                    <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                      {reportCardData.grandTotal?.totalObtained || reportCardData.grandTotal?.total_obtained || 0} / {reportCardData.grandTotal?.totalMaxMarks || reportCardData.grandTotal?.total_max_marks || 0}
                    </p>
                  </div>
                  <div className="p-2">
                    <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                      Aggregate %
                    </span>
                    <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                      {reportCardData.grandTotal?.percentage || 0}%
                    </p>
                  </div>
                  <div className="p-2">
                    <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                      Overall Grade
                    </span>
                    <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                      {reportCardData.grandTotal?.grade || "-"}
                    </p>
                  </div>
                  <div className="p-2">
                    <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                      Class Position
                    </span>
                    <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                      {reportCardData.grandTotal?.rank ? `${reportCardData.grandTotal.rank}${reportCardData.grandTotal.rank === 1 ? "st" : reportCardData.grandTotal.rank === 2 ? "nd" : reportCardData.grandTotal.rank === 3 ? "rd" : "th"} Rank` : "-"}
                    </p>
                  </div>
                  <div className="p-2 col-span-2 sm:col-span-1">
                    <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                      Attendance Rate
                    </span>
                    <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                      {reportCardData.grandTotal?.attendancePercentage || reportCardData.grandTotal?.attendance_percentage || 0}%
                    </p>
                  </div>
                </div>

                {/* Line Chart: Progress Across Exams */}
                {studentHistory.length > 0 && (
                  <div className="mt-6 rounded-2xl border border-slate-200 p-4 sm:p-5 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <TrendingUp className="h-4 w-4 text-primary-600" />
                          <span>Academic Progress Trajectory Across Assessments</span>
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          Historical trend across diagnostic, monthly quizzes, and term evaluations.
                        </p>
                      </div>
                    </div>

                    <div className="h-44 w-full">
                      {isMounted && (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={studentHistory} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                            <XAxis dataKey="exam" tick={{ fontSize: 11 }} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                            <Tooltip
                              formatter={(val) => [`${val}%`, "Score"]}
                              contentStyle={{
                                borderRadius: "10px",
                                backgroundColor: "#1e293b",
                                border: "none",
                                color: "#fff",
                                fontSize: "11px",
                              }}
                            />
                            <Line
                              type="monotone"
                              dataKey="percentage"
                              stroke="#4F46E5"
                              strokeWidth={3}
                              dot={{ fill: "#4F46E5", r: 4 }}
                              activeDot={{ r: 6 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                )}

                {/* Teacher Remarks Textarea & Save */}
                <div className="mt-6">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Faculty Remarks &amp; Guidance
                    </label>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleSaveRemark}
                      disabled={isSavingRemark}
                      isLoading={isSavingRemark}
                      leftIcon={Save}
                      className="text-xs text-primary-600 hover:text-primary-700 font-semibold"
                    >
                      Save Remarks
                    </Button>
                  </div>
                  <textarea
                    rows={2}
                    value={teacherRemarks}
                    onChange={(e) => setTeacherRemarks(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                    placeholder="Enter teacher comments..."
                  />
                </div>

                {/* Signatures & Seal Lines */}
                <div className="mt-10 grid grid-cols-2 gap-8 pt-8 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <div className="text-center">
                    <div className="mx-auto w-44 border-b-2 border-slate-400 mb-2" />
                    <span className="font-bold text-slate-800 dark:text-slate-200">Class Faculty Signature</span>
                    <p className="text-[10px] text-slate-400">Head of Subject Department</p>
                  </div>
                  <div className="text-center">
                    <div className="mx-auto w-44 border-b-2 border-slate-400 mb-2" />
                    <span className="font-bold text-slate-800 dark:text-slate-200">Principal / Director</span>
                    <p className="text-[10px] text-slate-400">Official Academy Seal Stamp</p>
                  </div>
                </div>
              </Card>
            </div>
          )}
        </motion.div>
      )}

      {/* ============================================================ */}
      {/* 4. MODAL: CREATE EXAM                                        */}
      {/* ============================================================ */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Schedule New Examination"
        className="max-w-md"
      >
        <form onSubmit={handleCreateExam} className="space-y-3.5 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Exam Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. November Monthly Assessment"
              value={newExamForm.name}
              onChange={(e) => setNewExamForm({ ...newExamForm, name: e.target.value })}
              className={cn(
                "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100",
                createErrors.name && "border-rose-500"
              )}
            />
            {createErrors.name && (
              <p className="mt-1 text-xs text-rose-500">{createErrors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Class Batch <span className="text-rose-500">*</span>
              </label>
              <select
                value={newExamForm.classId}
                onChange={(e) => setNewExamForm({ ...newExamForm, classId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                {classesList.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} {cls.section ? `(${cls.section})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Exam Type
              </label>
              <select
                value={newExamForm.examType}
                onChange={(e) => setNewExamForm({ ...newExamForm, examType: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 capitalize"
              >
                <option value="monthly">Monthly</option>
                <option value="mid_term">Mid Term</option>
                <option value="final_term">Final Term</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Subject <span className="text-rose-500">*</span>
              </label>
              {academySubjects.length > 0 ? (
                <select
                  value={newExamForm.subjectId}
                  onChange={(e) => setNewExamForm({ ...newExamForm, subjectId: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                >
                  {academySubjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="e.g. Mathematics"
                  value={newExamForm.newSubjectName}
                  onChange={(e) => setNewExamForm({ ...newExamForm, newSubjectName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Exam Date
              </label>
              <input
                type="date"
                value={newExamForm.startDate}
                onChange={(e) => setNewExamForm({ ...newExamForm, startDate: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Total Marks <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                value={newExamForm.totalMarks}
                onChange={(e) => setNewExamForm({ ...newExamForm, totalMarks: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Passing Cut Marks
              </label>
              <input
                type="number"
                value={newExamForm.passingMarks}
                onChange={(e) => setNewExamForm({ ...newExamForm, passingMarks: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmittingExam}
            >
              {isSubmittingExam ? "Scheduling..." : "Schedule Exam"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================ */}
      {/* 5. MODAL: DELETE EXAM CONFIRMATION                           */}
      {/* ============================================================ */}
      <Modal
        isOpen={Boolean(examToDelete)}
        onClose={() => !isDeletingExam && setExamToDelete(null)}
        title="Delete Examination"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <div className="flex items-start gap-3 rounded-xl bg-rose-50 p-4 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-900/40">
            <div className="rounded-lg bg-rose-100 p-2 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400 shrink-0">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                Are you sure you want to delete this exam?
              </h4>
              <p className="mt-1 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                You are about to delete <strong>{examToDelete?.name}</strong>. All recorded marks, subject scores, and student results for this examination will be permanently removed.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExamToDelete(null)}
              disabled={isDeletingExam}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={confirmDeleteExam}
              isLoading={isDeletingExam}
              disabled={isDeletingExam}
              leftIcon={Trash2}
            >
              Delete Exam
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
