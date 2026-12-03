"use client";

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen,
  Plus,
  Search,
  Users,
  Clock,
  Wallet,
  ChevronDown,
  ChevronUp,
  Phone,
  Mail,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  GraduationCap,
  UserCheck,
  AlertCircle,
  RefreshCw,
  KeyRound,
  Copy,
  Check,
  ShieldAlert,
  Calendar,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { cn, formatPKR } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { useApi } from "@/hooks/useApi";
import { classService } from "@/services/classService";
import { studentService } from "@/services/studentService";
import { ApiError } from "@/lib/api";

const INITIAL_CLASS_FORM = {
  name: "",
  section: "Evening",
  teacherId: "",
  timingStart: "16:00",
  timingEnd: "18:00",
  daysOfWeek: "Mon,Tue,Wed,Thu,Fri,Sat",
  monthlyFee: "3500",
  capacity: "40",
};

const createInitialTeacherForm = () => ({
  name: "",
  phone: "",
  email: "",
  qualification: "",
  subject: "",
  salary: "",
  joinedOn: new Date().toISOString().slice(0, 10),
  isActive: true,
  createAccount: false,
  useTemporaryPassword: true,
  password: "",
});

function mapApiErrors(err) {
  const fieldErrors = {};
  let generalError = err?.message || "An unexpected error occurred.";
  if (err instanceof ApiError && Array.isArray(err.fieldErrors) && err.fieldErrors.length > 0) {
    err.fieldErrors.forEach((fe) => {
      if (fe.field) fieldErrors[fe.field] = fe.message;
    });
    generalError = err.message || "Please review the highlighted fields.";
  }
  return { fieldErrors, generalError };
}

export default function ClassesPage() {
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();

  const canAccessClasses = !authLoading && Boolean(user) && user.role !== "parent";
  const canManage = !authLoading && (user?.role === "owner" || user?.role === "staff");
  const isTeacher = !authLoading && user?.role === "teacher";

  // View tab (only managers can switch to Teachers directory)
  const [activeTab, setActiveTab] = useState("classes");
  const currentTab = canManage ? activeTab : "classes";

  // Search & filters
  const [searchQuery, setSearchQuery] = useState("");
  const [teacherSearch, setTeacherSearch] = useState("");
  const [teacherStatusFilter, setTeacherStatusFilter] = useState("all");

  // Expandable state for student rosters (stores class IDs)
  const [expandedClasses, setExpandedClasses] = useState({});
  const [expandedStudents, setExpandedStudents] = useState({});
  const [rosterErrors, setRosterErrors] = useState({});
  const [loadingRoster, setLoadingRoster] = useState({});

  // Class modal states
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [deletingClass, setDeletingClass] = useState(null);
  const [isSavingClass, setIsSavingClass] = useState(false);
  const [isDeletingClass, setIsDeletingClass] = useState(false);
  const [deleteClassError, setDeleteClassError] = useState("");
  const [classForm, setClassForm] = useState(INITIAL_CLASS_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [classGeneralError, setClassGeneralError] = useState("");

  // Teacher modal states
  const [isTeacherModalOpen, setIsTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [deletingTeacher, setDeletingTeacher] = useState(null);
  const [isSavingTeacher, setIsSavingTeacher] = useState(false);
  const [isDeletingTeacher, setIsDeletingTeacher] = useState(false);
  const [deleteTeacherError, setDeleteTeacherError] = useState("");
  const [teacherForm, setTeacherForm] = useState(createInitialTeacherForm);
  const [teacherErrors, setTeacherErrors] = useState({});
  const [teacherGeneralError, setTeacherGeneralError] = useState("");

  // Assign teacher to class modal
  const [assignModal, setAssignModal] = useState(null); // { mode: "class" | "teacher", classId: string, teacherId: string, label: string }
  const [isAssigning, setIsAssigning] = useState(false);
  const [assignError, setAssignError] = useState("");

  // One-time temporary password modal (ephemeral React state only)
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  // 1. Fetch Classes from Backend API (teachers only receive their own scoped classes)
  const {
    data: classesData,
    loading: classesLoading,
    error: classesError,
    refetch: refetchClasses,
  } = useApi(canAccessClasses ? "classes" : null, () => classService.getClasses());

  const classesList = useMemo(
    () => (Array.isArray(classesData) ? classesData : []),
    [classesData]
  );

  // 2. Fetch Teachers from Backend API (NEVER request /teachers for teacher role)
  const {
    data: teachersData,
    loading: teachersLoading,
    error: teachersError,
    refetch: refetchTeachers,
  } = useApi(canManage ? "teachers" : null, () => classService.getTeachers({ limit: 100 }));

  const teachersList = useMemo(
    () => (Array.isArray(teachersData) ? teachersData : []),
    [teachersData]
  );

  const activeTeachersCount = useMemo(
    () => teachersList.filter((t) => t.is_active !== 0 && t.is_active !== false).length,
    [teachersList]
  );

  // Expand/collapse class roster and fetch real students for that class
  const loadClassRoster = async (classId) => {
    setLoadingRoster((prev) => ({ ...prev, [classId]: true }));
    setRosterErrors((prev) => ({ ...prev, [classId]: "" }));
    try {
      const res = await studentService.getStudents({ classId, limit: 100 });
      setExpandedStudents((prev) => ({
        ...prev,
        [classId]: Array.isArray(res.data) ? res.data : [],
      }));
    } catch (err) {
      setRosterErrors((prev) => ({
        ...prev,
        [classId]: err?.message || "Failed to load class roster.",
      }));
    } finally {
      setLoadingRoster((prev) => ({ ...prev, [classId]: false }));
    }
  };

  const handleToggleExpand = async (classId) => {
    const isCurrentlyExpanded = !!expandedClasses[classId];
    setExpandedClasses((prev) => ({
      ...prev,
      [classId]: !prev[classId],
    }));

    if (!isCurrentlyExpanded && !expandedStudents[classId]) {
      await loadClassRoster(classId);
    }
  };

  // Filtered classes by search term
  const filteredClasses = useMemo(() => {
    if (!searchQuery.trim()) return classesList;
    const query = searchQuery.toLowerCase();
    return classesList.filter(
      (c) =>
        c.name?.toLowerCase().includes(query) ||
        (c.teacherName || c.teacher_name)?.toLowerCase().includes(query) ||
        c.section?.toLowerCase().includes(query)
    );
  }, [classesList, searchQuery]);

  // Filtered teachers by search term & active status
  const filteredTeachers = useMemo(() => {
    return teachersList.filter((t) => {
      const isActive = t.is_active !== 0 && t.is_active !== false;
      if (teacherStatusFilter === "active" && !isActive) return false;
      if (teacherStatusFilter === "inactive" && isActive) return false;
      if (!teacherSearch.trim()) return true;
      const q = teacherSearch.toLowerCase();
      return (
        t.name?.toLowerCase().includes(q) ||
        t.phone?.toLowerCase().includes(q) ||
        t.email?.toLowerCase().includes(q) ||
        t.subject?.toLowerCase().includes(q) ||
        t.qualification?.toLowerCase().includes(q)
      );
    });
  }, [teachersList, teacherSearch, teacherStatusFilter]);

  // Aggregated KPIs
  const totalEnrolled = useMemo(
    () => classesList.reduce((acc, c) => acc + ((c.totalStudents ?? c.student_count) || 0), 0),
    [classesList]
  );
  const totalMonthlyPotential = useMemo(
    () =>
      classesList.reduce(
        (acc, c) =>
          acc + ((c.totalStudents ?? c.student_count) || 0) * ((c.monthlyFee ?? c.monthly_fee) || 0),
        0
      ),
    [classesList]
  );

  // Open Add Class Modal
  const handleOpenAddClass = () => {
    setEditingClass(null);
    setClassForm({ ...INITIAL_CLASS_FORM });
    setFormErrors({});
    setClassGeneralError("");
    setIsAddClassModalOpen(true);
  };

  // Open Edit Class Modal
  const handleOpenEditClass = (cls) => {
    setEditingClass(cls);
    const currentTeacherId = cls.teacherId ?? cls.teacher_id;
    setClassForm({
      name: cls.name || "",
      section: cls.section || "Evening",
      teacherId: currentTeacherId ? String(currentTeacherId) : "",
      timingStart:
        cls.timingStart || cls.timing_start
          ? String(cls.timingStart || cls.timing_start).slice(0, 5)
          : "16:00",
      timingEnd:
        cls.timingEnd || cls.timing_end
          ? String(cls.timingEnd || cls.timing_end).slice(0, 5)
          : "18:00",
      daysOfWeek: cls.daysOfWeek || cls.days_of_week || "Mon,Tue,Wed,Thu,Fri,Sat",
      monthlyFee: String(cls.monthlyFee ?? cls.monthly_fee ?? 3500),
      capacity: String(cls.capacity || 40),
    });
    setFormErrors({});
    setClassGeneralError("");
    setIsAddClassModalOpen(true);
  };

  // Save Class (Create or Update)
  const handleSaveClass = async (e) => {
    e.preventDefault();
    const errors = {};

    if (!classForm.name.trim() || classForm.name.trim().length < 2) {
      errors.name = "Class title must be at least 2 characters";
    }
    if (!classForm.timingStart) errors.timingStart = "Start time is required";
    if (!classForm.timingEnd) errors.timingEnd = "End time is required";
    if (classForm.monthlyFee === "" || Number(classForm.monthlyFee) < 0) {
      errors.monthlyFee = "Enter a valid monthly fee in PKR";
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSavingClass(true);
    setFormErrors({});
    setClassGeneralError("");
    try {
      const payload = {
        name: classForm.name.trim(),
        section: classForm.section || null,
        timingStart: classForm.timingStart,
        timingEnd: classForm.timingEnd,
        daysOfWeek: classForm.daysOfWeek.trim() || "Mon,Tue,Wed,Thu,Fri,Sat",
        monthlyFee: Number(classForm.monthlyFee) || 0,
        teacherId: classForm.teacherId ? Number(classForm.teacherId) : null,
        capacity: Number(classForm.capacity) || 40,
      };

      if (editingClass) {
        await classService.updateClass(editingClass.id, payload);
        toast.success(`${classForm.name.trim()} updated successfully.`);
      } else {
        await classService.createClass(payload);
        toast.success(`${classForm.name.trim()} created successfully.`);
      }

      setIsAddClassModalOpen(false);
      refetchClasses();
      if (canManage) refetchTeachers();
    } catch (err) {
      const { fieldErrors, generalError } = mapApiErrors(err);
      setFormErrors(fieldErrors);
      setClassGeneralError(generalError);
      toast.error(generalError);
    } finally {
      setIsSavingClass(false);
    }
  };

  // Confirm and delete class
  const handleDeleteClass = async () => {
    if (!deletingClass) return;
    setIsDeletingClass(true);
    setDeleteClassError("");
    try {
      await classService.deleteClass(deletingClass.id);
      toast.success(`${deletingClass.name} was removed from records.`);
      setDeletingClass(null);
      refetchClasses();
      if (canManage) refetchTeachers();
    } catch (err) {
      const msg =
        err?.message || "Failed to delete class. Ensure no active students belong to it.";
      setDeleteClassError(msg);
      toast.error(msg);
    } finally {
      setIsDeletingClass(false);
    }
  };

  // Open Add Teacher Modal
  const handleOpenAddTeacher = () => {
    setEditingTeacher(null);
    setTeacherForm(createInitialTeacherForm());
    setTeacherErrors({});
    setTeacherGeneralError("");
    setIsTeacherModalOpen(true);
  };

  // Open Edit Teacher Modal
  const handleOpenEditTeacher = (teacher) => {
    setEditingTeacher(teacher);
    setTeacherForm({
      name: teacher.name || "",
      phone: teacher.phone || "",
      email: teacher.email || teacher.user_account_email || "",
      qualification: teacher.qualification || "",
      subject: teacher.subject || "",
      salary: teacher.salary !== null && teacher.salary !== undefined ? String(teacher.salary) : "",
      joinedOn: teacher.joined_on ? String(teacher.joined_on).slice(0, 10) : "",
      isActive: teacher.is_active !== 0 && teacher.is_active !== false,
      createAccount: false,
      useTemporaryPassword: true,
      password: "",
    });
    setTeacherErrors({});
    setTeacherGeneralError("");
    setIsTeacherModalOpen(true);
  };

  // Save Teacher (Create or Update)
  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!teacherForm.name.trim() || teacherForm.name.trim().length < 2) {
      errors.name = "Teacher name must be at least 2 characters";
    }
    const cleanPhone = teacherForm.phone.replace(/[\s-]/g, "");
    if (!cleanPhone || cleanPhone.length < 10) {
      errors.phone = "Valid Pakistani phone number required (e.g. 0300-1234567)";
    }

    if (!editingTeacher && teacherForm.createAccount) {
      if (!teacherForm.email.trim()) {
        errors.email = "Email is required to create a teacher login account";
      }
      if (!teacherForm.useTemporaryPassword && teacherForm.password.length < 8) {
        errors.password = "Password must be at least 8 characters";
      }
    }

    if (Object.keys(errors).length > 0) {
      setTeacherErrors(errors);
      return;
    }

    setIsSavingTeacher(true);
    setTeacherErrors({});
    setTeacherGeneralError("");
    try {
      if (editingTeacher) {
        const updatePayload = {
          name: teacherForm.name.trim(),
          phone: teacherForm.phone.trim(),
          email: teacherForm.email.trim() || null,
          qualification: teacherForm.qualification.trim() || null,
          subject: teacherForm.subject.trim() || null,
          salary: teacherForm.salary !== "" ? Number(teacherForm.salary) : null,
          isActive: Boolean(teacherForm.isActive),
        };
        if (teacherForm.joinedOn) {
          updatePayload.joinedOn = teacherForm.joinedOn;
        }
        await classService.updateTeacher(editingTeacher.id, updatePayload);
        toast.success(`${teacherForm.name.trim()} updated successfully.`);
        setIsTeacherModalOpen(false);
        refetchTeachers();
        refetchClasses();
      } else {
        const createPayload = {
          name: teacherForm.name.trim(),
          phone: teacherForm.phone.trim(),
          email: teacherForm.email.trim() || null,
          qualification: teacherForm.qualification.trim() || null,
          subject: teacherForm.subject.trim() || null,
          salary: teacherForm.salary !== "" ? Number(teacherForm.salary) : null,
          joinedOn: teacherForm.joinedOn || undefined,
          createAccount: Boolean(teacherForm.createAccount),
        };
        if (teacherForm.createAccount) {
          if (teacherForm.useTemporaryPassword) {
            createPayload.useTemporaryPassword = true;
          } else {
            createPayload.useTemporaryPassword = false;
            createPayload.password = teacherForm.password;
          }
        }

        const res = await classService.createTeacher(createPayload);
        const created = res?.data || res;

        toast.success(`${teacherForm.name.trim()} added to faculty directory.`);
        setIsTeacherModalOpen(false);
        setTeacherForm(createInitialTeacherForm());
        refetchTeachers();

        // Show one-time temporary password dialog in ephemeral state only
        if (created?.temporaryPassword) {
          setCreatedCredentials({
            teacherName: created.name || teacherForm.name.trim(),
            email: created.user_account_email || created.email || teacherForm.email.trim(),
            temporaryPassword: created.temporaryPassword,
          });
        }
      }
    } catch (err) {
      const { fieldErrors, generalError } = mapApiErrors(err);
      setTeacherErrors(fieldErrors);
      setTeacherGeneralError(generalError);
      toast.error(generalError);
    } finally {
      setIsSavingTeacher(false);
    }
  };

  // Confirm and deactivate/delete teacher
  const handleDeleteTeacher = async () => {
    if (!deletingTeacher) return;
    setIsDeletingTeacher(true);
    setDeleteTeacherError("");
    try {
      await classService.deleteTeacher(deletingTeacher.id);
      toast.success(`${deletingTeacher.name} was deactivated and unassigned from classes.`);
      setDeletingTeacher(null);
      refetchTeachers();
      refetchClasses();
    } catch (err) {
      const msg = err?.message || "Failed to deactivate teacher record.";
      setDeleteTeacherError(msg);
      toast.error(msg);
    } finally {
      setIsDeletingTeacher(false);
    }
  };

  // Open Assign Teacher to Class Modal
  const handleOpenAssignFromClass = (cls) => {
    const existingTeacherId = cls.teacherId ?? cls.teacher_id;
    setAssignError("");
    setAssignModal({
      mode: "class",
      classId: String(cls.id),
      teacherId: existingTeacherId ? String(existingTeacherId) : "",
      label: cls.name,
    });
  };

  const handleOpenAssignFromTeacher = (teacher) => {
    const firstAvailableClass = classesList[0];
    setAssignError("");
    setAssignModal({
      mode: "teacher",
      classId: firstAvailableClass ? String(firstAvailableClass.id) : "",
      teacherId: String(teacher.id),
      label: teacher.name,
    });
  };

  const handleConfirmAssignTeacher = async (e) => {
    e.preventDefault();
    if (!assignModal?.classId) {
      setAssignError("Please select a class batch.");
      return;
    }

    setIsAssigning(true);
    setAssignError("");
    try {
      await classService.updateClass(Number(assignModal.classId), {
        teacherId: assignModal.teacherId ? Number(assignModal.teacherId) : null,
      });
      toast.success(
        assignModal.teacherId
          ? "Teacher assigned to class successfully."
          : "Teacher unassigned from class."
      );
      setAssignModal(null);
      refetchClasses();
      refetchTeachers();
    } catch (err) {
      const msg = err?.message || "Failed to update class teacher assignment.";
      setAssignError(msg);
      toast.error(msg);
    } finally {
      setIsAssigning(false);
    }
  };

  // Copy helper for one-time credentials dialog
  const handleCopyCredentials = async (value, fieldKey) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      toast.success("Copied to clipboard.");
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast.error("Could not access clipboard. Please copy manually.");
    }
  };

  // Classes eligible for teacher dropdown (active + keep current assigned teacher if inactive)
  const assignableTeachersForClassForm = useMemo(() => {
    return teachersList.filter(
      (t) =>
        t.is_active !== 0 &&
        t.is_active !== false ||
        String(t.id) === String(classForm.teacherId)
    );
  }, [teachersList, classForm.teacherId]);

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
    if (classesError.status === 403) {
      return (
        <AccessDeniedCard
          message={classesError.message || "You do not have permission to view classes."}
        />
      );
    }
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
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {canManage ? "Classes & Faculty" : "My Classes & Batches"}
            </h1>
            <Badge variant="info" className="text-xs">
              {classesList.length} {isTeacher ? "Assigned Batches" : "Active Batches"}
            </Badge>
            {canManage && (
              <Badge variant="success" className="text-xs">
                {activeTeachersCount} Active Teachers
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {canManage
              ? "Manage tuition batches, teacher assignments, faculty accounts, and enrolled rosters."
              : "View your assigned classes, schedules, and enrolled student rosters."}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenAddTeacher}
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
      <div
        className={cn(
          "grid grid-cols-2 gap-3 sm:gap-4",
          canManage ? "lg:grid-cols-4" : "lg:grid-cols-2"
        )}
      >
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isTeacher ? "My Batches" : "Active Batches"}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <BookOpen className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {classesList.length}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isTeacher ? "Classes assigned to you" : "Active instructional groups"}
          </p>
        </Card>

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

        {canManage && (
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Faculty Directory
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <UserCheck className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {activeTeachersCount}
            </div>
            <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              Active of {teachersList.length} total teachers
            </p>
          </Card>
        )}

        {canManage && (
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

      {/* 3. Manager View Tabs (Classes vs Teachers) */}
      {canManage && (
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={() => setActiveTab("classes")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all",
              currentTab === "classes"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Classes &amp; Batches ({classesList.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("teachers")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all",
              currentTab === "teachers"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Teachers &amp; Faculty ({teachersList.length})
          </button>
        </div>
      )}

      {/* 4A. CLASSES VIEW */}
      {currentTab === "classes" && (
        <>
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
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Showing <strong className="text-slate-900 dark:text-slate-100">{filteredClasses.length}</strong> of{" "}
                  {classesList.length} classes
                </span>
              </div>
            </div>
          </Card>

          {filteredClasses.length === 0 ? (
            <Card className="flex flex-col items-center justify-center p-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <BookOpen className="h-8 w-8" />
              </div>
              <h3 className="mt-4 font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                {searchQuery.trim()
                  ? "No Batches Found"
                  : isTeacher
                    ? "No Classes Assigned Yet"
                    : "No Class Batches Created"}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {searchQuery.trim()
                  ? `No class matches "${searchQuery}". Clear your search or refine filters.`
                  : isTeacher
                    ? "You have not been assigned to any classes yet. Contact the academy administrator."
                    : "Create your first tuition batch to assign an instructor and enroll students."}
              </p>
              {searchQuery.trim() ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSearchQuery("")}
                  className="mt-4 text-xs font-semibold"
                >
                  Clear Search
                </Button>
              ) : (
                canManage && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleOpenAddClass}
                    leftIcon={Plus}
                    className="mt-4 text-xs font-semibold"
                  >
                    Create First Batch
                  </Button>
                )
              )}
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
              <AnimatePresence>
                {filteredClasses.map((cls) => {
                  const isExpanded = !!expandedClasses[cls.id];
                  const studentsInClass = expandedStudents[cls.id] || [];
                  const isLoadingStudents = loadingRoster[cls.id];
                  const rosterError = rosterErrors[cls.id];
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

                            {canManage && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenAssignFromClass(cls)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                  title="Assign Teacher"
                                >
                                  <UserCheck className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditClass(cls)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                  title="Edit Class"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteClassError("");
                                    setDeletingClass(cls);
                                  }}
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
                              {canManage ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenAssignFromClass(cls)}
                                  className={cn(
                                    "font-semibold hover:underline text-right",
                                    cls.teacher_id || cls.teacherId
                                      ? "text-slate-800 dark:text-slate-200"
                                      : "text-amber-600 dark:text-amber-400"
                                  )}
                                  title="Click to assign or change instructor"
                                >
                                  {teacherName}
                                </button>
                              ) : (
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {teacherName}
                                </span>
                              )}
                            </div>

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

                            {canManage && (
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
                            type="button"
                            onClick={() => handleToggleExpand(cls.id)}
                            className="w-full flex items-center justify-between py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <span className="flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5 text-primary-600" />
                              <span>Enrolled Students ({studentCount})</span>
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>

                          {/* Expanded Student List */}
                          {isExpanded && (
                            <div className="pt-2 space-y-1.5 border-t border-slate-100 dark:border-slate-800 text-xs max-h-48 overflow-y-auto overscroll-contain pr-1">
                              {isLoadingStudents ? (
                                <div className="py-4 text-center text-slate-400 animate-pulse">
                                  Loading class roster...
                                </div>
                              ) : rosterError ? (
                                <div className="py-3 text-center space-y-2">
                                  <p className="text-rose-500">{rosterError}</p>
                                  <button
                                    type="button"
                                    onClick={() => loadClassRoster(cls.id)}
                                    className="text-primary-600 font-semibold hover:underline"
                                  >
                                    Retry
                                  </button>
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
        </>
      )}

      {/* 4B. TEACHERS & FACULTY VIEW (Owner / Staff only) */}
      {currentTab === "teachers" && canManage && (
        <div className="space-y-6">
          <Card className="p-3.5 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search faculty by name, phone, email, qualification, or subject..."
                  value={teacherSearch}
                  onChange={(e) => setTeacherSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-9 py-2 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:bg-[#131A2E]"
                />
                {teacherSearch && (
                  <button
                    type="button"
                    onClick={() => setTeacherSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={teacherStatusFilter}
                  onChange={(e) => setTeacherStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Inactive Only</option>
                </select>

                <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Showing <strong className="text-slate-900 dark:text-slate-100">{filteredTeachers.length}</strong> of{" "}
                  {teachersList.length}
                </span>
              </div>
            </div>
          </Card>

          {teachersLoading && teachersList.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-56 rounded-2xl" />
              ))}
            </div>
          ) : teachersError && teachersList.length === 0 ? (
            <Card className="p-8 text-center space-y-4">
              <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                Failed to load faculty directory
              </h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">{teachersError.message}</p>
              <Button variant="primary" size="sm" onClick={() => refetchTeachers()} leftIcon={RefreshCw}>
                Retry
              </Button>
            </Card>
          ) : filteredTeachers.length === 0 ? (
            <Card className="flex flex-col items-center justify-center p-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <GraduationCap className="h-8 w-8" />
              </div>
              <h3 className="mt-4 font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                {teacherSearch || teacherStatusFilter !== "all"
                  ? "No Matching Teachers"
                  : "No Faculty Members Yet"}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {teacherSearch || teacherStatusFilter !== "all"
                  ? "No teacher matches your current search or filter."
                  : "Add instructors to assign them to batches and optionally create portal login accounts."}
              </p>
              {teacherSearch || teacherStatusFilter !== "all" ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTeacherSearch("");
                    setTeacherStatusFilter("all");
                  }}
                  className="mt-4 text-xs font-semibold"
                >
                  Reset Filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleOpenAddTeacher}
                  leftIcon={Plus}
                  className="mt-4 text-xs font-semibold"
                >
                  Add First Teacher
                </Button>
              )}
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
              {filteredTeachers.map((teacher) => {
                const isActive = teacher.is_active !== 0 && teacher.is_active !== false;
                const hasPortalLogin = Boolean(teacher.user_id);
                const assignedClasses = classesList.filter(
                  (c) => Number(c.teacher_id ?? c.teacherId) === Number(teacher.id)
                );

                return (
                  <Card
                    key={teacher.id}
                    hoverLift={true}
                    className={cn(
                      "flex flex-col justify-between border-slate-200 dark:border-slate-800",
                      !isActive && "opacity-75"
                    )}
                  >
                    <div className="space-y-4">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                              {teacher.name}
                            </h3>
                            <Badge variant={isActive ? "success" : "danger"} className="text-[10px]">
                              {isActive ? "Active" : "Inactive"}
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {teacher.qualification || "Faculty Instructor"}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditTeacher(teacher)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Edit Teacher"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTeacherError("");
                              setDeletingTeacher(teacher);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Deactivate Teacher"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Details */}
                      <div className="space-y-2 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5" /> Phone:
                          </span>
                          <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                            {teacher.phone}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5" /> Email:
                          </span>
                          <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                            {teacher.email || teacher.user_account_email || "Not set"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <BookOpen className="h-3.5 w-3.5" /> Subject(s):
                          </span>
                          <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
                            {teacher.subject || "General"}
                          </span>
                        </div>

                        {teacher.salary !== null && teacher.salary !== undefined && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400 flex items-center gap-1.5">
                              <Wallet className="h-3.5 w-3.5" /> Salary:
                            </span>
                            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {formatPKR(teacher.salary)}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <KeyRound className="h-3.5 w-3.5" /> Portal Login:
                          </span>
                          <Badge variant={hasPortalLogin ? "info" : "outline"} className="text-[10px]">
                            {hasPortalLogin ? "Enabled" : "No Account"}
                          </Badge>
                        </div>

                        <div className="flex items-start justify-between gap-2 pt-1">
                          <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                            <Calendar className="h-3.5 w-3.5" /> Classes:
                          </span>
                          <div className="flex flex-wrap justify-end gap-1 max-w-[200px]">
                            {assignedClasses.length > 0 ? (
                              assignedClasses.map((cls) => (
                                <span
                                  key={cls.id}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-500/20"
                                >
                                  {cls.name}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-400 italic">
                                {Number(teacher.assigned_class_count) > 0
                                  ? `${teacher.assigned_class_count} subject batch(es)`
                                  : "None assigned"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Assign to Class Quick Action */}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenAssignFromTeacher(teacher)}
                        disabled={!isActive || classesList.length === 0}
                        leftIcon={BookOpen}
                        className="w-full text-xs font-semibold"
                      >
                        Assign to Class
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. ADD / EDIT CLASS MODAL */}
      <Modal
        isOpen={isAddClassModalOpen}
        onClose={() => setIsAddClassModalOpen(false)}
        title={editingClass ? "Edit Class Batch" : "Create New Class Batch"}
      >
        <form onSubmit={handleSaveClass} className="space-y-4 text-left">
          {classGeneralError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{classGeneralError}</span>
            </div>
          )}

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
                error={formErrors.capacity}
              />
            </div>
          </div>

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
              {assignableTeachersForClassForm.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.name} ({t.subject || t.qualification || "Instructor"})
                </option>
              ))}
            </select>
            {formErrors.teacherId && (
              <p className="mt-1 text-xs text-rose-500">{formErrors.teacherId}</p>
            )}
          </div>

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Days of Week
              </label>
              <Input
                id="daysOfWeek"
                placeholder="Mon,Tue,Wed,Thu,Fri,Sat"
                value={classForm.daysOfWeek}
                onChange={(e) => setClassForm({ ...classForm, daysOfWeek: e.target.value })}
                error={formErrors.daysOfWeek}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Monthly Fee (PKR) <span className="text-rose-500">*</span>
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
          </div>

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

      {/* 6. DELETE CLASS CONFIRMATION MODAL */}
      <Modal
        isOpen={!!deletingClass}
        onClose={() => {
          if (!isDeletingClass) setDeletingClass(null);
        }}
        title="Remove Batch"
      >
        <div className="space-y-4 pt-1 text-left">
          {deleteClassError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{deleteClassError}</span>
            </div>
          )}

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
              disabled={isDeletingClass}
              onClick={() => setDeletingClass(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeletingClass}
              onClick={handleDeleteClass}
            >
              Delete Batch
            </Button>
          </div>
        </div>
      </Modal>

      {/* 7. ASSIGN TEACHER TO CLASS MODAL */}
      <Modal
        isOpen={!!assignModal}
        onClose={() => {
          if (!isAssigning) setAssignModal(null);
        }}
        title={
          assignModal?.mode === "teacher"
            ? `Assign ${assignModal?.label} to Class`
            : `Assign Instructor — ${assignModal?.label || ""}`
        }
      >
        <form onSubmit={handleConfirmAssignTeacher} className="space-y-4 text-left">
          {assignError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{assignError}</span>
            </div>
          )}

          {assignModal?.mode === "teacher" ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Select Class Batch <span className="text-rose-500">*</span>
              </label>
              <select
                value={assignModal.classId}
                onChange={(e) => setAssignModal({ ...assignModal, classId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                {classesList.map((cls) => (
                  <option key={cls.id} value={String(cls.id)}>
                    {cls.name} ({cls.section || "Regular"})
                    {cls.teacher_name ? ` — Current: ${cls.teacher_name}` : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Select Instructor
              </label>
              <select
                value={assignModal?.teacherId || ""}
                onChange={(e) => setAssignModal({ ...assignModal, teacherId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">-- Unassign Instructor --</option>
                {teachersList
                  .filter(
                    (t) =>
                      (t.is_active !== 0 && t.is_active !== false) ||
                      String(t.id) === String(assignModal?.teacherId)
                  )
                  .map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name} ({t.subject || t.qualification || "Instructor"})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isAssigning}
              onClick={() => setAssignModal(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isAssigning}>
              Save Assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* 8. ADD / EDIT FACULTY / TEACHER MODAL */}
      <Modal
        isOpen={isTeacherModalOpen}
        onClose={() => setIsTeacherModalOpen(false)}
        title={editingTeacher ? "Edit Faculty Member" : "Register Faculty Member"}
      >
        <form onSubmit={handleSaveTeacher} className="space-y-4 text-left">
          {teacherGeneralError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{teacherGeneralError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                Mobile Phone <span className="text-rose-500">*</span>
              </label>
              <Input
                id="teacherPhone"
                placeholder="0300-1234567"
                value={teacherForm.phone}
                onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                error={teacherErrors.phone}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email Address{" "}
                {!editingTeacher && teacherForm.createAccount && (
                  <span className="text-rose-500">*</span>
                )}
              </label>
              <Input
                id="teacherEmail"
                type="email"
                placeholder="teacher@academy.pk"
                value={teacherForm.email}
                onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                error={teacherErrors.email}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Monthly Salary (PKR)
              </label>
              <Input
                id="teacherSalary"
                type="number"
                placeholder="35000"
                value={teacherForm.salary}
                onChange={(e) => setTeacherForm({ ...teacherForm, salary: e.target.value })}
                error={teacherErrors.salary}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Qualification / Title
            </label>
            <Input
              id="teacherQualification"
              placeholder="e.g. M.Sc Physics (Punjab University)"
              value={teacherForm.qualification}
              onChange={(e) => setTeacherForm({ ...teacherForm, qualification: e.target.value })}
              error={teacherErrors.qualification}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Specialist Subject(s)
              </label>
              <Input
                id="teacherSubject"
                placeholder="e.g. Mathematics, Physics"
                value={teacherForm.subject}
                onChange={(e) => setTeacherForm({ ...teacherForm, subject: e.target.value })}
                error={teacherErrors.subject}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Joined On
              </label>
              <Input
                id="teacherJoinedOn"
                type="date"
                value={teacherForm.joinedOn}
                onChange={(e) => setTeacherForm({ ...teacherForm, joinedOn: e.target.value })}
                error={teacherErrors.joinedOn}
              />
            </div>
          </div>

          {editingTeacher ? (
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={teacherForm.isActive}
                onChange={(e) => setTeacherForm({ ...teacherForm, isActive: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
              />
              <span>Teacher profile and login account active</span>
            </label>
          ) : (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={teacherForm.createAccount}
                  onChange={(e) =>
                    setTeacherForm({ ...teacherForm, createAccount: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                />
                <span>Create teacher portal login account</span>
              </label>

              {teacherForm.createAccount && (
                <div className="space-y-2.5 pl-6 text-xs">
                  <label className="flex items-start gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="radio"
                      name="teacherPasswordMode"
                      checked={teacherForm.useTemporaryPassword}
                      onChange={() =>
                        setTeacherForm({
                          ...teacherForm,
                          useTemporaryPassword: true,
                          password: "",
                        })
                      }
                      className="mt-0.5"
                    />
                    <span>
                      <strong>Auto-generate one-time temporary password</strong> (Recommended —
                      teacher must change password on first login)
                    </span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="radio"
                      name="teacherPasswordMode"
                      checked={!teacherForm.useTemporaryPassword}
                      onChange={() =>
                        setTeacherForm({ ...teacherForm, useTemporaryPassword: false })
                      }
                      className="mt-0.5"
                    />
                    <span>Set custom initial password</span>
                  </label>

                  {!teacherForm.useTemporaryPassword && (
                    <div>
                      <Input
                        id="teacherPassword"
                        type="password"
                        placeholder="Minimum 8 characters"
                        value={teacherForm.password}
                        onChange={(e) =>
                          setTeacherForm({ ...teacherForm, password: e.target.value })
                        }
                        error={teacherErrors.password}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsTeacherModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSavingTeacher}>
              {editingTeacher ? "Save Teacher" : "Register Instructor"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 9. DELETE / DEACTIVATE TEACHER CONFIRMATION MODAL */}
      <Modal
        isOpen={!!deletingTeacher}
        onClose={() => {
          if (!isDeletingTeacher) setDeletingTeacher(null);
        }}
        title="Deactivate Teacher"
      >
        <div className="space-y-4 pt-1 text-left">
          {deleteTeacherError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{deleteTeacherError}</span>
            </div>
          )}

          <p className="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to deactivate{" "}
            <strong className="text-slate-900 dark:text-slate-100">
              {deletingTeacher?.name}
            </strong>
            ? Their portal login will be disabled and they will be unassigned from active class
            batches.
          </p>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              disabled={isDeletingTeacher}
              onClick={() => setDeletingTeacher(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeletingTeacher}
              onClick={handleDeleteTeacher}
            >
              Deactivate Teacher
            </Button>
          </div>
        </div>
      </Modal>

      {/* 10. ONE-TIME TEACHER TEMPORARY PASSWORD DIALOG */}
      <Modal
        isOpen={!!createdCredentials}
        onClose={() => {
          setCreatedCredentials(null);
          setCopiedField(null);
        }}
        title="Teacher Account Created"
      >
        {createdCredentials && (
          <div className="space-y-4 text-left">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold">
                  Portal login created for {createdCredentials.teacherName}
                </p>
                <p className="text-emerald-700 dark:text-emerald-300">
                  The teacher will be required to change this temporary password immediately after
                  signing in.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <strong>Shown once only:</strong> Copy and share this password now. It is not
                stored in the browser and cannot be viewed again.
              </span>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500">Login Email:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {createdCredentials.email}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 shrink-0">Temporary Password:</span>
                <div className="flex items-center gap-2">
                  <code className="rounded-lg bg-white px-2.5 py-1 font-mono text-sm font-bold text-slate-900 border border-slate-200 dark:bg-slate-950 dark:text-slate-100 dark:border-slate-700">
                    {createdCredentials.temporaryPassword}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyCredentials(createdCredentials.temporaryPassword, "password")
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedField === "password" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={copiedField === "all" ? Check : Copy}
                onClick={() =>
                  handleCopyCredentials(
                    `Email: ${createdCredentials.email}\nTemporary Password: ${createdCredentials.temporaryPassword}`,
                    "all"
                  )
                }
              >
                {copiedField === "all" ? "Copied Details" : "Copy Email & Password"}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setCreatedCredentials(null);
                  setCopiedField(null);
                }}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
