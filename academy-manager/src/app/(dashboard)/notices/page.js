"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Megaphone,
  Plus,
  Search,
  Pin,
  PinOff,
  Pencil,
  Trash2,
  Eye,
  Users,
  BookOpen,
  Clock,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  Loader2,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { Avatar } from "@/components/ui/Avatar";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { noticeService } from "@/services/noticeService";
import { classService } from "@/services/classService";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

const AUDIENCE_META = {
  all: { label: "Everyone", variant: "primary" },
  parents: { label: "Parents", variant: "success" },
  teachers: { label: "Teachers", variant: "info" },
  class: { label: "Class Only", variant: "warning" },
};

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

function mapApiErrors(err) {
  const fieldErrors = {};
  const general = [];
  if (err instanceof ApiError && Array.isArray(err.fieldErrors)) {
    for (const fe of err.fieldErrors) {
      if (fe?.field) {
        fieldErrors[fe.field] = fe.message;
      } else if (fe?.message) {
        general.push(fe.message);
      }
    }
  }
  return {
    fieldErrors,
    generalError: general.length > 0 ? general.join(" ") : err?.message || "Request failed.",
  };
}

export default function NoticesPage() {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();

  const isTeacher = user?.role === "teacher";
  const canViewNotices = !authLoading && Boolean(user) && user.role !== "parent";

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [audienceFilter, setAudienceFilter] = useState("all_filter"); // "all_filter" | "all" | "parents" | "teachers" | "class"
  const [classFilter, setClassFilter] = useState("");
  const [page, setPage] = useState(1);

  // Data States
  const [notices, setNotices] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [classesList, setClassesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState(null);

  // Create / Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState(null);
  const [formState, setFormState] = useState({
    title: "",
    body: "",
    audience: "all",
    classId: "",
    isPinned: false,
  });
  const [formErrors, setFormErrors] = useState({});
  const [formGeneralError, setFormGeneralError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Detail / Readers Modal
  const [detailModal, setDetailModal] = useState({
    open: false,
    loading: false,
    data: null,
    error: "",
  });

  // Delete & Pin States
  const [deletingNotice, setDeletingNotice] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pinningId, setPinningId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch classes for audience="class" picker & filter
  useEffect(() => {
    if (!canViewNotices) return;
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
  }, [canViewNotices]);

  const fetchNotices = useCallback(async () => {
    if (!canViewNotices) return;
    setLoading(true);
    setError("");
    setErrorStatus(null);
    try {
      const res = await noticeService.getNotices({
        audience: audienceFilter !== "all_filter" ? audienceFilter : undefined,
        classId: classFilter ? Number(classFilter) : undefined,
        q: debouncedSearch || undefined,
        page,
        limit: 10,
      });

      const list = Array.isArray(res?.data) ? res.data : res?.data?.notices || [];
      setNotices(list);
      setMeta(
        res?.meta || {
          page,
          limit: 10,
          total: list.length,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(err?.message || "Failed to load notices.");
      setErrorStatus(err?.status || null);
    } finally {
      setLoading(false);
    }
  }, [canViewNotices, audienceFilter, classFilter, debouncedSearch, page]);

  useEffect(() => {
    let ignore = false;
    Promise.resolve().then(() => {
      if (!ignore) {
        fetchNotices();
      }
    });
    return () => {
      ignore = true;
    };
  }, [fetchNotices]);

  const canModifyNotice = useCallback(
    (notice) => {
      if (!user) return false;
      if (user.role === "owner" || user.role === "staff") return true;
      if (user.role === "teacher") {
        return Number(notice?.author?.id) === Number(user.id);
      }
      return false;
    },
    [user]
  );

  const openCreateModal = () => {
    setEditingNotice(null);
    setFormErrors({});
    setFormGeneralError("");
    setFormState({
      title: "",
      body: "",
      audience: isTeacher ? "class" : "all",
      classId: isTeacher && classesList[0]?.id ? String(classesList[0].id) : "",
      isPinned: false,
    });
    setIsFormOpen(true);
  };

  const openEditModal = (notice) => {
    setEditingNotice(notice);
    setFormErrors({});
    setFormGeneralError("");
    setFormState({
      title: notice.title || "",
      body: notice.body || "",
      audience: isTeacher ? "class" : notice.audience || "all",
      classId: notice.classId ? String(notice.classId) : "",
      isPinned: Boolean(notice.isPinned),
    });
    setIsFormOpen(true);
  };

  const handleSaveNotice = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errs = {};
    if (formState.title.trim().length < 3) {
      errs.title = "Title must be at least 3 characters.";
    }
    if (formState.body.trim().length < 5) {
      errs.body = "Notice body must be at least 5 characters.";
    }
    if (formState.audience === "class" && !formState.classId) {
      errs.classId = "Please select a target class.";
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setIsSubmitting(true);
    setFormErrors({});
    setFormGeneralError("");

    const payload = {
      title: formState.title.trim(),
      body: formState.body.trim(),
      audience: isTeacher ? "class" : formState.audience,
      classId:
        (isTeacher || formState.audience === "class") && formState.classId
          ? Number(formState.classId)
          : null,
      isPinned: Boolean(formState.isPinned),
    };

    try {
      if (editingNotice) {
        await noticeService.updateNotice(editingNotice.id, payload);
        toast.success("Notice updated successfully.");
      } else {
        await noticeService.createNotice(payload);
        toast.success("Notice published successfully.");
      }
      setIsFormOpen(false);
      fetchNotices();
    } catch (err) {
      const mapped = mapApiErrors(err);
      setFormErrors(mapped.fieldErrors);
      setFormGeneralError(mapped.generalError);
      if (Object.keys(mapped.fieldErrors).length === 0) {
        toast.error(mapped.generalError);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenDetail = async (noticeId) => {
    setDetailModal({ open: true, loading: true, data: null, error: "" });
    try {
      const res = await noticeService.getNoticeById(noticeId);
      setDetailModal({ open: true, loading: false, data: res?.data || res, error: "" });
      fetchNotices();
    } catch (err) {
      setDetailModal({
        open: true,
        loading: false,
        data: null,
        error: err?.message || "Failed to load notice details.",
      });
    }
  };

  const handleTogglePin = async (notice) => {
    if (pinningId) return;
    setPinningId(notice.id);
    try {
      const res = await noticeService.togglePin(notice.id, { isPinned: !notice.isPinned });
      toast.success(res?.data?.message || (notice.isPinned ? "Notice unpinned." : "Notice pinned."));
      fetchNotices();
    } catch (err) {
      toast.error(err?.message || "Failed to update pin status.");
    } finally {
      setPinningId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingNotice || isDeleting) return;
    setIsDeleting(true);
    try {
      await noticeService.deleteNotice(deletingNotice.id);
      toast.success("Notice deleted.");
      setDeletingNotice(null);
      fetchNotices();
    } catch (err) {
      toast.error(err?.message || "Failed to delete notice.");
    } finally {
      setIsDeleting(false);
    }
  };

  const audienceOptions = useMemo(() => {
    if (isTeacher) {
      return [{ value: "class", label: "Assigned Class Only" }];
    }
    return [
      { value: "all", label: "Everyone (Parents & Teachers)" },
      { value: "parents", label: "Parents Only" },
      { value: "teachers", label: "Teachers Only" },
      { value: "class", label: "Specific Class" },
    ];
  }, [isTeacher]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Megaphone className="h-7 w-7 text-primary-600 dark:text-primary-400" />
            <span>Notices &amp; Circulars</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isTeacher
              ? "View academy announcements and publish notices to your assigned classes."
              : "Publish pinned announcements, parent notices, and class-specific circulars with read receipts."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchNotices}
            disabled={loading}
            leftIcon={RefreshCw}
            className="text-xs"
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            leftIcon={Plus}
            className="text-xs shadow-md shadow-primary-500/20"
          >
            Publish Notice
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notices by title or content..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="w-full md:w-44">
              <select
                value={audienceFilter}
                onChange={(e) => {
                  setAudienceFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="all_filter">All Audiences</option>
                <option value="all">Everyone</option>
                {!isTeacher && <option value="parents">Parents</option>}
                <option value="teachers">Teachers</option>
                <option value="class">Specific Class</option>
              </select>
            </div>

            <div className="w-full md:w-52">
              <select
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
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
          </div>
        </CardContent>
      </Card>

      {/* Notice Board List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={`notice-skel-${idx}`} className="p-5">
              <div className="space-y-3 animate-pulse">
                <div className="flex justify-between">
                  <Skeleton className="h-5 w-64 rounded" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-4 w-full rounded" />
                <Skeleton className="h-4 w-3/4 rounded" />
              </div>
            </Card>
          ))}
        </div>
      ) : error ? (
        errorStatus === 403 ? (
          <AccessDeniedCard
            message={error || "You do not have permission to view notices."}
          />
        ) : (
          <Card className="p-8 text-center space-y-3 border-rose-200 dark:border-rose-900/50">
            <AlertCircle className="h-8 w-8 text-rose-500 mx-auto" />
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchNotices}>
              Try Again
            </Button>
          </Card>
        )
      ) : notices.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Megaphone className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">No notices found</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            No announcements match the selected filters. Publish a notice to communicate with parents or teachers.
          </p>
          <Button variant="primary" size="sm" onClick={openCreateModal} leftIcon={Plus}>
            Publish First Notice
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {notices.map((notice) => {
            const aud = AUDIENCE_META[notice.audience] || AUDIENCE_META.all;
            const editable = canModifyNotice(notice);

            return (
              <Card
                key={notice.id}
                className={cn(
                  "p-5 transition-all hover:shadow-md",
                  notice.isPinned &&
                    "border-amber-300/80 bg-amber-50/30 dark:border-amber-800/50 dark:bg-amber-950/10"
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {notice.isPinned && (
                        <Badge variant="warning" className="text-[10px] font-bold flex items-center gap-1">
                          <Pin className="h-3 w-3" /> Pinned
                        </Badge>
                      )}
                      <Badge variant={aud.variant} className="text-[10px] font-semibold">
                        {aud.label}
                      </Badge>
                      {notice.className && (
                        <Badge variant="neutral" className="text-[10px] flex items-center gap-1">
                          <BookOpen className="h-3 w-3" /> {notice.className}
                        </Badge>
                      )}
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {formatDateTime(notice.createdAt)}
                      </span>
                    </div>

                    <h3
                      onClick={() => handleOpenDetail(notice.id)}
                      className="font-heading text-base font-bold text-slate-900 dark:text-white hover:text-primary-600 dark:hover:text-primary-400 cursor-pointer"
                    >
                      {notice.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line line-clamp-3">
                      {notice.body}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        By <strong className="text-slate-700 dark:text-slate-200">{notice.author?.name || "Academy"}</strong>{" "}
                        <span className="capitalize">({notice.author?.role || "staff"})</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                        <Eye className="h-3.5 w-3.5" /> {notice.readCount ?? 0} Read{notice.readCount === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenDetail(notice.id)}
                      leftIcon={Eye}
                      className="text-xs h-8 px-2.5"
                    >
                      Details
                    </Button>

                    {editable && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleTogglePin(notice)}
                          disabled={pinningId === notice.id}
                          title={notice.isPinned ? "Unpin notice" : "Pin notice"}
                          className="h-8 w-8 p-0 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                        >
                          {pinningId === notice.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : notice.isPinned ? (
                            <PinOff className="h-4 w-4" />
                          ) : (
                            <Pin className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(notice)}
                          title="Edit notice"
                          className="h-8 w-8 p-0 text-slate-500 hover:text-primary-600"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeletingNotice(notice)}
                          title="Delete notice"
                          className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-500">
            Page {meta.page} of {meta.totalPages} ({meta.total} total notices)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              leftIcon={ChevronLeft}
              className="h-8 text-xs"
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= meta.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="h-8 text-xs"
            >
              Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* Create / Edit Notice Modal */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => !isSubmitting && setIsFormOpen(false)}
        title={editingNotice ? "Edit Notice" : "Publish New Notice"}
        className="max-w-lg"
      >
        <form onSubmit={handleSaveNotice} className="space-y-4 pt-2">
          {formGeneralError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formGeneralError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Notice Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={formState.title}
              onChange={(e) => setFormState({ ...formState, title: e.target.value })}
              placeholder="e.g. Monthly Test Schedule for October"
              className={cn(
                "w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500",
                formErrors.title && "border-rose-500"
              )}
            />
            {formErrors.title && <p className="mt-1 text-xs text-rose-500">{formErrors.title}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Target Audience
              </label>
              <select
                value={isTeacher ? "class" : formState.audience}
                disabled={isTeacher}
                onChange={(e) => setFormState({ ...formState, audience: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-60"
              >
                {audienceOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {formErrors.audience && <p className="mt-1 text-xs text-rose-500">{formErrors.audience}</p>}
            </div>

            {(isTeacher || formState.audience === "class") && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Class <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formState.classId}
                  onChange={(e) => setFormState({ ...formState, classId: e.target.value })}
                  className={cn(
                    "w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500",
                    formErrors.classId && "border-rose-500"
                  )}
                >
                  <option value="">Select Class...</option>
                  {classesList.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                      {cls.section ? ` - ${cls.section}` : ""}
                    </option>
                  ))}
                </select>
                {formErrors.classId && <p className="mt-1 text-xs text-rose-500">{formErrors.classId}</p>}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Message Content <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={5}
              value={formState.body}
              onChange={(e) => setFormState({ ...formState, body: e.target.value })}
              placeholder="Write clear details for parents, teachers, or students..."
              className={cn(
                "w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500",
                formErrors.body && "border-rose-500"
              )}
            />
            {formErrors.body && <p className="mt-1 text-xs text-rose-500">{formErrors.body}</p>}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={formState.isPinned}
              onChange={(e) => setFormState({ ...formState, isPinned: e.target.checked })}
              className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
            />
            <span>Pin this notice to the top of the notice board</span>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => setIsFormOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              disabled={isSubmitting}
            >
              {editingNotice ? "Save Changes" : "Publish Notice"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Notice Details & Read Receipts Modal */}
      <Modal
        isOpen={detailModal.open}
        onClose={() => setDetailModal({ open: false, loading: false, data: null, error: "" })}
        title="Notice Details & Read Receipts"
        className="max-w-xl"
      >
        {detailModal.loading ? (
          <div className="py-10 text-center text-xs text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary-600" />
            Loading notice...
          </div>
        ) : detailModal.error ? (
          <div className="py-8 text-center text-xs text-rose-500">{detailModal.error}</div>
        ) : detailModal.data ? (
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              {detailModal.data.isPinned && (
                <Badge variant="warning" className="text-[10px]">
                  Pinned
                </Badge>
              )}
              <Badge variant={(AUDIENCE_META[detailModal.data.audience] || AUDIENCE_META.all).variant}>
                {(AUDIENCE_META[detailModal.data.audience] || AUDIENCE_META.all).label}
              </Badge>
              {detailModal.data.className && (
                <Badge variant="neutral">{detailModal.data.className}</Badge>
              )}
            </div>

            <div>
              <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-white">
                {detailModal.data.title}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Posted by {detailModal.data.author?.name || "Academy"} ({detailModal.data.author?.role}) on{" "}
                {formatDateTime(detailModal.data.createdAt)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line">
              {detailModal.data.body}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-emerald-500" />
                  Read Receipts ({detailModal.data.readCount ?? 0})
                </span>
              </div>

              {Array.isArray(detailModal.data.recentReaders) && detailModal.data.recentReaders.length > 0 ? (
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                  {detailModal.data.recentReaders.map((reader) => (
                    <div
                      key={`${reader.userId}-${reader.readAt}`}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Avatar name={reader.name} size="sm" />
                        <div>
                          <p className="font-semibold text-slate-800 dark:text-slate-100">{reader.name}</p>
                          <p className="text-[10px] text-slate-400 capitalize">{reader.role}</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" /> {formatDateTime(reader.readAt)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-2">No readers recorded yet.</p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingNotice)}
        onClose={() => !isDeleting && setDeletingNotice(null)}
        title="Delete Notice"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to permanently delete{" "}
            <strong className="text-slate-900 dark:text-white">&ldquo;{deletingNotice?.title}&rdquo;</strong>? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDeletingNotice(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeleting}
              disabled={isDeleting}
              onClick={handleConfirmDelete}
            >
              Delete Notice
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
