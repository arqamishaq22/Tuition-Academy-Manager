"use client";

import { useState, useMemo, useRef, useSyncExternalStore, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  Edit,
  GraduationCap,
  Medal,
  MessageCircle,
  Plus,
  Printer,
  Trophy,
  AlertCircle,
  TrendingUp,
  FileText,
  Loader2,
  Trash2,
  Send,
  RefreshCw,
  Save,
  Lock,
  ShieldAlert,
  X,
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
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { cn, calculateGrade, getGradeBadgeVariant, formatDate } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { examService } from "@/services/examService";
import { classService } from "@/services/classService";
import { ApiError } from "@/lib/api";

const GRADE_COLORS = {
  "A+": "#10B981",
  A: "#059669",
  B: "#6366F1",
  C: "#F59E0B",
  D: "#D97706",
  F: "#F43F5E",
};

const emptySubscribe = () => () => {};

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getRankSuffix(rank) {
  const n = Number(rank);
  if (!n) return "";
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

export default function ResultsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const isParent = user?.role === "parent";
  const isOwner = user?.role === "owner";
  const isTeacher = user?.role === "teacher";
  const canManageReports = user?.role === "owner" || user?.role === "staff";
  const canAccessExams =
    user?.role === "owner" || user?.role === "staff" || user?.role === "teacher";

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

  // Redirect parents strictly to /parent so they never hit generic /exams endpoints
  useEffect(() => {
    if (!authLoading && isParent) {
      router.replace("/parent");
    }
  }, [authLoading, isParent, router]);

  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  // Tabs: "exams" | "enter-marks" | "report-cards"
  const [tabState, setTabState] = useState("exams");
  const activeTab = !canManageReports && tabState === "report-cards" ? "exams" : tabState;
  const setActiveTab = setTabState;

  // Filters on Exams list
  const [filterClassId, setFilterClassId] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterExamType, setFilterExamType] = useState("all");

  // Global Lists
  const [classesList, setClassesList] = useState([]);
  const [academySubjects, setAcademySubjects] = useState([]);
  const [examsList, setExamsList] = useState([]);
  const [isLoadingExams, setIsLoadingExams] = useState(true);
  const [examsError, setExamsError] = useState(null);
  const [examsErrorStatus, setExamsErrorStatus] = useState(null);

  // Tab 1: Selected Exam Analytics & Full Results Table
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [examDetails, setExamDetails] = useState(null);
  const [examResultsData, setExamResultsData] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // Create Exam Modal
  const createLockRef = useRef(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);
  const [newSubjectNameInput, setNewSubjectNameInput] = useState("");
  const [isCreatingSubject, setIsCreatingSubject] = useState(false);
  const [newExamForm, setNewExamForm] = useState({
    name: "",
    classId: "",
    examType: "monthly",
    startDate: new Date().toISOString().split("T")[0],
    sessionLabel: "2026-27",
    subjects: [{ subjectId: "", totalMarks: 50, passingMarks: 20 }],
  });
  const [createErrors, setCreateErrors] = useState({});
  const [createGeneralError, setCreateGeneralError] = useState("");

  // Delete & Publish Locks
  const [examToDelete, setExamToDelete] = useState(null);
  const [isDeletingExam, setIsDeletingExam] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const publishLockRef = useRef(false);

  // Tab 2: Enter Marks
  const marksLockRef = useRef(false);
  const [marksExamId, setMarksExamId] = useState(null);
  const [marksExamDetails, setMarksExamDetails] = useState(null);
  const [marksSubjectId, setMarksSubjectId] = useState(null);
  const [scoreSheet, setScoreSheet] = useState(null);
  const [scoreSheetError, setScoreSheetError] = useState("");
  const [isLoadingScoreSheet, setIsLoadingScoreSheet] = useState(false);
  const [draftMarks, setDraftMarks] = useState({});
  const [draftAbsent, setDraftAbsent] = useState({});
  const [isSavingMarks, setIsSavingMarks] = useState(false);
  const [marksSaveError, setMarksSaveError] = useState("");
  const inputRefs = useRef([]);

  // Tab 3: Report Cards (Owner & Staff only)
  const [reportClassId, setReportClassId] = useState("");
  const [reportStudentId, setReportStudentId] = useState("");
  const [reportExamId, setReportExamId] = useState("");
  const [classStudents, setClassStudents] = useState([]);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [reportCardData, setReportCardData] = useState(null);
  const [reportCardError, setReportCardError] = useState("");
  const [isLoadingReportCard, setIsLoadingReportCard] = useState(false);
  const [studentHistory, setStudentHistory] = useState([]);
  const [teacherRemarks, setTeacherRemarks] = useState("");
  const [isSavingRemark, setIsSavingRemark] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  // 1. Initial Load (only when authorized non-parent role is loaded)
  const loadInitialData = useCallback(async () => {
    if (!canAccessExams) return;
    setIsLoadingExams(true);
    setExamsError(null);
    setExamsErrorStatus(null);
    try {
      const params = { limit: 100 };
      if (filterClassId !== "all") params.classId = Number(filterClassId);
      if (filterStatus !== "all") params.status = filterStatus;
      if (filterExamType !== "all") params.examType = filterExamType;

      const [classesRes, subjectsRes, examsRes] = await Promise.all([
        classService.getClasses({ limit: 100 }),
        classService.getSubjects().catch(() => ({ data: [] })),
        examService.getExams(params),
      ]);

      const fetchedClasses = Array.isArray(classesRes?.data)
        ? classesRes.data
        : classesRes?.data?.classes || [];
      const fetchedSubjects = Array.isArray(subjectsRes?.data) ? subjectsRes.data : [];
      const fetchedExams = Array.isArray(examsRes?.data)
        ? examsRes.data
        : examsRes?.data?.exams || [];

      setClassesList(fetchedClasses);
      setAcademySubjects(fetchedSubjects);
      setExamsList(fetchedExams);

      if (fetchedClasses.length > 0) {
        setNewExamForm((prev) => ({
          ...prev,
          classId: prev.classId || String(fetchedClasses[0].id),
          subjects: prev.subjects.map((sub, i) =>
            i === 0 && !sub.subjectId && fetchedSubjects[0]
              ? { ...sub, subjectId: String(fetchedSubjects[0].id) }
              : sub
          ),
        }));
        setReportClassId((prev) => prev || String(fetchedClasses[0].id));
      }

      if (fetchedExams.length > 0) {
        setSelectedExamId((prev) =>
          prev && fetchedExams.some((e) => String(e.id) === String(prev)) ? prev : fetchedExams[0].id
        );
        setMarksExamId((prev) =>
          prev && fetchedExams.some((e) => String(e.id) === String(prev)) ? prev : fetchedExams[0].id
        );
        setReportExamId((prev) =>
          prev && fetchedExams.some((e) => String(e.id) === String(prev))
            ? prev
            : String(fetchedExams[0].id)
        );
      } else {
        setSelectedExamId(null);
        setExamDetails(null);
        setExamResultsData(null);
      }
    } catch (err) {
      setExamsError(err?.message || "Failed to load examination data.");
      setExamsErrorStatus(err?.status || null);
    } finally {
      setIsLoadingExams(false);
    }
  }, [canAccessExams, filterClassId, filterStatus, filterExamType]);

  useEffect(() => {
    if (!authLoading && canAccessExams) {
      const id = setTimeout(() => {
        loadInitialData();
      }, 0);
      return () => clearTimeout(id);
    }
  }, [authLoading, canAccessExams, loadInitialData]);

  // 2. Load Selected Exam Details + Full Results Table
  const loadExamDetails = useCallback(
    async (examId) => {
      if (!examId || !canAccessExams) return;
      setIsLoadingDetails(true);
      try {
        const [detailRes, resultsRes] = await Promise.all([
          examService.getExamById(examId),
          examService.getResults(examId).catch(() => ({ data: null })),
        ]);
        setExamDetails(detailRes?.data || null);
        setExamResultsData(resultsRes?.data || null);
      } catch (err) {
        showError(err?.message || "Failed to load exam details.");
      } finally {
        setIsLoadingDetails(false);
      }
    },
    [canAccessExams, showError]
  );

  useEffect(() => {
    if (canAccessExams && selectedExamId) {
      const id = setTimeout(() => {
        loadExamDetails(selectedExamId);
      }, 0);
      return () => clearTimeout(id);
    }
  }, [canAccessExams, selectedExamId, loadExamDetails]);

  // 3. Tab 2: Load subjects when marksExamId changes
  useEffect(() => {
    if (!canAccessExams || !marksExamId) return;
    let isCancelled = false;
    examService
      .getExamById(marksExamId)
      .then((res) => {
        if (!isCancelled) {
          setMarksExamDetails(res?.data || null);
          const subs = res?.data?.subjects || [];
          if (subs.length > 0) {
            setMarksSubjectId((prev) => {
              const stillValid = subs.some(
                (s) => String(s.subjectId || s.subject_id) === String(prev)
              );
              return stillValid ? prev : subs[0].subjectId || subs[0].subject_id;
            });
          } else {
            setMarksSubjectId(null);
            setScoreSheet(null);
          }
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setMarksExamDetails(null);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [canAccessExams, marksExamId]);

  const loadScoreSheet = useCallback(
    async (examId, subId) => {
      if (!canAccessExams || !examId || !subId) return;
      setIsLoadingScoreSheet(true);
      setScoreSheetError("");
      setMarksSaveError("");
      try {
        const res = await examService.getScoreSheet(examId, subId);
        const data = res?.data;
        setScoreSheet(data || null);

        // Backend returns `data.students`
        const roster = Array.isArray(data?.students) ? data.students : [];
        const initialMarks = {};
        const initialAbsent = {};
        roster.forEach((r) => {
          initialMarks[r.studentId] =
            r.marksObtained !== null && r.marksObtained !== undefined
              ? String(r.marksObtained)
              : "";
          initialAbsent[r.studentId] = Boolean(r.isAbsent);
        });
        setDraftMarks(initialMarks);
        setDraftAbsent(initialAbsent);
      } catch (err) {
        setScoreSheet(null);
        setScoreSheetError(err?.message || "Failed to load marks score sheet.");
      } finally {
        setIsLoadingScoreSheet(false);
      }
    },
    [canAccessExams]
  );

  useEffect(() => {
    if (canAccessExams && marksExamId && marksSubjectId) {
      const id = setTimeout(() => {
        loadScoreSheet(marksExamId, marksSubjectId);
      }, 0);
      return () => clearTimeout(id);
    }
  }, [canAccessExams, marksExamId, marksSubjectId, loadScoreSheet]);

  // 4. Tab 3: Load Class Students when reportClassId changes (Owner/Staff only)
  useEffect(() => {
    if (!canManageReports || !reportClassId) return;
    let isCancelled = false;
    classService
      .getClassById(reportClassId)
      .then((res) => {
        if (!isCancelled) {
          const stds = res?.data?.students || [];
          setClassStudents(stds);
          if (stds.length > 0) {
            setReportStudentId(String(stds[0].id));
          } else {
            setReportStudentId("");
            setReportCardData(null);
          }
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setClassStudents([]);
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoadingStudents(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [canManageReports, reportClassId]);

  // 5. Tab 3: Load Report Card & Student Published Exam History
  const loadReportCard = useCallback(
    async (examId, studentId) => {
      if (!canManageReports || !examId || !studentId) return;
      setIsLoadingReportCard(true);
      setReportCardError("");
      try {
        const [reportRes, histRes] = await Promise.all([
          examService.getReportCard(examId, studentId),
          examService.getStudentHistory(studentId).catch(() => ({ data: { exams: [] } })),
        ]);

        const rc = reportRes?.data || null;
        setReportCardData(rc);
        setTeacherRemarks(rc?.teacherRemark?.remark || "");

        const rawHist =
          Array.isArray(rc?.progressSeries) && rc.progressSeries.length > 0
            ? rc.progressSeries
            : histRes?.data?.exams || [];

        const formattedHist = rawHist.map((h) => ({
          exam: h.examName || h.name || "Exam",
          percentage: Number(h.percentage || 0),
        }));
        setStudentHistory(
          formattedHist.length > 0
            ? formattedHist
            : rc?.performance
              ? [
                  {
                    exam: rc.exam?.name || "Current Exam",
                    percentage: Number(rc.performance.percentage || 0),
                  },
                ]
              : []
        );
      } catch (err) {
        setReportCardData(null);
        setReportCardError(err?.message || "No report card recorded for this student and exam.");
      } finally {
        setIsLoadingReportCard(false);
      }
    },
    [canManageReports]
  );

  useEffect(() => {
    if (canManageReports && reportExamId && reportStudentId) {
      const id = setTimeout(() => {
        loadReportCard(reportExamId, reportStudentId);
      }, 0);
      return () => clearTimeout(id);
    }
  }, [canManageReports, reportExamId, reportStudentId, loadReportCard]);

  // Computed Analytics for Tab 1 (using exact backend fields)
  const examAnalytics = useMemo(() => {
    if (!examDetails?.summary) {
      return {
        avgPct: 0,
        highest: 0,
        lowest: 0,
        passPct: 0,
        evaluatedStudents: 0,
        totalStudents: 0,
        podium: [],
        gradeDist: ["A+", "A", "B", "C", "D", "F"].map((g) => ({ grade: g, count: 0 })),
      };
    }

    const { summary } = examDetails;
    const rawDist = summary.gradeDistribution || {};
    const gradeDist = ["A+", "A", "B", "C", "D", "F"].map((grade) => ({
      grade,
      count: Number(rawDist[grade] || 0),
    }));

    const podium = (summary.topStudents || []).map((s) => ({
      student: { id: s.studentId, name: s.studentName, rollNumber: s.rollNo },
      obtainedMarks: s.obtainedMarks ?? 0,
      totalMarks: s.totalMarks ?? 0,
      pct: Number(s.percentage || 0),
      grade: s.grade || calculateGrade(Number(s.percentage || 0)),
      position: s.position,
    }));

    return {
      avgPct: Number(summary.average || 0),
      highest: Number(summary.highest || 0),
      lowest: Number(summary.lowest || 0),
      passPct: Number(summary.passPercentage || 0),
      evaluatedStudents: Number(summary.evaluatedStudents || 0),
      totalStudents: Number(summary.totalStudentsInClass || 0),
      podium,
      gradeDist,
    };
  }, [examDetails]);

  const currentSubjectMeta = scoreSheet?.subject || null;
  const maxSubjectMarks = currentSubjectMeta?.totalMarks ?? 100;
  const passingSubjectMarks = currentSubjectMeta?.passingMarks ?? 40;
  const isMarksExamPublished =
    (scoreSheet?.exam?.status || marksExamDetails?.exam?.status) === "published";
  const marksRoster = useMemo(
    () => (Array.isArray(scoreSheet?.students) ? scoreSheet.students : []),
    [scoreSheet]
  );

  // Mark Input Handlers
  const handleMarkChange = (studentId, val) => {
    if (isMarksExamPublished) return;
    if (val === "") {
      setDraftMarks((prev) => ({ ...prev, [studentId]: "" }));
      return;
    }
    const num = Number(val);
    if (!Number.isNaN(num)) {
      if (num < 0 || num > maxSubjectMarks) return;
      setDraftMarks((prev) => ({ ...prev, [studentId]: String(num) }));
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const nextInput = inputRefs.current[index + 1];
      if (nextInput) nextInput.focus();
    }
  };

  // Save Marks (with synchronous lock)
  const handleSaveMarks = async () => {
    if (
      marksLockRef.current ||
      isSavingMarks ||
      !marksExamId ||
      !marksSubjectId ||
      marksRoster.length === 0 ||
      isMarksExamPublished
    ) {
      return;
    }

    // Validate every non-absent row has a value before hitting API (or warn clearly)
    const records = marksRoster.map((r) => {
      const isAbsent = Boolean(draftAbsent[r.studentId]);
      const val = draftMarks[r.studentId];
      return {
        studentId: Number(r.studentId),
        marksObtained: isAbsent ? null : val !== "" && val !== undefined ? Number(val) : null,
        isAbsent,
      };
    });

    const enteredRecords = records.filter((r) => r.isAbsent || r.marksObtained !== null);
    if (enteredRecords.length === 0) {
      setMarksSaveError("Enter marks for at least one student (or mark absent) before saving.");
      return;
    }

    marksLockRef.current = true;
    setIsSavingMarks(true);
    setMarksSaveError("");
    try {
      await examService.saveMarks(marksExamId, {
        subjectId: Number(marksSubjectId),
        records: enteredRecords,
      });

      showSuccess("Marks Saved", `Recorded marks for ${scoreSheet?.subject?.subjectName || "Subject"}.`);
      await Promise.all([
        loadScoreSheet(marksExamId, marksSubjectId),
        loadInitialData(),
        String(selectedExamId) === String(marksExamId)
          ? loadExamDetails(marksExamId)
          : Promise.resolve(),
      ]);
    } catch (err) {
      const msg = err?.message || "Failed to save marks.";
      setMarksSaveError(msg);
      showError(msg);
    } finally {
      marksLockRef.current = false;
      setIsSavingMarks(false);
    }
  };

  // Publish / Unpublish Exam (Owner/Staff/Teacher can publish; strictly Owner can unpublish)
  const handleTogglePublish = async (examId, currentStatus) => {
    if (publishLockRef.current || isPublishing || !examId) return;
    if (currentStatus === "published" && !isOwner) return;

    publishLockRef.current = true;
    setIsPublishing(true);
    try {
      if (currentStatus === "published") {
        await examService.unpublishExam(examId);
        showInfo("Exam Unpublished", "Result is hidden from parents and marks are unlocked.");
      } else {
        await examService.publishExam(examId);
        showSuccess("Exam Published", "Results and report cards are now visible to parents.");
      }
      await loadInitialData();
      if (selectedExamId) await loadExamDetails(selectedExamId);
      if (String(marksExamId) === String(examId) && marksSubjectId) {
        await loadScoreSheet(examId, marksSubjectId);
      }
    } catch (err) {
      showError(err?.message || "Failed to update exam publication status.");
    } finally {
      publishLockRef.current = false;
      setIsPublishing(false);
    }
  };

  // Delete Exam
  const confirmDeleteExam = async () => {
    if (!examToDelete?.id || isDeletingExam) return;
    setIsDeletingExam(true);
    try {
      await examService.deleteExam(examToDelete.id, true);
      showSuccess("Exam Deleted", "The exam record was permanently removed.");
      setExamToDelete(null);
      setExamDetails(null);
      setExamResultsData(null);
      setSelectedExamId(null);
      await loadInitialData();
    } catch (err) {
      showError(err?.message || "Failed to delete exam.");
    } finally {
      setIsDeletingExam(false);
    }
  };

  // Add Subject Inline inside Create Exam Modal (Owner/Staff only)
  const handleAddAcademySubject = async () => {
    const trimmed = newSubjectNameInput.trim();
    if (!trimmed || isCreatingSubject) return;
    setIsCreatingSubject(true);
    try {
      const res = await classService.createSubject({ name: trimmed });
      const createdSub = res?.data;
      if (createdSub?.id) {
        setAcademySubjects((prev) => [...prev, createdSub]);
        setNewExamForm((prev) => {
          const updatedSubs = [...prev.subjects];
          if (updatedSubs.length > 0 && !updatedSubs[updatedSubs.length - 1].subjectId) {
            updatedSubs[updatedSubs.length - 1].subjectId = String(createdSub.id);
          } else {
            updatedSubs.push({
              subjectId: String(createdSub.id),
              totalMarks: 50,
              passingMarks: 20,
            });
          }
          return { ...prev, subjects: updatedSubs };
        });
        setNewSubjectNameInput("");
        showSuccess("Subject Added", `${trimmed} added to academy subjects.`);
      }
    } catch (err) {
      showError(err?.message || "Failed to create subject.");
    } finally {
      setIsCreatingSubject(false);
    }
  };

  // Create Exam Submit
  const handleCreateExam = async (e) => {
    e.preventDefault();
    if (createLockRef.current || isSubmittingExam) return;

    const errors = {};
    if (!newExamForm.name.trim() || newExamForm.name.trim().length < 2) {
      errors.name = "Exam name must be at least 2 characters";
    }
    if (!newExamForm.classId) errors.classId = "Please select a class";
    if (!newExamForm.startDate) errors.startDate = "Exam start date is required";

    const invalidSubject = newExamForm.subjects.some(
      (s) =>
        !s.subjectId ||
        Number(s.totalMarks) <= 0 ||
        Number(s.passingMarks) <= 0 ||
        Number(s.passingMarks) > Number(s.totalMarks)
    );
    if (invalidSubject || newExamForm.subjects.length === 0) {
      errors.subjects =
        "Each subject row must have a subject selected and 0 < Passing <= Total Marks.";
    }
    const subIds = newExamForm.subjects.map((s) => String(s.subjectId));
    if (new Set(subIds).size !== subIds.length) {
      errors.subjects = "Duplicate subjects are not allowed in the same exam.";
    }

    if (Object.keys(errors).length > 0) {
      setCreateErrors(errors);
      return;
    }

    createLockRef.current = true;
    setIsSubmittingExam(true);
    setCreateErrors({});
    setCreateGeneralError("");
    try {
      const payload = {
        classId: Number(newExamForm.classId),
        name: newExamForm.name.trim(),
        examType: newExamForm.examType,
        startDate: newExamForm.startDate,
        sessionLabel: newExamForm.sessionLabel.trim() || "2026-27",
        subjects: newExamForm.subjects.map((s) => ({
          subjectId: Number(s.subjectId),
          totalMarks: Number(s.totalMarks),
          passingMarks: Number(s.passingMarks),
        })),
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
        subjects: [
          {
            subjectId: academySubjects[0]?.id ? String(academySubjects[0].id) : "",
            totalMarks: 50,
            passingMarks: 20,
          },
        ],
      });
      await loadInitialData();
      if (res?.data?.id) {
        setSelectedExamId(res.data.id);
      }
    } catch (err) {
      if (err instanceof ApiError && Array.isArray(err.fieldErrors)) {
        const mapped = {};
        err.fieldErrors.forEach((fe) => {
          if (fe.field) mapped[fe.field] = fe.message;
        });
        setCreateErrors(mapped);
      }
      const msg = err?.message || "Failed to schedule examination.";
      setCreateGeneralError(msg);
      showError(msg);
    } finally {
      createLockRef.current = false;
      setIsSubmittingExam(false);
    }
  };

  // Save Teacher Remark
  const handleSaveRemark = async () => {
    if (!reportExamId || !reportStudentId || !teacherRemarks.trim() || isSavingRemark) return;
    setIsSavingRemark(true);
    try {
      await examService.updateRemark(reportExamId, reportStudentId, teacherRemarks.trim());
      showSuccess("Remarks Saved", "Teacher remarks updated on the report card.");
    } catch (err) {
      showError(err?.message || "Failed to update teacher remarks.");
    } finally {
      setIsSavingRemark(false);
    }
  };

  // Export Results CSV
  const handleExportCsv = async (targetExamId = null) => {
    const idToExport = targetExamId || selectedExamId || reportExamId;
    if (!idToExport || isExportingCsv) return;
    setIsExportingCsv(true);
    try {
      await examService.exportResults(idToExport);
      showSuccess("Export Completed", "Class result sheet CSV downloaded.");
    } catch (err) {
      showError(err?.message || "Failed to export results CSV.");
    } finally {
      setIsExportingCsv(false);
    }
  };

  // Printable Report Card
  const handlePrintReportCard = () => {
    if (!reportCardData?.student) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      window.print();
      return;
    }

    const { academy, student, exam, subjects, performance, attendance } = reportCardData;

    const rowsHtml = (subjects || [])
      .map(
        (s) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 600;">${escapeHtml(s.subjectName || "Subject")}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center;">${escapeHtml(s.totalMarks ?? "-")}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center; font-weight: bold;">${s.isAbsent ? "ABS" : s.marksObtained !== null && s.marksObtained !== undefined ? escapeHtml(s.marksObtained) : "-"}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center;">${s.percentage !== undefined ? `${escapeHtml(s.percentage)}%` : "-"}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center; font-weight: bold;">${escapeHtml(s.grade || "-")}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: center;">${s.isPassed ? "Pass" : "Fail"}</td>
      </tr>
    `
      )
      .join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Report Card - ${escapeHtml(student.name)}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 20px; background: #fff; }
            .report-card { border: 2px solid #4338ca; border-radius: 12px; padding: 24px; max-width: 780px; margin: auto; }
            .header { text-align: center; border-bottom: 2px solid #e0e7ff; padding-bottom: 14px; margin-bottom: 18px; }
            .logo-title { font-size: 24px; font-weight: 800; color: #3730a3; }
            .sub-title { font-size: 13px; color: #64748b; font-weight: 600; text-transform: uppercase; margin-top: 4px; }
            .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; font-size: 13px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
            th { background: #eef2ff; color: #3730a3; padding: 10px 12px; text-align: left; font-size: 12px; text-transform: uppercase; }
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
              <div class="logo-title">${escapeHtml(academy?.name || "ACADEMY MANAGER")}</div>
              <div class="sub-title">${escapeHtml(exam?.name || "Academic Evaluation")} • Session ${escapeHtml(exam?.sessionLabel || "2026-27")}</div>
            </div>
            <div class="meta-grid">
              <div><span>Student Name:</span> <strong>${escapeHtml(student.name)}</strong></div>
              <div><span>Roll Number:</span> <strong>${escapeHtml(student.rollNo)}</strong></div>
              <div><span>Father Name:</span> <strong>${escapeHtml(student.fatherName || "-")}</strong></div>
              <div><span>Class / Batch:</span> <strong>${escapeHtml(student.className || "-")}</strong></div>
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
              <tbody>${rowsHtml}</tbody>
            </table>
            <div class="summary-box">
              <div class="summary-item"><div class="label">Grand Total</div><div class="val">${escapeHtml(performance?.obtainedMarks ?? 0)} / ${escapeHtml(performance?.totalMarks ?? 0)}</div></div>
              <div class="summary-item"><div class="label">Aggregate %</div><div class="val">${escapeHtml(performance?.percentage ?? 0)}%</div></div>
              <div class="summary-item"><div class="label">Final Grade</div><div class="val">${escapeHtml(performance?.grade || "-")}</div></div>
              <div class="summary-item"><div class="label">Class Position</div><div class="val">${performance?.position ? `${getRankSuffix(performance.position)} Rank` : "-"}</div></div>
              <div class="summary-item"><div class="label">Attendance</div><div class="val">${escapeHtml(attendance?.attendancePercentage ?? 0)}%</div></div>
            </div>
            <div class="remarks-box">
              <strong>Teacher Remarks:</strong><br />
              <p style="margin-top: 4px; font-style: italic; color: #334155;">&ldquo;${escapeHtml(teacherRemarks || "Satisfactory academic progress.")}&rdquo;</p>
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

  // WhatsApp Result Share
  const handleShareWhatsApp = () => {
    if (!reportCardData?.student) return;
    const { academy, student, performance, attendance } = reportCardData;
    const cleanPhone = (student.parentPhone || "").replace(/[^0-9]/g, "");
    const waPhone = cleanPhone.startsWith("0") ? "92" + cleanPhone.slice(1) : cleanPhone;

    const msg = `Assalam o Alaikum, academic report for ${student.name} (Roll #${student.rollNo}, ${student.className}): Total Marks: ${performance?.obtainedMarks ?? 0}/${performance?.totalMarks ?? 0} (${performance?.percentage ?? 0}%), Grade: ${performance?.grade || "-"}, Class Position: ${performance?.position ?? "-"}, Attendance: ${attendance?.attendancePercentage ?? 0}%. Remarks: "${teacherRemarks || "Satisfactory progress"}". - ${academy?.name || "Academy Manager"}`;
    window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  if (authLoading) {
    return (
      <div className="p-8 text-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary-600" />
      </div>
    );
  }

  if (isParent) {
    return (
      <Card className="p-10 text-center space-y-3">
        <ShieldAlert className="h-10 w-10 text-indigo-500 mx-auto" />
        <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
          Redirecting to Parent Portal
        </h3>
        <p className="text-xs text-slate-500">
          Parents view published child results and report cards from the Parent Portal.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6 pb-24 md:pb-16">
      {/* 1. Header & Tabs */}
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
            Schedule exams, record marks, publish results, export CSV sheets, and generate report cards.
          </p>
        </div>

        <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800 self-start sm:self-auto">
          {[
            { id: "exams", label: "Exams & Results", icon: BookOpen },
            { id: "enter-marks", label: "Enter Marks", icon: Edit },
            ...(canManageReports
              ? [{ id: "report-cards", label: "Report Cards", icon: Award }]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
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

      {/* TAB 1: EXAMS & RESULTS */}
      {activeTab === "exams" && (
        <div className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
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
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="all">All Statuses</option>
                <option value="upcoming">Upcoming</option>
                <option value="marks_pending">Marks Pending</option>
                <option value="published">Published</option>
              </select>

              <select
                value={filterExamType}
                onChange={(e) => setFilterExamType(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="all">All Types</option>
                <option value="monthly">Monthly</option>
                <option value="mid_term">Mid Term</option>
                <option value="final_term">Final Term</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadInitialData}
                disabled={isLoadingExams}
                isLoading={isLoadingExams}
                leftIcon={RefreshCw}
                className="text-xs font-semibold"
              >
                Refresh
              </Button>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setCreateErrors({});
                  setCreateGeneralError("");
                  setIsCreateModalOpen(true);
                }}
                leftIcon={Plus}
                className="text-xs font-semibold shadow-sm"
              >
                Create Exam
              </Button>
            </div>
          </div>

          {isLoadingExams ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-36 rounded-2xl border border-slate-200 bg-slate-100 animate-pulse dark:border-slate-800 dark:bg-slate-900"
                />
              ))}
            </div>
          ) : examsError ? (
            examsErrorStatus === 403 ? (
              <AccessDeniedCard
                message={examsError || "You do not have permission to view examinations."}
              />
            ) : (
              <Card className="p-8 text-center border-rose-200 dark:border-rose-900/50 space-y-3">
                <AlertCircle className="h-8 w-8 text-rose-500 mx-auto" />
                <p className="text-sm font-semibold text-rose-600">{examsError}</p>
                <Button variant="outline" size="sm" onClick={loadInitialData}>
                  Try Again
                </Button>
              </Card>
            )
          ) : examsList.length === 0 ? (
            <Card className="p-12 text-center border-dashed">
              <BookOpen className="h-10 w-10 text-slate-400 mx-auto mb-3" />
              <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                No Examinations Found
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Schedule an assessment or adjust your class/status filters.
              </p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setIsCreateModalOpen(true)}
                leftIcon={Plus}
                className="mt-4"
              >
                Schedule Exam
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {examsList.map((exam) => {
                const isSelected = String(exam.id) === String(selectedExamId);
                const subCount = exam.subjectsCount ?? 1;
                const status = exam.status || "upcoming";
                const pct = exam.marksProgress?.percentage ?? 0;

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
                        {subCount} {subCount === 1 ? "Subject" : "Subjects"} · {pct}% Marks
                      </span>
                      <Badge
                        variant={
                          status === "published"
                            ? "success"
                            : status === "marks_pending"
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
                      {exam.className} {exam.classSection ? `(${exam.classSection})` : ""}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>{formatDate(exam.startDate)}</span>
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 capitalize">
                        {exam.sessionLabel || exam.examType || "Session"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Selected Exam Performance Summary & Full Class Result Sheet */}
          {examDetails && (
            <Card className="p-5 sm:p-6 space-y-6 border border-slate-200 dark:border-slate-800">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-heading text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
                      {examDetails.exam?.name} — Results &amp; Analytics
                    </h3>
                    <Badge
                      variant={examDetails.exam?.status === "published" ? "success" : "neutral"}
                      className="text-xs capitalize shrink-0"
                    >
                      {(examDetails.exam?.status || "upcoming").replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {examDetails.exam?.className} • Conducted on{" "}
                    {formatDate(examDetails.exam?.startDate)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleExportCsv(examDetails.exam?.id)}
                    isLoading={isExportingCsv}
                    disabled={isExportingCsv}
                    leftIcon={Download}
                    className="text-xs font-semibold"
                  >
                    Export CSV
                  </Button>

                  {examDetails.exam?.status !== "published" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        handleTogglePublish(examDetails.exam?.id, examDetails.exam?.status)
                      }
                      disabled={isPublishing}
                      isLoading={isPublishing}
                      leftIcon={Send}
                      className="text-xs font-semibold"
                    >
                      Publish Result
                    </Button>
                  ) : (
                    isOwner && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          handleTogglePublish(examDetails.exam?.id, examDetails.exam?.status)
                        }
                        disabled={isPublishing}
                        isLoading={isPublishing}
                        leftIcon={Lock}
                        className="text-xs font-semibold"
                      >
                        Unpublish Result
                      </Button>
                    )
                  )}

                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setMarksExamId(examDetails.exam?.id);
                      setActiveTab("enter-marks");
                    }}
                    leftIcon={Edit}
                    className="text-xs font-semibold"
                  >
                    Enter / Edit Marks
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setExamToDelete(examDetails.exam)}
                    leftIcon={Trash2}
                    className="text-xs font-semibold text-rose-600 border-rose-200 hover:bg-rose-50"
                  >
                    Delete Exam
                  </Button>
                </div>
              </div>

              {isLoadingDetails ? (
                <div className="py-8 text-center text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary-600" />
                </div>
              ) : (
                <>
                  {!isTeacher ? (
                    <>
                      {/* 4 Stat KPI Cards (percentages come straight from backend) */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                            Class Average
                          </span>
                          <div className="mt-1 text-2xl font-bold text-primary-600 dark:text-primary-400">
                            {examAnalytics.avgPct}%
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Mean class aggregate
                          </p>
                        </div>

                        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                            Highest Score
                          </span>
                          <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                            {examAnalytics.highest}%
                          </div>
                          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                            Top student percentage
                          </p>
                        </div>

                        <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                            Lowest Score
                          </span>
                          <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">
                            {examAnalytics.lowest}%
                          </div>
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                            Needs remedial support
                          </p>
                        </div>

                        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                          <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider">
                            Pass Percentage
                          </span>
                          <div className="mt-1 text-2xl font-bold text-indigo-700 dark:text-indigo-300">
                            {examAnalytics.passPct}%
                          </div>
                          <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-0.5">
                            {examAnalytics.evaluatedStudents} of {examAnalytics.totalStudents}{" "}
                            students assessed
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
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
                                    {
                                      color:
                                        "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
                                      icon: Trophy,
                                    },
                                    {
                                      color:
                                        "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
                                      icon: Medal,
                                    },
                                    {
                                      color:
                                        "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400",
                                      icon: Medal,
                                    },
                                  ];
                                  const m = medals[idx] || medals[2];
                                  const MedalIcon = m.icon;

                                  return (
                                    <div
                                      key={pod.student.id}
                                      className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900/60"
                                    >
                                      <div className="flex items-center gap-3">
                                        <div
                                          className={cn(
                                            "flex h-8 w-8 items-center justify-center rounded-lg font-bold text-xs shrink-0",
                                            m.color
                                          )}
                                        >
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
                                          {pod.obtainedMarks}/{pod.totalMarks}
                                        </span>
                                        <Badge variant="success" className="text-[10px] ml-2">
                                          {pod.pct}% ({pod.grade})
                                        </Badge>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Teacher Assigned Subjects Card */
                    <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800 bg-amber-500/[0.03]">
                      <div className="mb-4">
                        <h4 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <BookOpen className="h-5 w-5 text-amber-500" />
                          <span>Your Assigned Subjects in this Examination</span>
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          You can enter and review student marks only for the subjects assigned to
                          you.
                        </p>
                      </div>

                      {(examDetails.subjects || []).length === 0 ? (
                        <p className="text-xs text-slate-400">
                          No subjects in this exam are assigned to you.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {examDetails.subjects.map((sub) => (
                            <div
                              key={sub.subjectId}
                              className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-slate-900 flex items-center justify-between"
                            >
                              <div>
                                <h5 className="font-bold text-sm text-slate-900 dark:text-white">
                                  {sub.subjectName}
                                </h5>
                                <p className="text-xs text-slate-400 mt-0.5">
                                  Total: {sub.totalMarks} • Pass: {sub.passingMarks}
                                </p>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setMarksExamId(examDetails.exam?.id);
                                  setMarksSubjectId(sub.subjectId);
                                  setActiveTab("enter-marks");
                                }}
                                className="text-xs font-semibold"
                              >
                                Enter Marks
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Full Class Result Sheet Table (from GET /exams/:id/results) */}
                  {examResultsData && Array.isArray(examResultsData.results) && (
                    <div className="space-y-3 pt-2">
                      <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                        Class Result Sheet ({examResultsData.results.length} Students)
                      </h4>
                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="py-2.5 px-3 font-bold">Roll #</th>
                              <th className="py-2.5 px-3 font-bold">Student</th>
                              {(examResultsData.subjects || []).map((s) => (
                                <th key={s.examSubjectId} className="py-2.5 px-3 font-bold text-center">
                                  {s.subjectName} ({s.totalMarks})
                                </th>
                              ))}
                              {!isTeacher && (
                                <>
                                  <th className="py-2.5 px-3 font-bold text-center">Total</th>
                                  <th className="py-2.5 px-3 font-bold text-center">%</th>
                                  <th className="py-2.5 px-3 font-bold text-center">Grade</th>
                                  <th className="py-2.5 px-3 font-bold text-center">Rank</th>
                                  <th className="py-2.5 px-3 font-bold text-right">Action</th>
                                </>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {examResultsData.results.map((st) => (
                              <tr key={st.studentId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                <td className="py-2.5 px-3 font-mono font-bold text-slate-500">
                                  {st.rollNo}
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                                  {st.studentName}
                                </td>
                                {(examResultsData.subjects || []).map((sub) => {
                                  const match = (st.subjects || []).find(
                                    (m) => m.examSubjectId === sub.examSubjectId
                                  );
                                  return (
                                    <td key={sub.examSubjectId} className="py-2.5 px-3 text-center font-mono">
                                      {!match || (match.marksObtained === null && !match.isAbsent)
                                        ? "—"
                                        : match.isAbsent
                                          ? "ABS"
                                          : match.marksObtained}
                                    </td>
                                  );
                                })}
                                {!isTeacher && (
                                  <>
                                    <td className="py-2.5 px-3 text-center font-mono font-bold">
                                      {st.totalObtained}/{st.totalMarks}
                                    </td>
                                    <td className="py-2.5 px-3 text-center font-mono font-bold">
                                      {st.percentage}%
                                    </td>
                                    <td className="py-2.5 px-3 text-center">
                                      <Badge variant={getGradeBadgeVariant(st.grade)} className="text-[10px]">
                                        {st.grade}
                                      </Badge>
                                    </td>
                                    <td className="py-2.5 px-3 text-center font-mono font-bold text-primary-600">
                                      {st.position ? getRankSuffix(st.position) : "—"}
                                    </td>
                                    <td className="py-2.5 px-3 text-right">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                          setReportClassId(String(examResultsData.exam.classId));
                                          setReportExamId(String(examResultsData.exam.id));
                                          setReportStudentId(String(st.studentId));
                                          setActiveTab("report-cards");
                                        }}
                                        className="h-7 text-[11px]"
                                      >
                                        Report Card
                                      </Button>
                                    </td>
                                  </>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: ENTER MARKS */}
      {activeTab === "enter-marks" && (
        <div className="space-y-6">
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
                        {ex.name} ({ex.className})
                      </option>
                    ))}
                  </select>
                </div>

                {marksExamDetails?.subjects && marksExamDetails.subjects.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Subject
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {marksExamDetails.subjects.map((sub) => {
                        const sId = sub.subjectId;
                        const isSelected = String(marksSubjectId) === String(sId);
                        return (
                          <button
                            key={sId}
                            type="button"
                            onClick={() => setMarksSubjectId(sId)}
                            className={cn(
                              "px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all border flex items-center gap-1.5 cursor-pointer min-h-[44px]",
                              isSelected
                                ? "bg-amber-500 text-white border-amber-600 shadow-sm"
                                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                            )}
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>{sub.subjectName}</span>
                            <span className="text-[11px] opacity-75">({sub.totalMarks}m)</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {currentSubjectMeta && (
                  <div className="flex items-center gap-2 pt-2 sm:pt-4 flex-wrap">
                    <Badge variant="neutral" className="text-xs">
                      Max Marks: {maxSubjectMarks}
                    </Badge>
                    <Badge variant="neutral" className="text-xs">
                      Pass Cut: {passingSubjectMarks}
                    </Badge>
                  </div>
                )}
              </div>

              <div className="w-full lg:w-64">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  <span>Entry Progress</span>
                  <span className="text-primary-600 dark:text-primary-400">
                    {scoreSheet?.progress?.entered || 0} of {scoreSheet?.progress?.total || 0} Students
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    style={{ width: `${scoreSheet?.progress?.percentage || 0}%` }}
                    className="h-full rounded-full bg-primary-600 transition-all"
                  />
                </div>
              </div>
            </div>
          </Card>

          {isMarksExamPublished && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  This exam is <strong>published</strong>. Unpublish it first before editing marks.
                </span>
              </div>
              {isOwner && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={isPublishing}
                  onClick={() => handleTogglePublish(marksExamId, "published")}
                >
                  Unpublish
                </Button>
              )}
            </div>
          )}

          {marksSaveError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {marksSaveError}
            </div>
          )}

          <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
            <div className="p-4 sm:p-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 gap-3 flex-wrap">
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                  Student Marks Entry Sheet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Press Enter to jump to the next row.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!isMarksExamPublished && marksExamId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleTogglePublish(marksExamId, scoreSheet?.exam?.status)}
                    disabled={isPublishing || (scoreSheet?.progress?.percentage ?? 0) < 100}
                    isLoading={isPublishing}
                    leftIcon={Send}
                  >
                    Publish Exam
                  </Button>
                )}

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleSaveMarks}
                  disabled={
                    isSavingMarks ||
                    isLoadingScoreSheet ||
                    isMarksExamPublished ||
                    marksRoster.length === 0
                  }
                  isLoading={isSavingMarks}
                  leftIcon={CheckCircle2}
                >
                  Save Marks
                </Button>
              </div>
            </div>

            {isLoadingScoreSheet ? (
              <div className="p-8 text-center text-slate-400">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-primary-600" />
                <p className="text-xs">Loading student score sheet...</p>
              </div>
            ) : scoreSheetError ? (
              <div className="p-8 text-center text-xs text-rose-600 space-y-2">
                <p>{scoreSheetError}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => loadScoreSheet(marksExamId, marksSubjectId)}
                >
                  Retry
                </Button>
              </div>
            ) : marksRoster.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No active students or accessible subject found for this selection.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Roll No</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead className="w-24 text-center">Absent</TableHead>
                    <TableHead className="w-40 text-center">
                      Marks (/{maxSubjectMarks})
                    </TableHead>
                    <TableHead className="w-28 text-center">Percentage</TableHead>
                    <TableHead className="w-28 text-center">Grade</TableHead>
                    <TableHead className="w-28 text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {marksRoster.map((std, idx) => {
                    const isAbsent = Boolean(draftAbsent[std.studentId]);
                    const rawVal = draftMarks[std.studentId] ?? "";
                    const numVal = Number(rawVal);
                    const hasValue = !isAbsent && rawVal !== "" && !Number.isNaN(numVal);
                    const pct = hasValue ? Math.round((numVal / maxSubjectMarks) * 100) : null;
                    const grade = isAbsent ? "F" : pct !== null ? calculateGrade(pct) : "-";
                    const isPassed = isAbsent
                      ? false
                      : hasValue
                        ? numVal >= passingSubjectMarks
                        : null;

                    return (
                      <TableRow key={std.studentId}>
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
                              <p className="text-xs text-slate-400">{std.fatherName || "—"}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
                            <input
                              type="checkbox"
                              disabled={isMarksExamPublished}
                              checked={isAbsent}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setDraftAbsent((prev) => ({
                                  ...prev,
                                  [std.studentId]: checked,
                                }));
                                if (checked) {
                                  setDraftMarks((prev) => ({ ...prev, [std.studentId]: "" }));
                                }
                              }}
                              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                            />
                            <span
                              className={cn(
                                "text-[11px] font-medium",
                                isAbsent ? "text-rose-600 font-bold" : "text-slate-400"
                              )}
                            >
                              Absent
                            </span>
                          </label>
                        </TableCell>
                        <TableCell className="text-center">
                          <input
                            ref={(el) => {
                              inputRefs.current[idx] = el;
                            }}
                            type="number"
                            min="0"
                            max={maxSubjectMarks}
                            disabled={isAbsent || isMarksExamPublished}
                            value={rawVal}
                            onChange={(e) => handleMarkChange(std.studentId, e.target.value)}
                            onKeyDown={(e) => handleKeyDown(e, idx)}
                            placeholder={isAbsent ? "ABS" : "0"}
                            className={cn(
                              "w-24 mx-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-center text-sm font-bold text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100",
                              (isAbsent || isMarksExamPublished) &&
                                "bg-slate-100 text-slate-400 cursor-not-allowed dark:bg-slate-800"
                            )}
                          />
                        </TableCell>
                        <TableCell className="text-center font-bold text-xs">
                          {isAbsent ? "0%" : pct !== null ? `${pct}%` : "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          {isAbsent ? (
                            <Badge variant="danger" className="text-xs font-bold">
                              F
                            </Badge>
                          ) : pct !== null ? (
                            <Badge variant={getGradeBadgeVariant(grade)} className="text-xs font-bold">
                              {grade}
                            </Badge>
                          ) : (
                            <span className="text-slate-400 text-xs">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {isAbsent ? (
                            <span className="text-xs font-bold text-rose-600">Absent</span>
                          ) : isPassed !== null ? (
                            <span
                              className={cn(
                                "text-xs font-bold",
                                isPassed ? "text-emerald-600" : "text-rose-600"
                              )}
                            >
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
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: REPORT CARDS (Owner / Staff only) */}
      {activeTab === "report-cards" && canManageReports && (
        <div className="space-y-6">
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Select Class / Batch
                  </label>
                  <select
                    value={reportClassId}
                    onChange={(e) => {
                      setIsLoadingStudents(true);
                      setReportClassId(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                  >
                    {classesList.map((cls) => (
                      <option key={cls.id} value={String(cls.id)}>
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
                      <option key={std.id} value={String(std.id)}>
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
                      <option key={ex.id} value={String(ex.id)}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start lg:self-auto flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleExportCsv(reportExamId)}
                  disabled={isExportingCsv || !reportExamId}
                  isLoading={isExportingCsv}
                  leftIcon={Download}
                  className="text-xs font-semibold"
                >
                  Export CSV
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePrintReportCard}
                  disabled={!reportCardData}
                  leftIcon={Printer}
                  className="text-xs font-semibold"
                >
                  Print / Save PDF
                </Button>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleShareWhatsApp}
                  disabled={!reportCardData}
                  leftIcon={MessageCircle}
                  className="text-xs font-semibold"
                >
                  Share on WhatsApp
                </Button>
              </div>
            </div>
          </Card>

          {isLoadingReportCard ? (
            <div className="p-12 text-center text-slate-400">
              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-primary-600" />
              <p className="text-xs">Generating student report card...</p>
            </div>
          ) : reportCardError || !reportCardData ? (
            <Card className="p-12 text-center border-dashed">
              <FileText className="h-10 w-10 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {reportCardError || "No report card found for the selected student and exam."}
              </p>
            </Card>
          ) : (
            <Card className="max-w-4xl mx-auto p-6 sm:p-10 border-2 border-indigo-100 dark:border-indigo-950/60 shadow-lg bg-white dark:bg-[#131A2E]">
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
                      {reportCardData.exam?.name} — Official Academic Report
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right text-xs text-slate-500">
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    Session {reportCardData.exam?.sessionLabel || "2026-27"}
                  </span>
                  <span>Date of Issue: {formatDate(new Date().toISOString().split("T")[0])}</span>
                </div>
              </div>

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
                    {reportCardData.student?.rollNo}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Father Name:</span>
                  <strong className="text-slate-900 dark:text-slate-100 font-medium">
                    {reportCardData.student?.fatherName || "—"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Class / Batch:</span>
                  <strong className="text-slate-900 dark:text-slate-100 font-medium">
                    {reportCardData.student?.className || "—"}
                  </strong>
                </div>
              </div>

              <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Subject</th>
                      <th className="py-3 px-4 text-center">Max Marks</th>
                      <th className="py-3 px-4 text-center">Obtained</th>
                      <th className="py-3 px-4 text-center">Percentage</th>
                      <th className="py-3 px-4 text-center">Grade</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(reportCardData.subjects || []).map((item, idx) => (
                      <tr key={item.subjectId || idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                          {item.subjectName}
                        </td>
                        <td className="py-3 px-4 text-center text-slate-500 font-medium">
                          {item.totalMarks}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-900 dark:text-slate-100">
                          {item.isAbsent ? "ABS" : item.marksObtained ?? "—"}
                        </td>
                        <td className="py-3 px-4 text-center font-semibold text-slate-700 dark:text-slate-300">
                          {item.percentage !== undefined ? `${item.percentage}%` : "—"}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge variant={getGradeBadgeVariant(item.grade || "F")} className="text-[11px] font-bold">
                            {item.grade || "—"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right text-xs">
                          <span className={cn("font-medium", item.isPassed ? "text-emerald-600" : "text-rose-600")}>
                            {item.isPassed ? "Passed" : "Fail"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-2xl bg-emerald-50/70 p-4 border border-emerald-200/80 dark:bg-emerald-950/20 dark:border-emerald-900/40 text-center">
                <div className="p-2">
                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                    Total Marks
                  </span>
                  <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                    {reportCardData.performance?.obtainedMarks ?? 0} /{" "}
                    {reportCardData.performance?.totalMarks ?? 0}
                  </p>
                </div>
                <div className="p-2">
                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                    Aggregate %
                  </span>
                  <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                    {reportCardData.performance?.percentage ?? 0}%
                  </p>
                </div>
                <div className="p-2">
                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                    Overall Grade
                  </span>
                  <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                    {reportCardData.performance?.grade || "—"}
                  </p>
                </div>
                <div className="p-2">
                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                    Class Position
                  </span>
                  <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                    {reportCardData.performance?.position
                      ? `${getRankSuffix(reportCardData.performance.position)} (${reportCardData.performance.totalStudentsInClass || "-"})`
                      : "—"}
                  </p>
                </div>
                <div className="p-2 col-span-2 sm:col-span-1">
                  <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400">
                    Attendance
                  </span>
                  <p className="mt-1 font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
                    {reportCardData.attendance?.attendancePercentage ?? 0}%
                  </p>
                </div>
              </div>

              {studentHistory.length > 0 && (
                <div className="mt-6 rounded-2xl border border-slate-200 p-4 sm:p-5 dark:border-slate-800">
                  <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
                    <TrendingUp className="h-4 w-4 text-primary-600" />
                    <span>Academic Progress Across Exams</span>
                  </h4>
                  <div className="h-44 w-full">
                    {isMounted && (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={studentHistory} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                          <XAxis dataKey="exam" tick={{ fontSize: 11 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(val) => [`${val}%`, "Score"]} />
                          <Line
                            type="monotone"
                            dataKey="percentage"
                            stroke="#4F46E5"
                            strokeWidth={3}
                            dot={{ fill: "#4F46E5", r: 4 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-6">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Faculty Remarks &amp; Guidance
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleSaveRemark}
                    disabled={isSavingRemark || !teacherRemarks.trim()}
                    isLoading={isSavingRemark}
                    leftIcon={Save}
                    className="text-xs text-primary-600 font-semibold"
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
            </Card>
          )}
        </div>
      )}

      {/* MODAL: CREATE EXAM (Multi-Subject) */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => !isSubmittingExam && setIsCreateModalOpen(false)}
        title="Schedule New Examination"
        className="max-w-lg"
      >
        <form onSubmit={handleCreateExam} className="space-y-3.5 pt-2 text-left">
          {createGeneralError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {createGeneralError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Exam Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Monthly Assessment"
              value={newExamForm.name}
              onChange={(e) => setNewExamForm({ ...newExamForm, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
            {createErrors.name && <p className="mt-1 text-xs text-rose-500">{createErrors.name}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Class Batch <span className="text-rose-500">*</span>
              </label>
              <select
                value={newExamForm.classId}
                onChange={(e) => setNewExamForm({ ...newExamForm, classId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                {classesList.map((cls) => (
                  <option key={cls.id} value={String(cls.id)}>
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
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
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
                Exam Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={newExamForm.startDate}
                onChange={(e) => setNewExamForm({ ...newExamForm, startDate: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Session Label
              </label>
              <input
                type="text"
                value={newExamForm.sessionLabel}
                onChange={(e) => setNewExamForm({ ...newExamForm, sessionLabel: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Multi-Subject Rows */}
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Assigned Subjects <span className="text-rose-500">*</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  setNewExamForm((prev) => ({
                    ...prev,
                    subjects: [
                      ...prev.subjects,
                      {
                        subjectId: academySubjects[0]?.id ? String(academySubjects[0].id) : "",
                        totalMarks: 50,
                        passingMarks: 20,
                      },
                    ],
                  }))
                }
                className="text-xs font-semibold text-primary-600 hover:underline"
              >
                + Add Subject Row
              </button>
            </div>

            {newExamForm.subjects.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-6">
                  <label className="text-[10px] text-slate-500">Subject</label>
                  <select
                    value={row.subjectId}
                    onChange={(e) => {
                      const next = [...newExamForm.subjects];
                      next[idx] = { ...next[idx], subjectId: e.target.value };
                      setNewExamForm({ ...newExamForm, subjects: next });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <option value="">-- Pick --</option>
                    {academySubjects.map((sub) => (
                      <option key={sub.id} value={String(sub.id)}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] text-slate-500">Total</label>
                  <input
                    type="number"
                    min="1"
                    value={row.totalMarks}
                    onChange={(e) => {
                      const next = [...newExamForm.subjects];
                      next[idx] = { ...next[idx], totalMarks: e.target.value };
                      setNewExamForm({ ...newExamForm, subjects: next });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                  />
                </div>
                <div className="col-span-3">
                  <label className="text-[10px] text-slate-500">Passing</label>
                  <input
                    type="number"
                    min="1"
                    value={row.passingMarks}
                    onChange={(e) => {
                      const next = [...newExamForm.subjects];
                      next[idx] = { ...next[idx], passingMarks: e.target.value };
                      setNewExamForm({ ...newExamForm, subjects: next });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                  />
                </div>
                <div className="col-span-1 text-right">
                  {newExamForm.subjects.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setNewExamForm((prev) => ({
                          ...prev,
                          subjects: prev.subjects.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {createErrors.subjects && (
              <p className="text-xs text-rose-500">{createErrors.subjects}</p>
            )}

            {canManageReports && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Create new academy subject..."
                  value={newSubjectNameInput}
                  onChange={(e) => setNewSubjectNameInput(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-800 dark:bg-slate-900"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={isCreatingSubject}
                  onClick={handleAddAcademySubject}
                  className="h-7 text-[11px]"
                >
                  Create Subject
                </Button>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmittingExam}
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmittingExam}
              isLoading={isSubmittingExam}
            >
              Schedule Exam
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: DELETE EXAM CONFIRMATION */}
      <Modal
        isOpen={Boolean(examToDelete)}
        onClose={() => !isDeletingExam && setExamToDelete(null)}
        title="Delete Examination"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <div className="flex items-start gap-3 rounded-xl bg-rose-50 p-4 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-900/40">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                Delete {examToDelete?.name}?
              </h4>
              <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                All recorded marks and student results for this examination will be removed.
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
