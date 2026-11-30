"use client";

import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen,
  Plus,
  Search,
  Users,
  Clock,
  MapPin,
  Wallet,
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  Phone,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  Download,
  GraduationCap,
  Sparkles,
  UserCheck,
  Briefcase,
  AlertCircle,
  MessageCircle,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn, formatPKR } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { useApi, globalMutate } from "@/hooks/useApi";
import { classService } from "@/services/classService";
import { studentService } from "@/services/studentService";
import { ApiError } from "@/lib/api";

const AVAILABLE_SUBJECTS = [
  "Mathematics",
  "Physics",
  "Chemistry",
  "Biology",
  "Computer Science",
  "English",
  "Urdu",
  "General Science",
  "Statistics",
];

export default function ClassesPage() {
  const toast = useToast();
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";

  // Search filter
  const [searchQuery, setSearchQuery] = useState("");

  // Expandable state for student rosters (stores class IDs)
  const [expandedClasses, setExpandedClasses] = useState({});
  const [expandedStudents, setExpandedStudents] = useState({}); // { [classId]: [students] }
  const [loadingRoster, setLoadingRoster] = useState({});

  // Modals state
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [deletingClass, setDeletingClass] = useState(null);
  const [isAddTeacherModalOpen, setIsAddTeacherModalOpen] = useState(false);
  const [isSavingClass, setIsSavingClass] = useState(false);
  const [isSavingTeacher, setIsSavingTeacher] = useState(false);

  // Form states for Add/Edit Class
  const [classForm, setClassForm] = useState({
    name: "",
    section: "Morning",
    subjects: ["Mathematics", "Physics"],
    teacherId: "",
    timingStart: "16:00",
    timingEnd: "18:00",
    daysOfWeek: "Mon,Tue,Wed,Thu,Fri,Sat",
    room: "Room 1",
    monthlyFee: "3500",
    capacity: "40",
  });
  const [customSubjectInput, setCustomSubjectInput] = useState("");
  const [formErrors, setFormErrors] = useState({});

  // Form states for Add Teacher
  const [teacherForm, setTeacherForm] = useState({
    name: "",
    role: "Senior Instructor",
    subjects: "Mathematics, Physics",
    phone: "",
    experience: "5+ Years Teaching Experience",
    salary: "",
  });
  const [teacherErrors, setTeacherErrors] = useState({});

  // 1. Fetch Classes from Backend API
  const {
    data: classesData,
    loading: classesLoading,
    error: classesError,
    refetch: refetchClasses,
  } = useApi("classes", () => classService.getClasses());

  const classesList = useMemo(() => (Array.isArray(classesData) ? classesData : []), [classesData]);

  // 2. Fetch Teachers from Backend API
  const {
    data: teachersData,
    loading: teachersLoading,
    refetch: refetchTeachers,
  } = useApi("teachers", () => classService.getTeachers());

  const teachersList = useMemo(() => (Array.isArray(teachersData) ? teachersData : []), [teachersData]);

  // Expand/collapse class roster and fetch real students for that class
  const handleToggleExpand = async (classId) => {
    const isCurrentlyExpanded = !!expandedClasses[classId];
    setExpandedClasses((prev) => ({
      ...prev,
      [classId]: !prev[classId],
    }));

    if (!isCurrentlyExpanded && !expandedStudents[classId]) {
      setLoadingRoster((prev) => ({ ...prev, [classId]: true }));
      try {
        const res = await studentService.getStudents({ classId, limit: 100 });
        setExpandedStudents((prev) => ({
          ...prev,
          [classId]: Array.isArray(res.data) ? res.data : [],
        }));
      } catch (err) {
        console.warn("Failed to load class roster:", err);
      } finally {
        setLoadingRoster((prev) => ({ ...prev, [classId]: false }));
      }
    }
  };

  // Filtered classes by search term
  const filteredClasses = useMemo(() => {
    if (!searchQuery.trim()) return classesList;
    const query = searchQuery.toLowerCase();
    return classesList.filter(
      (c) =>
        c.name?.toLowerCase().includes(query) ||
        c.teacherName?.toLowerCase().includes(query) ||
        c.section?.toLowerCase().includes(query)
    );
  }, [classesList, searchQuery]);

  // Aggregated KPIs
  const totalEnrolled = useMemo(
    () => classesList.reduce((acc, c) => acc + ((c.totalStudents ?? c.student_count) || 0), 0),
    [classesList]
  );
  const totalMonthlyPotential = useMemo(
    () => classesList.reduce((acc, c) => acc + (((c.totalStudents ?? c.student_count) || 0) * ((c.monthlyFee ?? c.monthly_fee) || 0)), 0),
    [classesList]
  );

  // Toggle subject selection
  const handleToggleSubject = (subject) => {
    setClassForm((prev) => {
      const exists = prev.subjects.includes(subject);
      return {
        ...prev,
        subjects: exists ? prev.subjects.filter((s) => s !== subject) : [...prev.subjects, subject],
      };
    });
  };

  const handleAddCustomSubject = (e) => {
    e.preventDefault();
    const trimmed = customSubjectInput.trim();
    if (trimmed && !classForm.subjects.includes(trimmed)) {
      setClassForm((prev) => ({
        ...prev,
        subjects: [...prev.subjects, trimmed],
      }));
      setCustomSubjectInput("");
    }
  };

  // Open Add Class Modal
  const handleOpenAddClass = () => {
    setEditingClass(null);
    setClassForm({
      name: "",
      section: "Evening",
      subjects: ["Mathematics", "Physics"],
      teacherId: teachersList.length > 0 ? String(teachersList[0].id) : "",
      timingStart: "16:00",
      timingEnd: "18:00",
      daysOfWeek: "Mon,Tue,Wed,Thu,Fri,Sat",
      room: "Hall A",
      monthlyFee: "3500",
      capacity: "40",
    });
    setFormErrors({});
    setIsAddClassModalOpen(true);
  };

  // Open Edit Class Modal
  const handleOpenEditClass = (cls) => {
    setEditingClass(cls);
    setClassForm({
      name: cls.name || "",
      section: cls.section || "Evening",
      subjects: cls.subjects || ["Mathematics", "Physics"],
      teacherId: String(cls.teacherId || cls.teacher_id || (teachersList.length > 0 ? teachersList[0].id : "")),
      timingStart: (cls.timingStart || cls.timing_start) ? String(cls.timingStart || cls.timing_start).slice(0, 5) : "16:00",
      timingEnd: (cls.timingEnd || cls.timing_end) ? String(cls.timingEnd || cls.timing_end).slice(0, 5) : "18:00",
      daysOfWeek: cls.daysOfWeek || cls.days_of_week || "Mon,Tue,Wed,Thu,Fri,Sat",
      room: cls.room || "Hall A",
      monthlyFee: String(cls.monthlyFee ?? cls.monthly_fee ?? 3500),
      capacity: String(cls.capacity || 40),
    });
    setFormErrors({});
    setIsAddClassModalOpen(true);
  };

  // Save Class (Create or Update)
  const handleSaveClass = async (e) => {
    e.preventDefault();
    const errors = {};

    if (!classForm.name.trim()) errors.name = "Class title is required";
    if (!classForm.timingStart) errors.timingStart = "Start time is required";
    if (!classForm.timingEnd) errors.timingEnd = "End time is required";
    if (!classForm.monthlyFee || Number(classForm.monthlyFee) < 0) {
      errors.monthlyFee = "Enter a valid monthly fee in PKR";
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSavingClass(true);
    setFormErrors({});
    try {
      const payload = {
        name: classForm.name.trim(),
        section: classForm.section || null,
        timingStart: classForm.timingStart,
        timingEnd: classForm.timingEnd,
        daysOfWeek: classForm.daysOfWeek || "Mon,Tue,Wed,Thu,Fri,Sat",
        monthlyFee: Number(classForm.monthlyFee) || 0,
        teacherId: classForm.teacherId ? Number(classForm.teacherId) : null,
        capacity: Number(classForm.capacity) || 40,
      };

      if (editingClass) {
        await classService.updateClass(editingClass.id, payload);
        toast.success(`${classForm.name} updated successfully.`);
      } else {
        await classService.createClass(payload);
        toast.success(`${classForm.name} created successfully.`);
      }

      setIsAddClassModalOpen(false);
      refetchClasses();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors?.length) {
        const map = {};
        err.fieldErrors.forEach((fe) => {
          map[fe.field] = fe.message;
        });
        setFormErrors(map);
      } else {
        toast.error(err.message || "Failed to save class batch.");
      }
    } finally {
      setIsSavingClass(false);
    }
  };

  // Confirm and delete class
  const handleDeleteClass = async () => {
    if (!deletingClass) return;
    try {
      await classService.deleteClass(deletingClass.id);
      toast.success(`${deletingClass.name} was removed from records.`);
      setDeletingClass(null);
      refetchClasses();
    } catch (err) {
      toast.error(err.message || "Failed to delete class. Please ensure no active students belong to it.");
    }
  };

  // Save new teacher
  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!teacherForm.name.trim()) errors.name = "Teacher name is required";
    const cleanPhone = teacherForm.phone.replace(/[\s-]/g, "");
    if (!cleanPhone || cleanPhone.length < 10) errors.phone = "Valid Pakistani phone number required";

    if (Object.keys(errors).length > 0) {
      setTeacherErrors(errors);
      return;
    }

    setIsSavingTeacher(true);
    setTeacherErrors({});
    try {
      await classService.createTeacher({
        name: teacherForm.name.trim(),
        phone: teacherForm.phone.trim(),
        qualification: teacherForm.experience.trim() || null,
        subject: teacherForm.subjects.trim() || null,
        salary: teacherForm.salary ? Number(teacherForm.salary) : null,
      });

      toast.success(`${teacherForm.name} added to faculty directory.`);
      setIsAddTeacherModalOpen(false);
      setTeacherForm({ name: "", role: "", subjects: "", phone: "", experience: "", salary: "" });
      refetchTeachers();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors?.length) {
        const map = {};
        err.fieldErrors.forEach((fe) => {
          map[fe.field] = fe.message;
        });
        setTeacherErrors(map);
      } else {
        toast.error(err.message || "Failed to add faculty member.");
      }
    } finally {
      setIsSavingTeacher(false);
    }
  };

  if (classesLoading && classesList.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex justify-between items-center">
          <Skeleton className="h-10 w-48 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (classesError && classesList.length === 0) {
    return (
      <Card className="p-8 text-center space-y-4">
        <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
          Failed to load classes
        </h3>
        <p className="text-xs text-slate-400 max-w-sm mx-auto">{classesError.message}</p>
        <Button variant="primary" size="sm" onClick={() => refetchClasses()} leftIcon={RefreshCw}>
          Retry Connection
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Classes & Batches
            </h1>
            <Badge variant="info" className="text-xs">
              {classesList.length} Active Batches
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage tuition batches, class schedules, room allocations, and enrolled students.
          </p>
        </div>

        {!isTeacher && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAddTeacherModalOpen(true)}
              leftIcon={UserCheck}
              className="text-xs font-semibold"
            >
              Add Faculty
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenAddClass}
              leftIcon={Plus}
              className="text-xs font-semibold shadow-sm"
            >
              Add Class
            </Button>
          </div>
        )}
      </div>

      {/* 2. Top Summary KPI Row */}
      <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4", !isTeacher ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        {/* Total Batches */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Batches
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <BookOpen className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {classesList.length}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active instructional groups
          </p>
        </Card>

        {/* Total Students */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Enrolled
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {totalEnrolled}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active enrolled learners
          </p>
        </Card>

        {/* Total Faculty */}
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Assigned Faculty
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {teachersList.length}
          </div>
          <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            Active teachers & instructors
          </p>
        </Card>

        {/* Total Monthly Potential (Owner & Staff only) */}
        {!isTeacher && (
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Potential
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {formatPKR(totalMonthlyPotential)}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Projected batch revenue
            </p>
          </Card>
        )}
      </div>

      {/* 3. Search Bar */}
      <Card className="p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by class title, instructor name, or section..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-9 py-2 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:bg-[#131A2E]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Showing <strong className="text-slate-900 dark:text-slate-100">{filteredClasses.length}</strong> of {classesList.length} classes
            </span>
          </div>
        </div>
      </Card>

      {/* 4. Grid of Class Cards */}
      {filteredClasses.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <BookOpen className="h-8 w-8" />
          </div>
          <h3 className="mt-4 font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
            No Batches Found
          </h3>
          <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
            No class matches &quot;{searchQuery}&quot;. Clear your search or add a new class batch.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSearchQuery("")}
            className="mt-4 text-xs font-semibold"
          >
            Clear Search
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
          <AnimatePresence>
            {filteredClasses.map((cls) => {
              const isExpanded = !!expandedClasses[cls.id];
              const studentsInClass = expandedStudents[cls.id] || [];
              const isLoadingStudents = loadingRoster[cls.id];
              const studentCount = (cls.totalStudents ?? cls.student_count) || 0;
              const monthlyFee = cls.monthlyFee ?? cls.monthly_fee ?? 0;
              const teacherName = cls.teacherName || cls.teacher_name || "Unassigned";
              const timingStart = (cls.timingStart || cls.timing_start)?.slice(0, 5) || "16:00";
              const timingEnd = (cls.timingEnd || cls.timing_end)?.slice(0, 5) || "18:00";

              return (
                <motion.div
                  key={cls.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.25 }}
                >
                  <Card hoverLift={true} className="flex flex-col justify-between border-slate-200 dark:border-slate-800">
                    <div className="space-y-4">
                      {/* Class Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                            {cls.name}
                          </h3>
                          <p className="text-xs text-slate-400">
                            Section: {cls.section || "Regular"} • Capacity: {studentCount}/{cls.capacity || 40}
                          </p>
                        </div>

                        {!isTeacher && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleOpenEditClass(cls)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Edit Class"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setDeletingClass(cls)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Delete Class"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Info Pills */}
                      <div className="space-y-2 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5" /> Timings:
                          </span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {timingStart} - {timingEnd}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <UserCheck className="h-3.5 w-3.5" /> Instructor:
                          </span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {teacherName}
                          </span>
                        </div>

                        {/* Assigned Subjects in Class */}
                        {Array.isArray(cls.subjects) && cls.subjects.length > 0 && (
                          <div className="flex items-start justify-between">
                            <span className="text-slate-400 flex items-center gap-1.5 shrink-0 pt-0.5">
                              <BookOpen className="h-3.5 w-3.5" /> Subjects:
                            </span>
                            <div className="flex flex-wrap gap-1 justify-end max-w-[180px]">
                              {cls.subjects.map((sub, i) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-500/20"
                                >
                                  {typeof sub === "string" ? sub : sub.name || sub.subject_name}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {!isTeacher && (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400 flex items-center gap-1.5">
                              <Wallet className="h-3.5 w-3.5" /> Monthly Fee:
                            </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              Rs. {new Intl.NumberFormat("en-PK").format(monthlyFee)}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Expandable Roster Button */}
                      <button
                        onClick={() => handleToggleExpand(cls.id)}
                        className="w-full flex items-center justify-between py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-primary-600" />
                          <span>Enrolled Students ({studentCount})</span>
                        </span>
                        {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>

                      {/* Expanded Student List with internal scroll */}
                      {isExpanded && (
                        <div className="pt-2 space-y-1.5 border-t border-slate-100 dark:border-slate-800 text-xs max-h-48 overflow-y-auto overscroll-contain pr-1">
                          {isLoadingStudents ? (
                            <div className="py-4 text-center text-slate-400 animate-pulse">
                              Loading class roster...
                            </div>
                          ) : studentsInClass.length === 0 ? (
                            <div className="py-3 text-center text-slate-400">
                              No students enrolled in this batch yet.
                            </div>
                          ) : (
                            studentsInClass.map((st) => (
                              <div
                                key={st.id}
                                className="flex items-center justify-between py-1 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                              >
                                <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-2">
                                  {st.name}
                                </span>
                                <span className="font-mono text-[11px] text-slate-400 shrink-0">
                                  #{st.rollNo || st.roll_no || st.rollNumber || "N/A"}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* 5. ADD / EDIT CLASS MODAL */}
      <Modal
        isOpen={isAddClassModalOpen}
        onClose={() => setIsAddClassModalOpen(false)}
        title={editingClass ? "Edit Class Batch" : "Create New Class Batch"}
      >
        <form onSubmit={handleSaveClass} className="space-y-4 text-left">
          {/* Class Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Class Batch Title <span className="text-rose-500">*</span>
            </label>
            <Input
              id="className"
              placeholder="e.g. Class 10 (Matric Science)"
              value={classForm.name}
              onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
              error={formErrors.name}
            />
          </div>

          {/* Section & Capacity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Shift / Section
              </label>
              <select
                value={classForm.section}
                onChange={(e) => setClassForm({ ...classForm, section: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 transition-colors focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="Morning">Morning Shift</option>
                <option value="Evening">Evening Shift</option>
                <option value="Weekend">Weekend Batch</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Student Capacity
              </label>
              <Input
                id="capacity"
                type="number"
                placeholder="40"
                value={classForm.capacity}
                onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })}
              />
            </div>
          </div>

          {/* Teacher Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Assigned Instructor
            </label>
            <select
              value={classForm.teacherId}
              onChange={(e) => setClassForm({ ...classForm, teacherId: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 transition-colors focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">-- No Assigned Instructor --</option>
              {teachersList.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.name} ({t.qualification || "Instructor"})
                </option>
              ))}
            </select>
          </div>

          {/* Timing Start & Timing End */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Start Time (HH:MM) <span className="text-rose-500">*</span>
              </label>
              <Input
                id="timingStart"
                type="time"
                value={classForm.timingStart}
                onChange={(e) => setClassForm({ ...classForm, timingStart: e.target.value })}
                error={formErrors.timingStart}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                End Time (HH:MM) <span className="text-rose-500">*</span>
              </label>
              <Input
                id="timingEnd"
                type="time"
                value={classForm.timingEnd}
                onChange={(e) => setClassForm({ ...classForm, timingEnd: e.target.value })}
                error={formErrors.timingEnd}
              />
            </div>
          </div>

          {/* Monthly Fee */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Monthly Fee per Student (PKR) <span className="text-rose-500">*</span>
            </label>
            <Input
              id="monthlyFee"
              type="number"
              placeholder="3500"
              value={classForm.monthlyFee}
              onChange={(e) => setClassForm({ ...classForm, monthlyFee: e.target.value })}
              error={formErrors.monthlyFee}
            />
          </div>

          {/* Modal Action Buttons */}
          <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddClassModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSavingClass}>
              {editingClass ? "Save Changes" : "Create Batch"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 6. DELETE CONFIRMATION MODAL */}
      <Modal
        isOpen={!!deletingClass}
        onClose={() => setDeletingClass(null)}
        title="Remove Batch"
      >
        <div className="space-y-4 pt-1 text-left">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to remove{" "}
            <strong className="text-slate-900 dark:text-slate-100">
              {deletingClass?.name}
            </strong>
            ? This batch will be deleted if no students are assigned.
          </p>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeletingClass(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleDeleteClass}
            >
              Delete Batch
            </Button>
          </div>
        </div>
      </Modal>

      {/* 7. ADD FACULTY / TEACHER MODAL */}
      <Modal
        isOpen={isAddTeacherModalOpen}
        onClose={() => setIsAddTeacherModalOpen(false)}
        title="Register Faculty Member"
      >
        <form onSubmit={handleSaveTeacher} className="space-y-4 text-left">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Teacher Name <span className="text-rose-500">*</span>
            </label>
            <Input
              id="teacherName"
              placeholder="e.g. Sir Hamza Tariq"
              value={teacherForm.name}
              onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
              error={teacherErrors.name}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mobile Phone / WhatsApp <span className="text-rose-500">*</span>
            </label>
            <Input
              id="teacherPhone"
              placeholder="0300-1234567"
              value={teacherForm.phone}
              onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
              error={teacherErrors.phone}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Qualification / Title
            </label>
            <Input
              id="teacherExperience"
              placeholder="e.g. M.Sc Physics (Punjab University)"
              value={teacherForm.experience}
              onChange={(e) => setTeacherForm({ ...teacherForm, experience: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Specialist Subject(s)
            </label>
            <Input
              id="teacherSubjects"
              placeholder="e.g. Mathematics, Physics"
              value={teacherForm.subjects}
              onChange={(e) => setTeacherForm({ ...teacherForm, subjects: e.target.value })}
            />
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddTeacherModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSavingTeacher}>
              Register Instructor
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
