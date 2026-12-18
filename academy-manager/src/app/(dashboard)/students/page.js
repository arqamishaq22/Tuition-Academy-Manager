"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  UserPlus,
  Download,
  Upload,
  Search,
  List,
  LayoutGrid,
  Eye,
  Pencil,
  Trash2,
  AlertCircle,
  X,
  Camera,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  SearchX,
  RefreshCw,
  Copy,
  Check,
  KeyRound,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { Skeleton } from "@/components/ui/Skeleton";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { useApi } from "@/hooks/useApi";
import { studentService } from "@/services/studentService";
import { classService } from "@/services/classService";
import { settingsService } from "@/services/settingsService";
import { ApiError } from "@/lib/api";
import { isValidPakistaniPhone } from "@/lib/utils";

const PAGE_SIZE = 10;
const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1").replace(
  /\/api\/v1\/?$/,
  ""
);

function resolveStudentPhotoUrl(photoUrl) {
  if (!photoUrl) return null;
  if (/^https?:\/\//i.test(photoUrl)) return photoUrl;
  return `${API_ORIGIN}${photoUrl.startsWith("/") ? "" : "/"}${photoUrl}`;
}

function getFeeBadgeVariant(status) {
  if (status === "paid") return "success";
  if (status === "overdue") return "danger";
  if (status === "unbilled") return "neutral";
  return "warning";
}

export default function StudentsPage() {
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const canAccessDirectory = !authLoading && Boolean(user) && user.role !== "parent";
  const canManageStudents = !authLoading && (user?.role === "owner" || user?.role === "staff");
  const isTeacher = !authLoading && user?.role === "teacher";
  const fileInputRef = useRef(null);
  const avatarInputRef = useRef(null);

  // Filters & search state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedClass, setSelectedClass] = useState("all");
  const [feeStatusFilter, setFeeStatusFilter] = useState("all"); // all | paid | pending | partial | overdue | unbilled
  const [viewMode, setViewMode] = useState("table"); // "table" | "card"

  // Sorting state
  const [sortField, setSortField] = useState("name");
  const [sortDirection, setSortDirection] = useState("asc");

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);

  // Modals & Drawers state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null); // null = add, object = edit
  const [deletingStudent, setDeletingStudent] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(null); // for right-side drawer
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  // Form input state
  const [formData, setFormData] = useState({
    name: "",
    fatherName: "",
    rollNo: "",
    classId: "",
    dateOfBirth: "2010-01-01",
    parentPhone: "",
    phone: "",
    address: "",
    monthlyFee: 3500,
    discount: 0,
    gender: "male",
  });
  const [formErrors, setFormErrors] = useState({});
  const [formGeneralError, setFormGeneralError] = useState("");
  const [planLimitError, setPlanLimitError] = useState("");
  const [createdParentCredentials, setCreatedParentCredentials] = useState(null);
  const [copiedTempPassword, setCopiedTempPassword] = useState(false);

  // 1. Debounce Search Query (400ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // 2. Fetch Classes and Subscription Plan Limits
  const {
    data: classesData,
    loading: classesLoading,
    error: classesError,
    refetch: refetchClasses,
  } = useApi(canAccessDirectory ? "classes" : null, () => classService.getClasses({ limit: 100 }));
  const classesList = useMemo(() => (Array.isArray(classesData) ? classesData : []), [classesData]);

  const {
    data: planData,
    refetch: refetchPlan,
  } = useApi(canManageStudents ? "students-plan-limit" : null, () => settingsService.getPlan());

  // Class options for select
  const classOptions = useMemo(
    () => [
      { value: "all", label: "All Classes" },
      ...classesList.map((c) => ({ value: String(c.id), label: c.name })),
    ],
    [classesList]
  );

  const isGroupedCardView = viewMode === "card" && selectedClass === "all";
  const activePageSize = isGroupedCardView ? 100 : PAGE_SIZE;

  // 3. Fetch Students with Server-Side Search, Filters, Sorting, and Pagination
  const queryParams = useMemo(
    () => ({
      q: debouncedSearch || undefined,
      classId: selectedClass !== "all" ? selectedClass : undefined,
      feeStatus: feeStatusFilter !== "all" ? feeStatusFilter.toLowerCase() : undefined,
      sortBy: sortField === "rollNumber" ? "roll_no" : sortField,
      order: sortDirection,
      page: currentPage,
      limit: activePageSize,
    }),
    [debouncedSearch, selectedClass, feeStatusFilter, sortField, sortDirection, currentPage, activePageSize]
  );

  const studentsCacheKey = canAccessDirectory ? `students-${JSON.stringify(queryParams)}` : null;
  const {
    data: studentsData,
    meta: studentsMeta,
    loading: isLoadingStudents,
    error: studentsError,
    refetch: refetchStudents,
  } = useApi(studentsCacheKey, () => studentService.getStudents(queryParams));

  const studentsList = Array.isArray(studentsData) ? studentsData : [];
  const totalPages = studentsMeta?.totalPages || 1;
  const totalCount = studentsMeta?.total || studentsList.length;

  const groupedStudentSections = useMemo(() => {
    if (!isGroupedCardView) return [];
    const list = Array.isArray(studentsData) ? studentsData : [];
    const naturalCompare = (a, b) =>
      String(a ?? "").localeCompare(String(b ?? ""), undefined, {
        numeric: true,
        sensitivity: "base",
      });

    const groupsMap = new Map();
    for (const student of list) {
      const rawClassId = student.classId ?? student.class_id;
      const rawClassName = (student.className || student.class_name || "").trim();
      const hasClass =
        (rawClassId !== null && rawClassId !== undefined && rawClassId !== "") ||
        rawClassName !== "";
      const key = hasClass
        ? rawClassId !== null && rawClassId !== undefined && rawClassId !== ""
          ? `class-${rawClassId}`
          : `name-${rawClassName.toLowerCase()}`
        : "__no_class__";
      const label = hasClass ? rawClassName || `Class ${rawClassId}` : "No class";

      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          className: label,
          isUnassigned: !hasClass,
          students: [],
        });
      }
      groupsMap.get(key).students.push(student);
    }

    const sections = Array.from(groupsMap.values()).sort((a, b) => {
      if (a.isUnassigned !== b.isUnassigned) {
        return a.isUnassigned ? 1 : -1;
      }
      return naturalCompare(a.className, b.className);
    });

    for (const section of sections) {
      section.students.sort((a, b) => {
        const rollA = a.rollNo || a.roll_no || a.rollNumber || "";
        const rollB = b.rollNo || b.roll_no || b.rollNumber || "";
        if (!rollA && !rollB) return naturalCompare(a.name, b.name);
        if (!rollA) return 1;
        if (!rollB) return -1;
        const rollCmp = naturalCompare(rollA, rollB);
        return rollCmp !== 0 ? rollCmp : naturalCompare(a.name, b.name);
      });
    }

    return sections;
  }, [isGroupedCardView, studentsData]);

  // 4. Fetch Selected Student Details for Drawer
  const {
    data: studentProfile,
    loading: isLoadingProfile,
    error: profileError,
    refetch: refetchProfile,
  } = useApi(
    selectedStudentId ? `student-profile-${selectedStudentId}` : null,
    () => studentService.getStudentById(selectedStudentId)
  );

  // Toggle sorting
  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
    setCurrentPage(1);
  };

  // Open Add Modal
  const handleOpenAddModal = async () => {
    let availableClasses = classesList;
    if (availableClasses.length === 0) {
      try {
        const refreshed = await refetchClasses();
        const refreshedList = refreshed?.data ?? refreshed;
        if (Array.isArray(refreshedList) && refreshedList.length > 0) {
          availableClasses = refreshedList;
        }
      } catch {
        // Keep empty list and show inline create-class prompt
      }
    }

    const defaultClassId = availableClasses.length > 0 ? String(availableClasses[0].id) : "";
    const defaultFee =
      availableClasses.length > 0
        ? availableClasses[0].monthlyFee || availableClasses[0].monthly_fee || 3500
        : 3500;

    // Find highest numeric roll number from local students list in the selected class
    let maxRollNum = 0;
    studentsList
      .filter((s) => !defaultClassId || String(s.classId || s.class_id || "") === defaultClassId)
      .forEach((s) => {
        const r = String(s.rollNo || s.roll_no || s.rollNumber || "").trim();
        if (/^\d+$/.test(r)) {
          const n = parseInt(r, 10);
          if (n > maxRollNum) maxRollNum = n;
        }
      });
    const fallbackNextRoll = maxRollNum > 0 ? String(maxRollNum + 1) : "1";

    setEditingStudent(null);
    setFormData({
      name: "",
      fatherName: "",
      rollNo: fallbackNextRoll,
      classId: defaultClassId,
      dateOfBirth: "2010-01-01",
      parentPhone: "",
      phone: "",
      address: "",
      monthlyFee: defaultFee,
      discount: 0,
      gender: "male",
    });
    setFormErrors({});
    setFormGeneralError("");
    setPlanLimitError("");
    setIsFormModalOpen(true);

    // Fetch official next available roll number from backend for the selected class
    if (defaultClassId) {
      try {
        const res = await studentService.getNextRollNo(defaultClassId);
        if (res?.data?.nextRollNo) {
          setFormData((prev) => ({
            ...prev,
            rollNo: prev.rollNo === fallbackNextRoll ? res.data.nextRollNo : prev.rollNo,
          }));
        }
      } catch {
        // Fallback roll number already in place
      }
    }
  };

  // Open Edit Modal
  const handleOpenEditModal = (student) => {
    setEditingStudent(student);
    const dob = student.dateOfBirth || student.date_of_birth;
    setFormData({
      name: student.name || "",
      fatherName: student.fatherName || student.father_name || "",
      rollNo: student.rollNo || student.roll_no || student.rollNumber || "",
      classId: String(
        student.classId ||
        student.class_id ||
        (classesList.find((c) => c.name === (student.className || student.class_name))?.id || "")
      ),
      dateOfBirth: dob ? String(dob).slice(0, 10) : "2010-01-01",
      parentPhone: student.parentPhone || student.parent_phone || student.phone || "",
      phone: student.phone || "",
      address: student.address || "",
      monthlyFee: student.monthlyFee ?? student.monthly_fee ?? 3500,
      discount: student.discount ?? 0,
      gender: student.gender || "male",
    });
    setFormErrors({});
    setFormGeneralError("");
    setPlanLimitError("");
    setIsFormModalOpen(true);
  };

  // Client validation
  const validateStudentForm = () => {
    const errs = {};
    if (!formData.name.trim()) errs.name = "Student name is required.";
    if (!formData.fatherName.trim()) errs.fatherName = "Father's name is required.";
    if (!formData.classId) errs.classId = "Please select a class.";

    // Roll number uniqueness validation
    const trimmedRoll = (formData.rollNo || "").trim();
    if (trimmedRoll) {
      const duplicate = studentsList.find(
        (s) =>
          String(s.rollNo || s.roll_no || s.rollNumber || "").trim().toLowerCase() === trimmedRoll.toLowerCase() &&
          s.id !== editingStudent?.id
      );
      if (duplicate) {
        errs.rollNo = `Roll number '${trimmedRoll}' is already assigned to ${duplicate.name}.`;
      }
    }

    if (!formData.parentPhone.trim()) {
      errs.parentPhone = "Parent phone is required.";
    } else if (!isValidPakistaniPhone(formData.parentPhone)) {
      errs.parentPhone = "Must be a valid 11-digit Pakistani mobile number (e.g. 03001234567 or 0300-1234567).";
    }
    if (formData.phone && !isValidPakistaniPhone(formData.phone)) {
      errs.phone = "Must be a valid 11-digit Pakistani mobile number (e.g. 03001234567 or 0300-1234567).";
    }
    if (formData.monthlyFee < 0) {
      errs.monthlyFee = "Monthly fee cannot be negative.";
    }

    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Save Student (Add / Edit)
  const handleSaveStudent = async (e) => {
    e.preventDefault();
    setFormGeneralError("");
    setPlanLimitError("");
    if (!validateStudentForm()) return;

    setIsSaving(true);
    setFormErrors({});
    setFormGeneralError("");
    try {
      const payload = {
        name: formData.name.trim(),
        fatherName: formData.fatherName.trim(),
        classId: Number(formData.classId),
        parentPhone: formData.parentPhone.trim(),
        phone: formData.phone?.trim() || null,
        rollNo: formData.rollNo?.trim() || undefined,
        dateOfBirth: formData.dateOfBirth || null,
        address: formData.address?.trim() || null,
        monthlyFee: Number(formData.monthlyFee) || 0,
        discount: Number(formData.discount) || 0,
        gender: formData.gender,
      };

      if (editingStudent) {
        await studentService.updateStudent(editingStudent.id, payload);
        toast.success(`${formData.name}'s profile has been updated.`);
      } else {
        const res = await studentService.createStudent(payload);
        toast.success(`${formData.name} enrolled with Roll #${res.data?.rollNo || "assigned"}.`);
        if (res.data?.parentTemporaryPassword) {
          setCopiedTempPassword(false);
          setCreatedParentCredentials({
            studentName: res.data?.name || formData.name.trim(),
            rollNo: res.data?.rollNo || "Assigned",
            parentPhone: res.data?.parentPhone || formData.parentPhone.trim(),
            temporaryPassword: res.data.parentTemporaryPassword,
          });
        }
      }

      setIsFormModalOpen(false);
      refetchStudents();
      if (canManageStudents) refetchPlan();
      if (selectedStudentId) refetchProfile();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 402 || err.code === "PLAN_LIMIT_EXCEEDED") {
          const limitMsg =
            err.message ||
            "Student limit reached for your current plan. Please upgrade your subscription plan to enroll additional students.";
          setPlanLimitError(limitMsg);
          setFormGeneralError("");
          if (canManageStudents) refetchPlan();
          toast.error("Student Limit Reached", limitMsg);
          return;
        }
        const map = {};
        const generalMessages = [];
        if (Array.isArray(err.fieldErrors)) {
          err.fieldErrors.forEach((fe) => {
            if (fe?.field) {
              map[fe.field] = fe.message;
            } else if (fe?.message) {
              generalMessages.push(fe.message);
            }
          });
        }
        setFormErrors(map);
        const bannerMsg =
          generalMessages.length > 0
            ? generalMessages.join(" ")
            : err.message || "Failed to save student record.";
        setFormGeneralError(bannerMsg);
        if (Object.keys(map).length === 0) {
          toast.error(bannerMsg);
        }
      } else {
        const msg = err.message || "Failed to save student record.";
        setFormGeneralError(msg);
        toast.error(msg);
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deletingStudent) return;
    setIsDeleting(true);
    try {
      await studentService.deleteStudent(deletingStudent.id);
      toast.success(`${deletingStudent.name} (${deletingStudent.rollNo || deletingStudent.rollNumber}) deleted.`);
      setDeletingStudent(null);
      if (selectedStudentId === deletingStudent.id) {
        setSelectedStudentId(null);
      }
      refetchStudents();
      if (canManageStudents) refetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to delete student.");
    } finally {
      setIsDeleting(false);
    }
  };

  // CSV Export
  const handleExport = async () => {
    setIsExporting(true);
    try {
      await studentService.exportCsv({
        q: debouncedSearch || undefined,
        classId: selectedClass !== "all" ? selectedClass : undefined,
        feeStatus: feeStatusFilter !== "all" ? feeStatusFilter.toLowerCase() : undefined,
      });
      toast.success("Student directory exported to CSV.");
    } catch (err) {
      toast.error(err.message || "Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  // CSV Import
  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const res = await studentService.importCsv(file);
      const importedCount = res.data?.inserted ?? res.data?.created ?? 0;
      toast.success(`CSV Import completed! Imported: ${importedCount}, Skipped: ${res.data?.skipped || 0}`);
      refetchStudents();
      if (canManageStudents) refetchPlan();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 402 || err.code === "PLAN_LIMIT_EXCEEDED")) {
        if (canManageStudents) refetchPlan();
        toast.error(
          "Student Limit Reached",
          err.message ||
            "Your academy has reached the maximum student limit for its current plan. Upgrade in Settings -> Plan & Billing."
        );
      } else {
        toast.error(err.message || "Failed to import CSV file.");
      }
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Photo Upload
  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedStudentId) return;

    setIsUploadingPhoto(true);
    try {
      await studentService.uploadPhoto(selectedStudentId, file);
      toast.success("Student photo updated successfully.");
      refetchProfile();
      refetchStudents();
    } catch (err) {
      toast.error(err.message || "Photo upload failed (max 2MB, JPG/PNG).");
    } finally {
      setIsUploadingPhoto(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  // Reset Filters
  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedClass("all");
    setFeeStatusFilter("all");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Hidden file inputs for CSV import and Photo upload (Owner / Staff only) */}
      {canManageStudents && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={handleImportFile}
          />
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handlePhotoUpload}
          />
        </>
      )}

      {/* 1. HEADER ROW */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Student Directory
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Manage admissions, parent contacts, monthly fees, and academic records
          </p>
        </div>

        {canManageStudents && (
          <div className="flex items-center space-x-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              isLoading={isImporting}
              leftIcon={Upload}
              className="text-xs"
            >
              Import CSV
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              isLoading={isExporting}
              leftIcon={Download}
              className="text-xs"
            >
              Export CSV
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenAddModal}
              leftIcon={UserPlus}
              className="text-xs shadow-md shadow-primary-500/20"
            >
              Admit student
            </Button>
          </div>
        )}
      </div>

      {/* 1B. PLAN & STUDENT LIMIT INDICATOR (Owner / Staff) */}
      {canManageStudents && planData && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            planData.isLimitReached
              ? "border-rose-300 bg-rose-50/90 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/30 dark:text-rose-200"
              : "border-slate-200 bg-white/80 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <Sparkles
              className={`h-4 w-4 shrink-0 mt-0.5 sm:mt-0 ${
                planData.isLimitReached ? "text-rose-600 dark:text-rose-400" : "text-primary-600 dark:text-primary-400"
              }`}
            />
            <div>
              <span className="font-bold capitalize">
                {String(planData.currentPlan || "free_pilot").replace("_", " ")} Plan
              </span>
              <span className="mx-2 text-slate-400">•</span>
              <span className="font-semibold">
                {planData.currentStudents} / {planData.studentLimit} Active Students
              </span>
              {planData.isLimitReached ? (
                <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5">
                  Student limit reached. New student enrollments are blocked (HTTP 402) until your subscription plan is upgraded.
                </p>
              ) : (
                <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
                  ({planData.remainingSlots} remaining)
                </span>
              )}
            </div>
          </div>

          <Link
            href="/settings?tab=billing"
            className={`text-xs font-semibold shrink-0 hover:underline ${
              planData.isLimitReached ? "text-rose-700 dark:text-rose-300" : "text-primary-600 dark:text-primary-400"
            }`}
          >
            {planData.isLimitReached ? "Upgrade Plan →" : "Plan & Limit →"}
          </Link>
        </div>
      )}

      {/* 2. SEARCH & FILTER CONTROLS BAR */}
      <Card className="p-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Input with Debounced Trigger */}
          <div className="relative flex-1 max-w-lg">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by student name, father name, roll number, or phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Filters & View Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Class Filter */}
            <div className="w-44">
              <Select
                id="filterClass"
                value={selectedClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value);
                  setCurrentPage(1);
                }}
                options={classOptions}
              />
            </div>

            {/* Fee Status Filter (Hidden for Teachers) */}
            {!isTeacher && (
              <div className="w-36">
                <Select
                  id="filterFeeStatus"
                  value={feeStatusFilter}
                  onChange={(e) => {
                    setFeeStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: "All Fee Status" },
                    { value: "paid", label: "Paid" },
                    { value: "pending", label: "Pending" },
                    { value: "partial", label: "Partial" },
                    { value: "overdue", label: "Overdue" },
                    { value: "unbilled", label: "Unbilled" },
                  ]}
                />
              </div>
            )}

            {/* View Mode Toggle Buttons */}
            <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setViewMode("table");
                  setCurrentPage(1);
                }}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === "table"
                    ? "bg-white text-primary-600 shadow-xs dark:bg-slate-700 dark:text-white"
                    : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                }`}
                title="Table View"
                aria-label="Table View"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("card");
                  setCurrentPage(1);
                }}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === "card"
                    ? "bg-white text-primary-600 shadow-xs dark:bg-slate-700 dark:text-white"
                    : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                }`}
                title="Card View"
                aria-label="Card View"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Classes Load Warning */}
      {classesError && (
        <Card className="p-3 border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Failed to load class batches: {classesError.message}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetchClasses()} leftIcon={RefreshCw} className="text-xs h-7">
            Retry
          </Button>
        </Card>
      )}

      {/* 3. STUDENT DIRECTORY (Table or Card View) */}
      {isLoadingStudents ? (
        <Card className="p-6">
          <div className="space-y-4 animate-pulse">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
        </Card>
      ) : studentsError ? (
        studentsError.status === 403 ? (
          <AccessDeniedCard
            message={studentsError.message || "You do not have permission to view student records."}
          />
        ) : (
          <Card className="p-8 text-center space-y-4">
            <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
              Error loading students
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">{studentsError.message}</p>
            <Button variant="primary" size="sm" onClick={() => refetchStudents()} leftIcon={RefreshCw}>
              Retry
            </Button>
          </Card>
        )
      ) : studentsList.length === 0 ? (
        /* Empty Search Results State */
        <Card className="py-16 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 mb-3">
            <SearchX className="h-8 w-8" />
          </div>
          <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
            No students found
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            {searchQuery || selectedClass !== "all" || feeStatusFilter !== "all"
              ? "No student records matched your search query or filter selection."
              : canManageStudents
              ? "No students admitted yet. Click 'Admit student' to register your first profile."
              : "No students are currently assigned to your classes."}
          </p>
          <div className="mt-4 flex justify-center space-x-2">
            {(searchQuery || selectedClass !== "all" || feeStatusFilter !== "all") && (
              <Button size="sm" variant="outline" onClick={handleClearFilters}>
                Clear filters
              </Button>
            )}
            {canManageStudents && (
              <Button size="sm" variant="primary" onClick={handleOpenAddModal} leftIcon={UserPlus}>
                Admit student
              </Button>
            )}
          </div>
        </Card>
      ) : viewMode === "table" ? (
        /* 3A. TABLE VIEW */
        <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="cursor-pointer" onClick={() => handleSort("name")}>
                    <div className="flex items-center space-x-1">
                      <span>Student</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => handleSort("rollNumber")}>
                    <div className="flex items-center space-x-1">
                      <span>Roll No</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </TableHead>
                  <TableHead>Class Batch</TableHead>
                  <TableHead>Parent Phone</TableHead>
                  <TableHead className="text-center">Att. Rate</TableHead>
                  {!isTeacher && <TableHead>Fee Status</TableHead>}
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {studentsList.map((student) => {
                  const roll = student.rollNo || student.roll_no || student.rollNumber || "N/A";
                  const fatherName = student.fatherName || student.father_name || "";
                  const className = student.className || student.class_name || "Class Batch";
                  const parentPhone = student.parentPhone || student.parent_phone || student.phone || "N/A";
                  const attRate = student.attendanceRate !== undefined
                    ? Math.round(student.attendanceRate)
                    : student.attendance_percentage !== undefined
                    ? Math.round(student.attendance_percentage)
                    : 100;
                  const feeStatus = (student.feeStatus || student.current_month_fee_status || "pending").toLowerCase();

                  return (
                    <TableRow key={student.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      {/* Avatar & Name */}
                      <TableCell>
                        <div className="flex items-center space-x-3">
                          <Avatar
                            src={resolveStudentPhotoUrl(student.photoUrl || student.photo_url)}
                            name={student.name}
                            size="sm"
                          />
                          <div>
                            <span className="font-heading font-bold text-xs text-slate-900 dark:text-white block">
                              {student.name}
                            </span>
                            <span className="text-[11px] text-slate-400 block">
                              {fatherName ? `S/O ${fatherName}` : "S/O N/A"}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      {/* Roll Number */}
                      <TableCell>
                        <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {roll}
                        </span>
                      </TableCell>

                      {/* Class */}
                      <TableCell>
                        <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                          {className}
                        </span>
                      </TableCell>

                      {/* Parent Phone */}
                      <TableCell>
                        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                          {parentPhone}
                        </span>
                      </TableCell>

                      {/* Attendance Percentage */}
                      <TableCell className="text-center">
                        <span className={`inline-block font-mono text-xs font-bold px-2 py-0.5 rounded-md ${
                          attRate >= 85
                            ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400"
                            : attRate >= 70
                            ? "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400"
                            : "bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400"
                        }`}>
                          {attRate}%
                        </span>
                      </TableCell>

                      {/* Fee Status (Hidden for Teachers) */}
                      {!isTeacher && (
                        <TableCell>
                          <Badge
                            variant={getFeeBadgeVariant(feeStatus)}
                            className="capitalize text-[10px] px-2 py-0.5"
                          >
                            {feeStatus}
                          </Badge>
                        </TableCell>
                      )}

                      {/* Action Buttons */}
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end space-x-1">
                          <button
                            onClick={() => setSelectedStudentId(student.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                            title="View Profile Details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canManageStudents && (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(student)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                                title="Edit Student Profile"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setDeletingStudent(student)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                                title="Delete Student"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      ) : (() => {
        /* 3B. CARD / GRID VIEW */
        const renderStudentCard = (student) => {
          const roll = student.rollNo || student.roll_no || student.rollNumber || "N/A";
          const fatherName = student.fatherName || student.father_name || "";
          const className = student.className || student.class_name || "No class";
          const monthlyFee = student.monthlyFee ?? student.monthly_fee ?? 0;
          const attRate = student.attendanceRate !== undefined
            ? Math.round(student.attendanceRate)
            : student.attendance_percentage !== undefined
            ? Math.round(student.attendance_percentage)
            : 100;
          const feeStatus = (student.feeStatus || student.current_month_fee_status || "pending").toLowerCase();

          return (
            <Card key={student.id} hoverLift={true} className="flex flex-col justify-between">
              <div className="space-y-4">
                {/* Card Header: Avatar & Status */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3">
                    <Avatar
                      src={resolveStudentPhotoUrl(student.photoUrl || student.photo_url)}
                      name={student.name}
                      size="md"
                    />
                    <div>
                      <h3 className="font-heading text-sm font-bold text-slate-900 dark:text-white">
                        {student.name}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Roll #{roll} • {fatherName ? `S/O ${fatherName}` : "S/O N/A"}
                      </p>
                    </div>
                  </div>
                  {!isTeacher && (
                    <Badge
                      variant={getFeeBadgeVariant(feeStatus)}
                      className="capitalize text-[10px]"
                    >
                      {feeStatus}
                    </Badge>
                  )}
                </div>

                {/* Class & Contact Info */}
                <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Class:</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {className}
                    </span>
                  </div>
                  {!isTeacher && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Monthly Fee:</span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        Rs. {new Intl.NumberFormat("en-PK").format(monthlyFee)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Attendance:</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {attRate}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Actions */}
              <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 mt-4">
                <div className="flex items-center space-x-1">
                  {canManageStudents && (
                    <>
                      <button
                        onClick={() => handleOpenEditModal(student)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeletingStudent(student)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedStudentId(student.id)}
                  className="text-xs h-8"
                >
                  View profile
                </Button>
              </div>
            </Card>
          );
        };

        if (isGroupedCardView) {
          return (
            <div className="space-y-8">
              {groupedStudentSections.map((section) => (
                <section key={section.key} className="space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                    <h2 className="font-heading text-sm font-bold text-slate-900 dark:text-white">
                      {section.className}
                      <span className="ml-2 font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                        · {section.students.length}{" "}
                        {section.students.length === 1 ? "student" : "students"}
                      </span>
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                    {section.students.map(renderStudentCard)}
                  </div>
                </section>
              ))}
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {studentsList.map(renderStudentCard)}
          </div>
        );
      })()}

      {/* 4. PAGINATION FOOTER */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="space-y-1 text-center sm:text-left">
            <div>
              Showing{" "}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * activePageSize + 1}
              </span>{" "}
              to{" "}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * activePageSize, totalCount)}
              </span>{" "}
              of{" "}
              <span className="font-bold text-slate-800 dark:text-slate-200">{totalCount}</span>{" "}
              students
            </div>
            {isGroupedCardView && totalCount > 100 && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                {currentPage === 1
                  ? "Showing the first 100 students, use search or pick a class to narrow down."
                  : "Showing up to 100 students per page, use search or pick a class to narrow down."}
              </p>
            )}
          </div>

          <div className="flex items-center space-x-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              leftIcon={ChevronLeft}
              className="h-8 px-2.5 text-xs"
            >
              Previous
            </Button>

            <span className="px-3 py-1 font-semibold text-slate-700 dark:text-slate-300">
              {currentPage} / {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              rightIcon={ChevronRight}
              className="h-8 px-2.5 text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* 5. ADD / EDIT STUDENT MODAL */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        title={editingStudent ? "Edit Student Profile" : "Admit New Student"}
      >
        <form onSubmit={handleSaveStudent} className="space-y-4 text-left">
          {planLimitError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200 space-y-2">
              <div className="flex items-start space-x-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <div>
                  <p className="font-bold">Student Limit Reached (HTTP 402)</p>
                  <p className="mt-0.5 leading-relaxed">{planLimitError}</p>
                </div>
              </div>
              <div>
                <Link
                  href="/settings?tab=billing"
                  className="inline-flex items-center font-bold text-rose-700 dark:text-rose-300 hover:underline"
                >
                  Open Plan &amp; Billing Settings →
                </Link>
              </div>
            </div>
          )}

          {formGeneralError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300 flex items-start space-x-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formGeneralError}</span>
            </div>
          )}

          {/* Full Name & Father Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="name"
              label="Full Name"
              placeholder="e.g. Muhammad Ali"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              error={formErrors.name}
            />
            <Input
              id="fatherName"
              label="Father / Guardian Name"
              placeholder="e.g. Tariq Mahmood"
              value={formData.fatherName}
              onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
              error={formErrors.fatherName}
            />
          </div>

          {/* Roll No & Class */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="rollNo"
              label="Roll Number"
              placeholder="e.g. 57 or next auto-assigned"
              value={formData.rollNo}
              onChange={(e) => setFormData({ ...formData, rollNo: e.target.value })}
              error={formErrors.rollNo}
            />
            <div className="space-y-1.5">
              <Select
                id="classSelect"
                label="Assigned Class Batch"
                value={formData.classId}
                onChange={async (e) => {
                  const cId = e.target.value;
                  const found = classesList.find((c) => String(c.id) === cId);
                  setFormData((prev) => ({
                    ...prev,
                    classId: cId,
                    monthlyFee: found
                      ? found.monthlyFee ?? found.monthly_fee ?? prev.monthlyFee
                      : prev.monthlyFee,
                  }));
                  if (!editingStudent && cId) {
                    try {
                      const res = await studentService.getNextRollNo(cId);
                      if (res?.data?.nextRollNo) {
                        setFormData((prev) =>
                          prev.classId === cId ? { ...prev, rollNo: res.data.nextRollNo } : prev
                        );
                      }
                    } catch {
                      // Ignore roll fetch error
                    }
                  }
                }}
                options={
                  classesLoading && classesList.length === 0
                    ? [{ value: "", label: "Loading classes..." }]
                    : classesList.length === 0
                    ? [
                        {
                          value: "",
                          label: classesError
                            ? "Failed to load classes"
                            : "No classes created yet",
                        },
                      ]
                    : [
                        { value: "", label: "Select class batch..." },
                        ...classesList.map((c) => ({
                          value: String(c.id),
                          label: `${c.name}${c.section ? ` (${c.section})` : ""} - PKR ${c.monthlyFee ?? c.monthly_fee ?? 0}`,
                        })),
                      ]
                }
                error={formErrors.classId}
              />
              {!classesLoading && classesList.length === 0 && (
                <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center justify-between gap-2">
                  <span>
                    {classesError
                      ? "Could not load classes."
                      : "No classes found for this academy."}
                  </span>
                  {classesError ? (
                    <button
                      type="button"
                      onClick={() => refetchClasses()}
                      className="font-semibold underline hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
                    >
                      Retry
                    </button>
                  ) : (
                    <Link
                      href="/classes"
                      onClick={() => setIsFormModalOpen(false)}
                      className="font-semibold underline hover:text-amber-700 dark:hover:text-amber-300 shrink-0"
                    >
                      Create Class →
                    </Link>
                  )}
                </p>
              )}
            </div>
          </div>

          {/* DOB & Gender */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="dateOfBirth"
              type="date"
              label="Date of Birth"
              value={formData.dateOfBirth}
              onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
              error={formErrors.dateOfBirth}
            />
            <Select
              id="gender"
              label="Gender"
              value={formData.gender}
              onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
              options={[
                { value: "male", label: "Male" },
                { value: "female", label: "Female" },
                { value: "other", label: "Other" },
              ]}
              error={formErrors.gender}
            />
          </div>

          {/* Parent Phone & Student Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="parentPhone"
              type="tel"
              label="Parent Mobile / WhatsApp"
              placeholder="0300-1234567"
              value={formData.parentPhone}
              onChange={(e) => setFormData({ ...formData, parentPhone: e.target.value })}
              error={formErrors.parentPhone}
            />
            <Input
              id="phone"
              type="tel"
              label="Student Mobile (Optional)"
              placeholder="0300-1234567"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              error={formErrors.phone}
            />
          </div>

          {/* Address, Monthly Fee & Discount */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <Input
                id="address"
                label="Residential Address"
                placeholder="e.g. Johar Town, Lahore"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                error={formErrors.address}
              />
            </div>
            <Input
              id="monthlyFee"
              type="number"
              label="Monthly Fee (PKR)"
              placeholder="3500"
              value={formData.monthlyFee}
              onChange={(e) => setFormData({ ...formData, monthlyFee: e.target.value })}
              error={formErrors.monthlyFee}
            />
            <Input
              id="discount"
              type="number"
              label="Discount (PKR)"
              placeholder="0"
              value={formData.discount}
              onChange={(e) => setFormData({ ...formData, discount: e.target.value })}
              error={formErrors.discount}
            />
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setIsFormModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
              {editingStudent ? "Save Changes" : "Confirm Admission"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 5B. ONE-TIME PARENT TEMPORARY PASSWORD DIALOG */}
      <Modal
        isOpen={Boolean(createdParentCredentials)}
        onClose={() => {
          setCreatedParentCredentials(null);
          setCopiedTempPassword(false);
        }}
        title="Parent Portal Temporary Password"
      >
        {createdParentCredentials && (
          <div className="space-y-4 text-left">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200 flex items-start space-x-2.5">
              <KeyRound className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p className="leading-relaxed">
                <strong>Shown once only:</strong> This generated temporary password is never stored in the browser and cannot be viewed again after closing this dialog. Share it securely with the parent — they will be required to change it on first login.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Student:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {createdParentCredentials.studentName} (Roll #{createdParentCredentials.rollNo})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Parent Login Phone:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {createdParentCredentials.parentPhone}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <span className="text-slate-500 block">Temporary Password:</span>
                  <span className="font-mono text-sm font-bold text-primary-600 dark:text-primary-400 select-all">
                    {createdParentCredentials.temporaryPassword}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(createdParentCredentials.temporaryPassword);
                      setCopiedTempPassword(true);
                      toast.success("Temporary password copied to clipboard.");
                    } catch {
                      toast.error("Could not copy automatically. Please copy the password manually.");
                    }
                  }}
                  leftIcon={copiedTempPassword ? Check : Copy}
                  className="text-xs shrink-0"
                >
                  {copiedTempPassword ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setCreatedParentCredentials(null);
                  setCopiedTempPassword(false);
                }}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* 6. DELETE CONFIRMATION MODAL */}
      <Modal
        isOpen={Boolean(deletingStudent)}
        onClose={() => setDeletingStudent(null)}
        title="Delete Student Record"
      >
        <div className="space-y-4 text-left">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Are you sure you want to delete{" "}
            <strong className="text-slate-900 dark:text-white">
              {deletingStudent?.name} ({deletingStudent?.rollNo || deletingStudent?.rollNumber})
            </strong>
            ? This student record will be archived.
          </p>

          <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" size="sm" onClick={() => setDeletingStudent(null)} disabled={isDeleting}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmDelete} isLoading={isDeleting}>
              Delete Student
            </Button>
          </div>
        </div>
      </Modal>

      {/* 7. STUDENT DETAIL DRAWER (Slide-in from right) */}
      <AnimatePresence>
        {selectedStudentId && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs cursor-pointer"
              onClick={() => setSelectedStudentId(null)}
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Student details"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#131A2E] shadow-2xl p-6 overflow-y-auto flex flex-col justify-between"
            >
              {isLoadingProfile ? (
                <div className="space-y-4 animate-pulse">
                  <div className="flex items-center space-x-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <Skeleton className="h-12 w-12 rounded-full" />
                    <div className="space-y-1.5 flex-1">
                      <Skeleton className="h-5 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-32 w-full rounded-xl" />
                </div>
              ) : profileError ? (
                <div className="py-12 text-center space-y-4">
                  <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
                    <AlertCircle className="h-6 w-6" />
                  </div>
                  <h3 className="font-heading text-base font-bold text-slate-800 dark:text-slate-200">
                    Failed to load student profile
                  </h3>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">{profileError.message}</p>
                  <div className="flex justify-center space-x-2">
                    <Button variant="outline" size="sm" onClick={() => setSelectedStudentId(null)}>
                      Close
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => refetchProfile()} leftIcon={RefreshCw}>
                      Retry
                    </Button>
                  </div>
                </div>
              ) : !studentProfile ? (
                <div className="py-12 text-center space-y-3">
                  <SearchX className="h-10 w-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Student record not found
                  </p>
                  <Button variant="outline" size="sm" onClick={() => setSelectedStudentId(null)}>
                    Close
                  </Button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Drawer Header */}
                  <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center space-x-3">
                      <div className="relative group">
                        <Avatar
                          src={resolveStudentPhotoUrl(studentProfile.photoUrl || studentProfile.photo_url)}
                          name={studentProfile.name}
                          size="lg"
                        />
                        {canManageStudents && (
                          <button
                            onClick={() => avatarInputRef.current?.click()}
                            disabled={isUploadingPhoto}
                            className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-white"
                            title="Upload Photo"
                          >
                            <Camera className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <div>
                        <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-white">
                          {studentProfile.name}
                        </h3>
                        <p className="text-xs font-mono text-slate-400">
                          Roll: {studentProfile.rollNo || studentProfile.roll_no || studentProfile.rollNumber || "N/A"}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => setSelectedStudentId(null)}
                      aria-label="Close details"
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {/* Drawer Tabs: Profile, Fee Ledger, Exam Results */}
                  <Tabs
                    tabs={[
                      {
                        id: "profile",
                        label: "Profile",
                        content: (
                          <div className="space-y-3.5 text-xs text-left">
                            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                              <span className="text-slate-400">Father Name:</span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {studentProfile.fatherName || studentProfile.father_name || "N/A"}
                              </span>
                            </div>
                            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                              <span className="text-slate-400">Class Batch:</span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {studentProfile.className || studentProfile.class_name || "N/A"}
                              </span>
                            </div>
                            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                              <span className="text-slate-400">Parent Phone:</span>
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {studentProfile.parentPhone || studentProfile.parent_phone || studentProfile.phone || "N/A"}
                              </span>
                            </div>
                            {!isTeacher && (
                              <>
                                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                                  <span className="text-slate-400">Monthly Tuition:</span>
                                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                    Rs. {new Intl.NumberFormat("en-PK").format(studentProfile.monthlyFee ?? studentProfile.monthly_fee ?? 0)}
                                  </span>
                                </div>
                                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                                  <span className="text-slate-400">Discount:</span>
                                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                    Rs. {new Intl.NumberFormat("en-PK").format(studentProfile.discount || 0)}
                                  </span>
                                </div>
                              </>
                            )}
                            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                              <span className="text-slate-400">Address:</span>
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {studentProfile.address || "N/A"}
                              </span>
                            </div>
                            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                              <span className="text-slate-400">Current Month Attendance:</span>
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                {studentProfile.attendanceSummary?.attendance_percentage ??
                                  studentProfile.attendanceSummary?.attendancePercent ??
                                  studentProfile.attendanceRate ??
                                  0}
                                %
                              </span>
                            </div>
                          </div>
                        ),
                      },
                      ...(!isTeacher
                        ? [
                            {
                              id: "fees",
                              label: "Recent Fees",
                              content: (
                                <div className="space-y-2.5 text-xs">
                                  {(() => {
                                    const feeList = studentProfile.feeRecords || studentProfile.recentFees || [];
                                    return Array.isArray(feeList) && feeList.length > 0 ? (
                                      feeList.map((f, i) => (
                                        <div
                                          key={f.id || i}
                                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                                        >
                                          <div>
                                            <p className="font-bold text-slate-800 dark:text-slate-200">
                                              {f.month ? `Month ${f.month}, ${f.year}` : "Tuition Fee"}
                                            </p>
                                            <p className="text-[11px] text-slate-400 font-mono">
                                              Paid: Rs. {Number(f.paidAmount ?? f.paid_amount ?? 0).toLocaleString()} / Rs.{" "}
                                              {Number(f.amount ?? 0).toLocaleString()}
                                            </p>
                                          </div>
                                          <Badge
                                            variant={getFeeBadgeVariant(f.status)}
                                            className="capitalize text-[10px]"
                                          >
                                            {f.status}
                                          </Badge>
                                        </div>
                                      ))
                                    ) : (
                                      <p className="py-6 text-center text-slate-400">No fee records found.</p>
                                    );
                                  })()}
                                </div>
                              ),
                            },
                          ]
                        : []),
                      {
                        id: "results",
                        label: "Exam Results",
                        content: (
                          <div className="space-y-2.5 text-xs">
                            {(() => {
                              const resultsList = studentProfile.examResults || studentProfile.latestResults || [];
                              return Array.isArray(resultsList) && resultsList.length > 0 ? (
                                resultsList.map((r, i) => (
                                  <div
                                    key={r.examId || `${r.exam_name}-${r.subject_name}-${i}`}
                                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                                  >
                                    <div>
                                      <p className="font-bold text-slate-800 dark:text-slate-200">
                                        {r.exam_name || r.examName || "Assessment"}
                                        {r.subject_name ? ` • ${r.subject_name}` : ""}
                                      </p>
                                      <p className="text-[11px] text-slate-400">
                                        Score: {r.marks_obtained ?? r.obtainedMarks}/{r.total_marks ?? r.totalMarks} ({r.percentage}%)
                                      </p>
                                    </div>
                                    <Badge variant={r.isPassed !== false ? "success" : "danger"}>
                                      Grade {r.grade || "A"}
                                    </Badge>
                                  </div>
                                ))
                              ) : (
                                <p className="py-6 text-center text-slate-400">No published results yet.</p>
                              );
                            })()}
                          </div>
                        ),
                      },
                    ]}
                  />
                </div>
              )}

              {/* Drawer Footer Buttons */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  {canManageStudents && studentProfile && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => avatarInputRef.current?.click()}
                      isLoading={isUploadingPhoto}
                      leftIcon={Camera}
                      className="text-xs"
                    >
                      Upload Photo
                    </Button>
                  )}
                </div>

                <div className="flex space-x-2">
                  {canManageStudents && studentProfile && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenEditModal(studentProfile)}
                      leftIcon={Pencil}
                      className="text-xs"
                    >
                      Edit
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => setSelectedStudentId(null)}
                    className="text-xs"
                  >
                    Done
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
