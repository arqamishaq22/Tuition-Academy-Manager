"use client";

import { useState, useMemo, useEffect, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme } from "@/components/ThemeProvider";
import {
  User,
  Building2,
  Wallet,
  BookOpen,
  Users,
  Bell,
  Palette,
  CreditCard,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Check,
  Upload,
  AlertCircle,
  Sparkles,
  Shield,
  Lock,
  Sun,
  Moon,
  Laptop,
  MessageCircle,
  Mail,
  Phone,
  MapPin,
  Camera,
  UserPlus,
  GraduationCap,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Copy,
  CheckCircle2,
  XCircle,
  LogOut,
  ExternalLink,
  Search,
  ChevronLeft,
  ChevronRight,
  Smartphone,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { cn, formatPKR } from "@/lib/utils";
import { ApiError } from "@/lib/api";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { settingsService } from "@/services/settingsService";
import { classService } from "@/services/classService";
import { authService } from "@/services/authService";
import { dashboardService } from "@/services/dashboardService";

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1").replace(
  /\/api\/v1\/?$/,
  ""
);

function resolveMediaUrl(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_ORIGIN}${url.startsWith("/") ? "" : "/"}${url}`;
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

const SETTINGS_SECTIONS = [
  { id: "account", label: "Owner Profile", icon: User },
  { id: "profile", label: "Academy Profile", icon: Building2 },
  { id: "fee", label: "Fee Settings", icon: Wallet },
  { id: "classes", label: "Classes & Subjects", icon: BookOpen },
  { id: "team", label: "Team & Staff", icon: Users },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "login-activity", label: "Login Activity", icon: ShieldCheck },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "billing", label: "Plan & Billing", icon: CreditCard },
];

function SettingsContent() {
  const { theme, setTheme } = useTheme();
  const { user, academy, loading: authLoading, updateUserData } = useAuth();
  const isOwner = !authLoading && user?.role === "owner";
  const canViewSettings = !authLoading && (user?.role === "owner" || user?.role === "staff");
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
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const fileInputRef = useRef(null);

  const resolveTab = (tab) => {
    if (tab === "account" || tab === "owner" || tab === "my-profile") return "account";
    if (tab === "profile" || tab === "academy") return "profile";
    if (tab && SETTINGS_SECTIONS.some((s) => s.id === tab)) return tab;
    return "account";
  };

  // Active settings section (defaults to account/owner profile or tab from query)
  const [activeSection, setActiveSection] = useState(() => resolveTab(tabParam));
  const [prevTabParam, setPrevTabParam] = useState(tabParam);

  if (tabParam !== prevTabParam) {
    setPrevTabParam(tabParam);
    setActiveSection(resolveTab(tabParam));
  }

  // User Profile Form State
  const [prevUser, setPrevUser] = useState(user);
  const [userProfileForm, setUserProfileForm] = useState(() => ({
    name: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
  }));

  if (user && user !== prevUser) {
    setPrevUser(user);
    setUserProfileForm({
      name: user.name || "",
      phone: user.phone || "",
      email: user.email || "",
    });
  }
  const [isSavingUserProfile, setIsSavingUserProfile] = useState(false);

  // Security / Password Form State
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState({});

  const handleSaveUserProfile = async (e) => {
    e.preventDefault();
    if (!userProfileForm.name.trim()) {
      showError("Validation Error", "Full Name is required.");
      return;
    }
    setIsSavingUserProfile(true);
    try {
      const res = await authService.updateMe({
        name: userProfileForm.name.trim(),
        phone: userProfileForm.phone.trim() || undefined,
      });
      if (res?.data?.user && updateUserData) {
        updateUserData(res.data.user);
      }
      showSuccess("Profile Updated", "Your personal details have been saved.");
    } catch (err) {
      showError("Update Failed", err.message || "Failed to update profile.");
    } finally {
      setIsSavingUserProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!passwordForm.currentPassword) {
      errs.currentPassword = "Current password is required.";
    }
    if (!passwordForm.newPassword) {
      errs.newPassword = "New password is required.";
    } else if (passwordForm.newPassword.length < 8) {
      errs.newPassword = "Password must be at least 8 characters.";
    } else if (!/^(?=.*[A-Za-z])(?=.*\d)/.test(passwordForm.newPassword)) {
      errs.newPassword = "Password must contain at least one letter and one number.";
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      errs.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(errs).length > 0) {
      setPasswordErrors(errs);
      return;
    }

    setPasswordErrors({});
    setIsChangingPassword(true);
    try {
      await authService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      showSuccess("Password Updated", "Your password has been changed successfully.");
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      showError("Password Update Failed", err.message || "Failed to change password.");
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Loading states
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  // Master settings data
  const [savedSettings, setSavedSettings] = useState({
    profile: {
      name: "",
      address: "",
      city: "Lahore",
      phone: "",
      email: "",
      logoUrl: "",
    },
    fees: {
      feeDueDay: 10,
      lateFeeEnabled: true,
      lateFeeAmount: 300,
      reminderTemplate:
        "Assalam o Alaikum, fee of Rs {amount} for {student} is due on {dueDate}. Please clear dues for {month}. - {academy}",
    },
    notifications: {
      whatsappReminders: true,
      absentAlerts: true,
      weeklyReports: false,
    },
    plan: {
      currentPlan: "free_pilot",
      currentStudents: 0,
      maxStudents: 50,
      usagePercent: 0,
    },
  });

  const [currentSettings, setCurrentSettings] = useState(savedSettings);

  // Team, Plan & Classes live states
  const [teamList, setTeamList] = useState([]);
  const [classesList, setClassesList] = useState([]);
  const [planDetails, setPlanDetails] = useState(null);
  const [profileErrors, setProfileErrors] = useState({});
  const [settingsError, setSettingsError] = useState("");
  const [settingsErrorStatus, setSettingsErrorStatus] = useState(null);

  // New team member modal & one-time credential dialog state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "teacher",
    subject: "",
    qualification: "",
    salary: "",
  });
  const [inviteErrors, setInviteErrors] = useState({});
  const [inviteGeneralError, setInviteGeneralError] = useState("");
  const [createdStaffCredentials, setCreatedStaffCredentials] = useState(null);
  const [copiedStaffPassword, setCopiedStaffPassword] = useState(false);
  const [updatingTeamId, setUpdatingTeamId] = useState(null);
  const [deletingMember, setDeletingMember] = useState(null);
  const [isDeletingMember, setIsDeletingMember] = useState(false);

  // Login Activity section states (Owner only)
  const [loginActivities, setLoginActivities] = useState([]);
  const [loginPagination, setLoginPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [currentlySignedIn, setCurrentlySignedIn] = useState(0);
  const [activeLoginUsers, setActiveLoginUsers] = useState(0);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginSearch, setLoginSearch] = useState("");
  const [debouncedLoginSearch, setDebouncedLoginSearch] = useState("");
  const [loginRoleFilter, setLoginRoleFilter] = useState("");
  const [loginDateFilter, setLoginDateFilter] = useState("");
  const [loginPage, setLoginPage] = useState(1);

  // New class modal state
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState(false);
  const [isAddingClass, setIsAddingClass] = useState(false);
  const [newClassForm, setNewClassForm] = useState({
    name: "",
    section: "A",
    monthlyFee: 5000,
    subjects: "",
  });

  // Fetch live settings, plan details, and team from API
  const loadAllSettings = useCallback(async (showLoading = false) => {
    if (!canViewSettings) {
      setIsLoading(false);
      return;
    }
    if (showLoading) {
      setIsLoading(true);
    }
    setSettingsError("");
    setSettingsErrorStatus(null);
    try {
      const [settingsRes, planRes, teamRes, classesRes] = await Promise.all([
        settingsService.getSettings(),
        settingsService.getPlan().catch(() => ({ data: null })),
        settingsService.getTeam().catch(() => ({ data: [] })),
        classService.getClasses({ limit: 100 }).catch(() => ({ data: { classes: [] } })),
      ]);

      const sData = settingsRes.data;
      const pData = planRes?.data || null;
      setPlanDetails(pData);

      const initial = {
        profile: {
          name: sData.profile?.name || "",
          address: sData.profile?.address || "",
          city: sData.profile?.city || "Lahore",
          phone: sData.profile?.phone || "",
          email: sData.profile?.email || "",
          logoUrl: sData.profile?.logoUrl || "",
        },
        fees: {
          feeDueDay: Number(sData.fees?.feeDueDay || 10),
          lateFeeEnabled: Boolean(sData.fees?.lateFeeEnabled),
          lateFeeAmount: Number(sData.fees?.lateFeeAmount || 0),
          reminderTemplate:
            sData.fees?.reminderTemplate ||
            "Assalam o Alaikum, fee of Rs {amount} for {student} is due on {dueDate}. Please clear dues for {month}. - {academy}",
        },
        notifications: {
          whatsappReminders: Boolean(sData.notifications?.whatsappReminders ?? true),
          absentAlerts: Boolean(sData.notifications?.absentAlerts ?? true),
          weeklyReports: Boolean(sData.notifications?.weeklyReports ?? false),
        },
        plan: {
          currentPlan: pData?.currentPlan || sData.plan?.currentPlan || "free_pilot",
          currentStudents: pData?.currentStudents ?? sData.plan?.currentStudents ?? 0,
          maxStudents: pData?.studentLimit ?? sData.plan?.maxStudents ?? 50,
          usagePercent: pData?.usagePercent ?? sData.plan?.usagePercent ?? 0,
          remainingSlots: pData?.remainingSlots ?? null,
          isLimitReached: Boolean(pData?.isLimitReached ?? sData.plan?.isLimitReached),
        },
      };

      setSavedSettings(initial);
      setCurrentSettings(initial);
      setTeamList(teamRes.data?.team || teamRes.data || []);
      setClassesList(classesRes.data?.classes || classesRes.data || []);
    } catch (err) {
      setSettingsError(err?.message || "Failed to load settings.");
      setSettingsErrorStatus(err?.status || null);
      showError(err?.message || "Failed to load settings.");
    } finally {
      setIsLoading(false);
    }
  }, [canViewSettings, showError]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedLoginSearch(loginSearch.trim());
      setLoginPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [loginSearch]);

  const fetchLoginActivity = useCallback(async () => {
    if (!isOwner || activeSection !== "login-activity") return;
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await dashboardService.getLoginActivity({
        page: loginPage,
        limit: 15,
        role: loginRoleFilter || undefined,
        date: loginDateFilter || undefined,
        search: debouncedLoginSearch || undefined,
      });
      if (res?.data) {
        setLoginActivities(res.data.items || []);
        setLoginPagination(res.data.pagination || { page: 1, limit: 15, total: 0, totalPages: 1 });
        setCurrentlySignedIn(res.data.currentlySignedIn || 0);
        setActiveLoginUsers(res.data.activeUsers || 0);
      }
    } catch (err) {
      setLoginError(err?.message || "Failed to load portal login activity.");
    } finally {
      setLoginLoading(false);
    }
  }, [isOwner, activeSection, loginPage, loginRoleFilter, loginDateFilter, debouncedLoginSearch]);

  useEffect(() => {
    let ignore = false;
    Promise.resolve().then(() => {
      if (!ignore) {
        fetchLoginActivity();
      }
    });
    return () => {
      ignore = true;
    };
  }, [fetchLoginActivity]);

  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      if (isMounted) {
        await loadAllSettings();
      }
    };
    init();
    return () => {
      isMounted = false;
    };
  }, [loadAllSettings]);

  // Detect unsaved changes by JSON comparison
  const hasUnsavedChanges = useMemo(() => {
    return (
      JSON.stringify(savedSettings.profile) !== JSON.stringify(currentSettings.profile) ||
      JSON.stringify(savedSettings.fees) !== JSON.stringify(currentSettings.fees) ||
      JSON.stringify(savedSettings.notifications) !== JSON.stringify(currentSettings.notifications)
    );
  }, [savedSettings, currentSettings]);

  // Save changes handler
  const handleSaveChanges = async () => {
    if (!isOwner) {
      showError("Owner Only", "Only the academy owner can update academy settings.");
      return;
    }
    setIsSaving(true);
    setProfileErrors({});
    try {
      // 1. Profile update if changed
      if (JSON.stringify(savedSettings.profile) !== JSON.stringify(currentSettings.profile)) {
        const updatedProf = await settingsService.updateProfile({
          name: currentSettings.profile.name.trim(),
          address: currentSettings.profile.address?.trim() || null,
          city: currentSettings.profile.city?.trim() || "Lahore",
          phone: currentSettings.profile.phone?.trim() || null,
          email: currentSettings.profile.email?.trim() || null,
        });
        if (updateUserData) {
          updateUserData(null, {
            name: updatedProf.data?.name || currentSettings.profile.name.trim(),
            city: updatedProf.data?.city || currentSettings.profile.city,
          });
        }
      }

      // 2. Fee settings update if changed
      if (JSON.stringify(savedSettings.fees) !== JSON.stringify(currentSettings.fees)) {
        await settingsService.updateFees({
          feeDueDay: Number(currentSettings.fees.feeDueDay),
          lateFeeEnabled: Boolean(currentSettings.fees.lateFeeEnabled),
          lateFeeAmount: Number(currentSettings.fees.lateFeeAmount),
          reminderTemplate: currentSettings.fees.reminderTemplate,
        });
      }

      // 3. Notification settings update if changed
      if (JSON.stringify(savedSettings.notifications) !== JSON.stringify(currentSettings.notifications)) {
        await settingsService.updateNotifications(currentSettings.notifications);
      }

      setSavedSettings(JSON.parse(JSON.stringify(currentSettings)));
      showSuccess("Settings Saved", "Your academy preferences have been successfully updated.");
    } catch (err) {
      const mapped = mapApiErrors(err);
      setProfileErrors(mapped.fieldErrors);
      showError(mapped.generalError || "Failed to save settings.");
    } finally {
      setIsSaving(false);
    }
  };

  // Discard changes handler
  const handleDiscardChanges = () => {
    setProfileErrors({});
    setCurrentSettings(JSON.parse(JSON.stringify(savedSettings)));
    showInfo("Changes Discarded", "Reverted uncommitted changes.");
  };

  // Logo File Upload
  const handleLogoFileChange = async (e) => {
    if (!isOwner) {
      showError("Owner Only", "Only the academy owner can change the academy logo.");
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showError("Please select a valid image file (PNG, JPG, WEBP).");
      return;
    }

    setIsUploadingLogo(true);
    try {
      const res = await settingsService.uploadLogo(file);
      const newLogoUrl = res.data?.logoUrl || res.data?.url;
      setCurrentSettings((prev) => ({
        ...prev,
        profile: { ...prev.profile, logoUrl: newLogoUrl },
      }));
      setSavedSettings((prev) => ({
        ...prev,
        profile: { ...prev.profile, logoUrl: newLogoUrl },
      }));
      if (updateUserData) {
        updateUserData(null, { logoUrl: newLogoUrl });
      }
      showSuccess("Logo Uploaded", "Academy crest updated successfully.");
    } catch (err) {
      showError(err.message || "Failed to upload logo.");
    } finally {
      setIsUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Add Class
  const handleAddClass = async (e) => {
    e.preventDefault();
    if (!newClassForm.name.trim()) return;

    setIsAddingClass(true);
    try {
      await classService.createClass({
        name: newClassForm.name.trim(),
        section: newClassForm.section.trim() || "A",
        monthlyFee: Number(newClassForm.monthlyFee || 5000),
      });

      showSuccess("Class Added", `${newClassForm.name} added to your curriculum list.`);
      setIsAddClassModalOpen(false);
      setNewClassForm({ name: "", section: "A", monthlyFee: 5000, subjects: "" });
      const classesRes = await classService.getClasses({ limit: 100 });
      setClassesList(classesRes.data?.classes || classesRes.data || []);
    } catch (err) {
      showError(err.message || "Failed to add class.");
    } finally {
      setIsAddingClass(false);
    }
  };

  // Remove Class
  const handleRemoveClass = async (id) => {
    if (!window.confirm("Are you sure you want to delete this class?")) return;
    try {
      await classService.deleteClass(id);
      showSuccess("Class Removed", "Class deleted successfully.");
      setClassesList((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      showError(err.message || "Failed to delete class.");
    }
  };

  // Invite Team Member
  const handleInviteMember = async (e) => {
    e.preventDefault();
    if (!isOwner || isInviting) return;
    setInviteErrors({});
    setInviteGeneralError("");

    const errs = {};
    if (inviteForm.name.trim().length < 3) {
      errs.name = "Name must be at least 3 characters.";
    }
    if (!inviteForm.email.trim()) {
      errs.email = "Email is required.";
    }
    if (inviteForm.phone.trim().length < 10) {
      errs.phone = "Phone number must be at least 10 digits.";
    }
    if (Object.keys(errs).length > 0) {
      setInviteErrors(errs);
      return;
    }

    setIsInviting(true);
    try {
      const roleVal = inviteForm.role.toLowerCase() === "staff" ? "staff" : "teacher";
      const res = await settingsService.inviteTeamMember({
        name: inviteForm.name.trim(),
        email: inviteForm.email.trim(),
        phone: inviteForm.phone.trim(),
        role: roleVal,
        subject: roleVal === "teacher" ? inviteForm.subject.trim() || null : null,
        qualification: roleVal === "teacher" ? inviteForm.qualification.trim() || null : null,
        salary: roleVal === "teacher" && inviteForm.salary !== "" ? Number(inviteForm.salary) : null,
      });

      const invitedUser = res?.data?.user;
      const tempPass = res?.data?.temporaryPassword;
      const invLink = res?.data?.inviteLink;

      showSuccess("Staff Invited", `${inviteForm.name.trim()} added to academy staff.`);
      setIsInviteModalOpen(false);
      setInviteForm({
        name: "",
        email: "",
        phone: "",
        role: "teacher",
        subject: "",
        qualification: "",
        salary: "",
      });

      if (tempPass) {
        setCopiedStaffPassword(false);
        setCreatedStaffCredentials({
          name: invitedUser?.name || inviteForm.name.trim(),
          email: invitedUser?.email || inviteForm.email.trim(),
          phone: invitedUser?.phone || inviteForm.phone.trim(),
          role: invitedUser?.role || roleVal,
          temporaryPassword: tempPass,
          inviteLink: invLink || null,
        });
      }

      const teamRes = await settingsService.getTeam();
      setTeamList(teamRes.data?.team || teamRes.data || []);
    } catch (err) {
      const mapped = mapApiErrors(err);
      setInviteErrors(mapped.fieldErrors);
      setInviteGeneralError(mapped.generalError);
      if (Object.keys(mapped.fieldErrors).length === 0) {
        showError(mapped.generalError || "Failed to invite team member.");
      }
    } finally {
      setIsInviting(false);
    }
  };

  // Toggle Team Member Active Status or Role
  const handleUpdateMember = async (member, patchData) => {
    if (!isOwner || updatingTeamId) return;
    const memberId = member.id || member.user_id;
    setUpdatingTeamId(memberId);
    try {
      const res = await settingsService.updateTeamMember(memberId, patchData);
      showSuccess("Staff Updated", res?.data?.message || `${member.name} updated.`);
      const teamRes = await settingsService.getTeam();
      setTeamList(teamRes.data?.team || teamRes.data || []);
    } catch (err) {
      showError(err.message || "Failed to update team member.");
    } finally {
      setUpdatingTeamId(null);
    }
  };

  // Remove Team Member
  const handleConfirmRemoveMember = async () => {
    if (!deletingMember || isDeletingMember || !isOwner) return;
    const memberId = deletingMember.id || deletingMember.user_id;
    setIsDeletingMember(true);
    try {
      await settingsService.deleteTeamMember(memberId);
      showSuccess("Staff Removed", "Team member access revoked.");
      setDeletingMember(null);
      setTeamList((prev) => prev.filter((m) => m.id !== memberId && m.user_id !== memberId));
    } catch (err) {
      showError(err.message || "Failed to remove staff member.");
    } finally {
      setIsDeletingMember(false);
    }
  };

  if (!authLoading && !canViewSettings) {
    return (
      <AccessDeniedCard
        title="Access Denied (403 Forbidden)"
        message="Academy settings are accessible only to Academy Owners and Staff."
      />
    );
  }

  if (settingsError && settingsErrorStatus === 403) {
    return (
      <AccessDeniedCard
        title="Access Denied (403 Forbidden)"
        message={settingsError}
      />
    );
  }

  return (
    <div className="space-y-6 pb-28 md:pb-20">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Academy Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure your coaching center identity, billing parameters, faculty access, and automated communications.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => loadAllSettings(true)}
          disabled={isLoading}
          isLoading={isLoading}
          leftIcon={RefreshCw}
          className="self-start sm:self-auto min-h-[44px]"
        >
          Reload
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="h-64 rounded-2xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
          <div className="lg:col-span-3 h-96 rounded-2xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
        </div>
      ) : (
        /* 2. Main Two-Column Layout (Sidebar Menu on left, Content on right) */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Left Column: Settings Navigation Menu */}
          <div className="lg:col-span-1">
            {/* Mobile Horizontal Scrollable Tab Bar */}
            <div className="block lg:hidden overflow-x-auto pb-2 -mx-4 px-4 scrollbar-none">
              <div className="flex items-center gap-2 min-w-max">
                {SETTINGS_SECTIONS.map((sec) => {
                  const Icon = sec.icon;
                  const isActive = activeSection === sec.id;
                  const label = sec.id === "account" ? (user?.role === "owner" ? "Owner Profile" : "My Profile") : sec.label;
                  return (
                    <button
                      key={sec.id}
                      onClick={() => setActiveSection(sec.id)}
                      className={cn(
                        "flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all min-h-[44px]",
                        isActive
                          ? "bg-primary-600 text-white shadow-xs"
                          : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop Vertical Menu Card */}
            <Card className="hidden lg:block p-2 border border-slate-200 dark:border-slate-800">
              <nav className="space-y-1">
                {SETTINGS_SECTIONS.map((sec) => {
                  const Icon = sec.icon;
                  const isActive = activeSection === sec.id;
                  const label = sec.id === "account" ? (user?.role === "owner" ? "Owner Profile" : "My Profile") : sec.label;
                  return (
                    <button
                      key={sec.id}
                      onClick={() => setActiveSection(sec.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-all text-left min-h-[44px]",
                        isActive
                          ? "bg-primary-50 text-primary-700 dark:bg-primary-950/60 dark:text-primary-300"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="flex-1">{label}</span>
                    </button>
                  );
                })}
              </nav>
            </Card>
          </div>

          {/* Right Column: Active Settings Section Content */}
          <div className="lg:col-span-3 space-y-6">
            {/* SECTION 0: OWNER / PERSONAL PROFILE */}
            {activeSection === "account" && (
              <div className="space-y-6">
                {/* Profile Identity Card */}
                <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center space-x-4">
                      <Avatar name={user?.name || "Owner"} size="lg" />
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                            {user?.name || "Owner"}
                          </h3>
                          <Badge variant="primary" className="capitalize text-xs font-semibold px-2.5 py-0.5">
                            {user?.role || "Owner"}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {user?.email || "owner@academy.local"}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                          Academy:{" "}
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {academy?.name || currentSettings.profile.name || "Academy Manager"}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Personal Information Form */}
                <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-5">
                  <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                      Personal Information
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Manage your personal name, contact phone, and credentials.
                    </p>
                  </div>

                  <form onSubmit={handleSaveUserProfile} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Full Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={userProfileForm.name}
                          onChange={(e) => setUserProfileForm({ ...userProfileForm, name: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                          placeholder="Your full name"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Login Email <span className="text-slate-400 font-normal">(Read only)</span>
                        </label>
                        <input
                          type="email"
                          disabled
                          value={userProfileForm.email}
                          className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs sm:text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400 min-h-[44px] cursor-not-allowed"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Personal Mobile / WhatsApp
                        </label>
                        <input
                          type="text"
                          placeholder="0300-1234567"
                          value={userProfileForm.phone}
                          onChange={(e) => setUserProfileForm({ ...userProfileForm, phone: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          System Role
                        </label>
                        <input
                          type="text"
                          disabled
                          value={user?.role ? user.role.toUpperCase() : "OWNER"}
                          className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 min-h-[44px] cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        isLoading={isSavingUserProfile}
                        leftIcon={Save}
                        className="min-h-[40px]"
                      >
                        Save Profile
                      </Button>
                    </div>
                  </form>
                </Card>

                {/* Security & Password Card */}
                <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-5">
                  <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                      Security &amp; Password
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Update your password to keep your administrator account secure.
                    </p>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Current Password <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="password"
                          placeholder="••••••••"
                          value={passwordForm.currentPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                        />
                        {passwordErrors.currentPassword && (
                          <p className="mt-1 text-xs text-rose-500">{passwordErrors.currentPassword}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          New Password <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="password"
                          placeholder="Min. 8 characters"
                          value={passwordForm.newPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                        />
                        {passwordErrors.newPassword && (
                          <p className="mt-1 text-xs text-rose-500">{passwordErrors.newPassword}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Confirm Password <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="password"
                          placeholder="Confirm new password"
                          value={passwordForm.confirmPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                        />
                        {passwordErrors.confirmPassword && (
                          <p className="mt-1 text-xs text-rose-500">{passwordErrors.confirmPassword}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        isLoading={isChangingPassword}
                        leftIcon={Shield}
                        className="min-h-[40px]"
                      >
                        Update Password
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}

            {/* SECTION 1: ACADEMY PROFILE */}
            {activeSection === "profile" && (
              <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-6">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                    Academy Identity &amp; Contact
                  </h3>
                  <p className="text-xs text-slate-500">
                    This information appears on fee vouchers, official report cards, and parent notifications.
                  </p>
                </div>

                {!isOwner && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>Read-only mode: only the Academy Owner can update academy profile or logo.</span>
                  </div>
                )}

                {/* Logo Upload Preview */}
                <div className="flex items-center gap-4">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleLogoFileChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 text-white shadow-md overflow-hidden">
                    {currentSettings.profile.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resolveMediaUrl(currentSettings.profile.logoUrl)}
                        alt="Academy Logo"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <GraduationCap className="h-10 w-10" />
                    )}
                    {isOwner && (
                      <button
                        type="button"
                        title="Change Logo"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploadingLogo}
                        className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-700 shadow-md hover:bg-slate-100 dark:bg-[#131A2E] dark:text-slate-200"
                      >
                        {isUploadingLogo ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      Academy Crest / Logo
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Recommended 512x512 PNG with transparent background.
                    </p>
                  </div>
                </div>

                {/* Fields Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Academy Name
                    </label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={currentSettings.profile.name}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, name: e.target.value },
                        })
                      }
                      className={cn(
                        "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px] disabled:opacity-60",
                        profileErrors.name && "border-rose-500"
                      )}
                    />
                    {profileErrors.name && <p className="mt-1 text-xs text-rose-500">{profileErrors.name}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Campus City
                    </label>
                    <select
                      disabled={!isOwner}
                      value={currentSettings.profile.city}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, city: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px] disabled:opacity-60"
                    >
                      {[
                        "Lahore",
                        "Karachi",
                        "Islamabad",
                        "Rawalpindi",
                        "Faisalabad",
                        "Multan",
                        "Peshawar",
                        "Quetta",
                        "Gujranwala",
                        "Sialkot",
                      ].map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Official Contact Phone
                    </label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      placeholder="03XXXXXXXXX"
                      value={currentSettings.profile.phone}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, phone: e.target.value },
                        })
                      }
                      className={cn(
                        "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px] disabled:opacity-60",
                        profileErrors.phone && "border-rose-500"
                      )}
                    />
                    {profileErrors.phone && <p className="mt-1 text-xs text-rose-500">{profileErrors.phone}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Official Email Address
                    </label>
                    <input
                      type="email"
                      disabled={!isOwner}
                      placeholder="contact@academy.edu.pk"
                      value={currentSettings.profile.email}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, email: e.target.value },
                        })
                      }
                      className={cn(
                        "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px] disabled:opacity-60",
                        profileErrors.email && "border-rose-500"
                      )}
                    />
                    {profileErrors.email && <p className="mt-1 text-xs text-rose-500">{profileErrors.email}</p>}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Campus Address
                    </label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      placeholder="Street address, sector, or block..."
                      value={currentSettings.profile.address}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, address: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px] disabled:opacity-60"
                    />
                  </div>
                </div>

                {isOwner && (
                  <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleSaveChanges}
                      disabled={isSaving}
                      isLoading={isSaving}
                      leftIcon={Save}
                      className="min-h-[44px]"
                    >
                      Save Profile
                    </Button>
                  </div>
                )}
              </Card>
            )}

            {/* SECTION 2: FEE SETTINGS */}
            {activeSection === "fee" && (
              <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-6">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                    Fee Collection &amp; Late Policy
                  </h3>
                  <p className="text-xs text-slate-500">
                    Configure billing cycle deadlines, overdue surcharges, and auto-reminder messages.
                  </p>
                </div>

                {!isOwner && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>Read-only mode: only the Academy Owner can update fee policies and templates.</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Standard Due Day of Each Month
                    </label>
                    <select
                      disabled={!isOwner}
                      value={String(currentSettings.fees.feeDueDay)}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          fees: { ...currentSettings.fees, feeDueDay: Number(e.target.value) },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px] disabled:opacity-60"
                    >
                      <option value="5">5th of every month</option>
                      <option value="10">10th of every month</option>
                      <option value="15">15th of every month</option>
                      <option value="20">20th of every month</option>
                      <option value="25">25th of every month</option>
                    </select>
                  </div>

                  {/* Late fee surcharge */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Late Fee Surcharge (PKR)
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        disabled={!isOwner || !currentSettings.fees.lateFeeEnabled}
                        value={currentSettings.fees.lateFeeAmount}
                        onChange={(e) =>
                          setCurrentSettings({
                            ...currentSettings,
                            fees: {
                              ...currentSettings.fees,
                              lateFeeAmount: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px] disabled:opacity-50"
                      />

                      {/* Animated Switch for Late Fee */}
                      <button
                        type="button"
                        disabled={!isOwner}
                        onClick={() =>
                          isOwner &&
                          setCurrentSettings({
                            ...currentSettings,
                            fees: {
                              ...currentSettings.fees,
                              lateFeeEnabled: !currentSettings.fees.lateFeeEnabled,
                            },
                          })
                        }
                        className={cn(
                          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed",
                          currentSettings.fees.lateFeeEnabled ? "bg-primary-600" : "bg-slate-300 dark:bg-slate-700"
                        )}
                      >
                        <span
                          className={cn(
                            "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                            currentSettings.fees.lateFeeEnabled ? "translate-x-5" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Reminder Template */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default WhatsApp Fee Reminder Template
                  </label>
                  <textarea
                    rows={3}
                    disabled={!isOwner}
                    value={currentSettings.fees.reminderTemplate}
                    onChange={(e) =>
                      setCurrentSettings({
                        ...currentSettings,
                        fees: { ...currentSettings.fees, reminderTemplate: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Allowed Variables: {"{student}"}, {"{amount}"}, {"{dueDate}"}, {"{month}"}, {"{academy}"}
                  </p>
                </div>

                {isOwner && (
                  <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleSaveChanges}
                      disabled={isSaving}
                      isLoading={isSaving}
                      leftIcon={Save}
                      className="min-h-[44px]"
                    >
                      Save Fee Policy
                    </Button>
                  </div>
                )}
              </Card>
            )}

            {/* SECTION 3: CLASSES & SUBJECTS */}
            {activeSection === "classes" && (
              <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                      Curriculum &amp; Batch Categories
                    </h3>
                    <p className="text-xs text-slate-500">
                      Define the classes and batches taught in your coaching center.
                    </p>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsAddClassModalOpen(true)}
                    leftIcon={Plus}
                    className="min-h-[44px]"
                  >
                    Add Class
                  </Button>
                </div>

                <div className="space-y-3">
                  {classesList.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No classes registered yet.
                    </div>
                  ) : (
                    classesList.map((cls) => (
                      <div
                        key={cls.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                              {cls.name}
                            </h4>
                            {cls.section && (
                              <Badge variant="neutral" className="text-[10px]">
                                Section {cls.section}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Standard Fee: {formatPKR(cls.monthly_fee || cls.monthlyFee || 0)}/mo • Capacity: {cls.capacity || 40} Students
                          </p>
                        </div>

                        <button
                          onClick={() => handleRemoveClass(cls.id)}
                          title="Remove class"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}

            {/* SECTION 4: TEAM & STAFF */}
            {activeSection === "team" && (
              <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                      Faculty &amp; Staff Members
                    </h3>
                    <p className="text-xs text-slate-500">
                      Invite staff or teachers, manage portal access status, and assign roles.
                    </p>
                  </div>

                  {isOwner && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setInviteErrors({});
                        setInviteGeneralError("");
                        setIsInviteModalOpen(true);
                      }}
                      leftIcon={UserPlus}
                      className="min-h-[44px] self-start sm:self-auto"
                    >
                      Invite Member
                    </Button>
                  )}
                </div>

                {!isOwner && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>Only the Academy Owner can invite, edit, suspend, or remove team members.</span>
                  </div>
                )}

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {teamList.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No staff members found.
                    </div>
                  ) : (
                    teamList.map((member) => {
                      const memberId = member.id || member.user_id;
                      const isSelf = Number(memberId) === Number(user?.id);
                      const isUpdating = updatingTeamId === memberId;

                      return (
                        <div
                          key={memberId}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
                        >
                          <div className="flex items-start gap-3">
                            <Avatar name={member.name} size="md" />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                                  {member.name}
                                </h4>
                                <Badge
                                  variant={member.isActive !== false ? "success" : "danger"}
                                  className="text-[10px]"
                                >
                                  {member.isActive !== false ? "Active" : "Inactive"}
                                </Badge>
                                {isSelf && (
                                  <Badge variant="neutral" className="text-[10px]">
                                    You
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">
                                {member.email} {member.phone ? `• ${member.phone}` : ""}
                              </p>
                              {member.teacherProfile && (
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  Subject: {member.teacherProfile.subject || "General"}
                                  {member.teacherProfile.qualification
                                    ? ` • ${member.teacherProfile.qualification}`
                                    : ""}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {isOwner ? (
                              <>
                                <select
                                  value={member.role}
                                  disabled={isUpdating || isSelf}
                                  onChange={(e) => handleUpdateMember(member, { role: e.target.value })}
                                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium capitalize disabled:opacity-60"
                                >
                                  <option value="owner">Owner</option>
                                  <option value="staff">Staff</option>
                                  <option value="teacher">Teacher</option>
                                </select>

                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isUpdating || isSelf}
                                  onClick={() =>
                                    handleUpdateMember(member, { isActive: member.isActive === false })
                                  }
                                  className="h-8 text-xs px-2.5"
                                >
                                  {isUpdating ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : member.isActive !== false ? (
                                    "Deactivate"
                                  ) : (
                                    "Activate"
                                  )}
                                </Button>

                                {member.role !== "owner" && (
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => setDeletingMember(member)}
                                    title="Remove member"
                                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <Badge variant="info" className="text-xs capitalize">
                                {member.role}
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            )}

            {/* SECTION 5: NOTIFICATIONS */}
            {activeSection === "notifications" && (
              <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-5">
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                    Automated Alerts &amp; Triggers
                  </h3>
                  <p className="text-xs text-slate-500">
                    Enable or disable automated system messages and alerts.
                  </p>
                </div>

                {!isOwner && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>Read-only mode: only the Academy Owner can update notification settings.</span>
                  </div>
                )}

                <div className="space-y-4">
                  {[
                    {
                      key: "whatsappReminders",
                      label: "WhatsApp Fee Reminders",
                      desc: "Enable quick one-tap WhatsApp messages for students with pending fees.",
                    },
                    {
                      key: "absentAlerts",
                      label: "Instant Absent Student Alert",
                      desc: "Suggest automatic parent notification button whenever a student is marked Absent.",
                    },
                    {
                      key: "weeklyReports",
                      label: "Weekly Attendance Summary to Parents",
                      desc: "Generate weekly aggregate attendance percentage notices.",
                    },
                  ].map((item) => {
                    const isChecked = currentSettings.notifications[item.key];
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40"
                      >
                        <div className="pr-4">
                          <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                            {item.label}
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                        </div>

                        {/* Animated Switch */}
                        <button
                          type="button"
                          disabled={!isOwner}
                          onClick={() =>
                            isOwner &&
                            setCurrentSettings({
                              ...currentSettings,
                              notifications: {
                                ...currentSettings.notifications,
                                [item.key]: !isChecked,
                              },
                            })
                          }
                          className={cn(
                            "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[24px] disabled:opacity-60 disabled:cursor-not-allowed",
                            isChecked ? "bg-primary-600" : "bg-slate-300 dark:bg-slate-700"
                          )}
                        >
                          <span
                            className={cn(
                              "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                              isChecked ? "translate-x-5" : "translate-x-0"
                            )}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {isOwner && (
                  <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleSaveChanges}
                      disabled={isSaving}
                      isLoading={isSaving}
                      leftIcon={Save}
                      className="min-h-[44px]"
                    >
                      Save Notification Preferences
                    </Button>
                  </div>
                )}
              </Card>
            )}

            {/* SECTION 5B: LOGIN ACTIVITY (OWNER ONLY) */}
            {activeSection === "login-activity" && (
              <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                      Portal Login Activity
                    </h3>
                    <p className="text-xs text-slate-500">
                      Real-time active sessions and authentication audit trail across owners, staff, teachers, and parents.
                    </p>
                  </div>

                  {isOwner && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={fetchLoginActivity}
                        disabled={loginLoading}
                        leftIcon={RefreshCw}
                        className="text-xs"
                      >
                        Refresh
                      </Button>
                      <Link
                        href="/dashboard/login-activity"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-primary-600 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <span>Full View</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}
                </div>

                {!isOwner ? (
                  <div className="py-10 text-center space-y-2">
                    <ShieldAlert className="h-9 w-9 text-rose-500 mx-auto" />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      Owner Access Only
                    </h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Login activity audit logs and active session counts are restricted to the Academy Owner.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 p-3.5">
                        <p className="text-[11px] font-medium text-slate-500">Currently Signed In</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                          {currentlySignedIn} <span className="text-xs font-medium text-emerald-600">sessions</span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-teal-200/70 dark:border-teal-900/50 bg-teal-50/50 dark:bg-teal-950/20 p-3.5">
                        <p className="text-[11px] font-medium text-slate-500">Active Unique Users</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                          {activeLoginUsers}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-3.5">
                        <p className="text-[11px] font-medium text-slate-500">Matching Events</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                          {loginPagination.total}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={loginSearch}
                          onChange={(e) => setLoginSearch(e.target.value)}
                          placeholder="Search user name or email..."
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pl-8 pr-3 py-2 text-xs"
                        />
                      </div>
                      <select
                        value={loginRoleFilter}
                        onChange={(e) => {
                          setLoginRoleFilter(e.target.value);
                          setLoginPage(1);
                        }}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      >
                        <option value="">All Roles</option>
                        <option value="owner">Owner</option>
                        <option value="staff">Staff</option>
                        <option value="teacher">Teacher</option>
                        <option value="parent">Parent</option>
                      </select>
                      <input
                        type="date"
                        value={loginDateFilter}
                        onChange={(e) => {
                          setLoginDateFilter(e.target.value);
                          setLoginPage(1);
                        }}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                    </div>

                    {loginError ? (
                      <div className="py-6 text-center space-y-2">
                        <p className="text-xs text-rose-500">{loginError}</p>
                        <Button variant="outline" size="sm" onClick={fetchLoginActivity}>
                          Retry
                        </Button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase text-[10px] font-semibold">
                            <tr>
                              <th className="py-2.5 px-3">User</th>
                              <th className="py-2.5 px-3">Role</th>
                              <th className="py-2.5 px-3">Event</th>
                              <th className="py-2.5 px-3">Device / IP</th>
                              <th className="py-2.5 px-3">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {loginLoading ? (
                              Array.from({ length: 4 }).map((_, idx) => (
                                <tr key={`login-skel-${idx}`} className="animate-pulse">
                                  <td className="py-3 px-3"><div className="h-4 w-28 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                                  <td className="py-3 px-3"><div className="h-4 w-14 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                                  <td className="py-3 px-3"><div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                                  <td className="py-3 px-3"><div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                                  <td className="py-3 px-3"><div className="h-4 w-20 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                                </tr>
                              ))
                            ) : loginActivities.length === 0 ? (
                              <tr>
                                <td colSpan={5} className="py-8 text-center text-slate-400">
                                  No login activities match your filters.
                                </td>
                              </tr>
                            ) : (
                              loginActivities.map((act) => {
                                const isFailed = act.event === "failed_login";
                                const isLogout = act.event === "logout";
                                return (
                                  <tr key={act.id}>
                                    <td className="py-2.5 px-3">
                                      <p className="font-semibold text-slate-900 dark:text-white">{act.userName}</p>
                                      {act.userEmail && <p className="text-[10px] text-slate-400">{act.userEmail}</p>}
                                    </td>
                                    <td className="py-2.5 px-3 capitalize">
                                      <Badge variant="neutral" className="text-[10px]">{act.role}</Badge>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      {isFailed ? (
                                        <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                                          <XCircle className="h-3.5 w-3.5" /> Failed
                                        </span>
                                      ) : isLogout ? (
                                        <span className="inline-flex items-center gap-1 text-slate-500 font-semibold">
                                          <LogOut className="h-3.5 w-3.5" /> Logout
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                                          <CheckCircle2 className="h-3.5 w-3.5" /> Login
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-500">
                                      <span className="flex items-center gap-1">
                                        {act.device?.includes("iPhone") || act.device?.includes("Android") ? (
                                          <Smartphone className="h-3 w-3" />
                                        ) : (
                                          <Laptop className="h-3 w-3" />
                                        )}
                                        <span>{act.device || "Unknown"}</span>
                                      </span>
                                      {act.ip && <span className="font-mono text-[10px] text-slate-400">{act.ip}</span>}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                                      {act.time ? new Date(act.time).toLocaleString("en-PK", { dateStyle: "short", timeStyle: "short" }) : "—"}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {loginPagination.totalPages > 1 && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs text-slate-500">
                          Page {loginPagination.page} of {loginPagination.totalPages}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={loginPage <= 1 || loginLoading}
                            onClick={() => setLoginPage((p) => Math.max(1, p - 1))}
                            leftIcon={ChevronLeft}
                            className="h-8 text-xs"
                          >
                            Prev
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={loginPage >= loginPagination.totalPages || loginLoading}
                            onClick={() => setLoginPage((p) => p + 1)}
                            className="h-8 text-xs"
                          >
                            Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </Card>
            )}

            {/* SECTION 6: APPEARANCE */}
            {activeSection === "appearance" && (
              <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-5">
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                    Theme &amp; Display Preferences
                  </h3>
                  <p className="text-xs text-slate-500">
                    Choose your interface appearance mode across desktop and mobile.
                  </p>
                </div>

                {/* Theme Choice Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    {
                      id: "light",
                      label: "Light Mode",
                      desc: "Crisp white cards & clean contrast",
                      icon: Sun,
                      previewBg: "bg-slate-100 border-slate-200 text-slate-800",
                    },
                    {
                      id: "dark",
                      label: "Dark Mode",
                      desc: "Deep navy #0B1020 & #131A2E cards",
                      icon: Moon,
                      previewBg: "bg-[#0B1020] border-slate-800 text-white",
                    },
                    {
                      id: "system",
                      label: "System Match",
                      desc: "Matches your OS device preference",
                      icon: Laptop,
                      previewBg: "bg-gradient-to-r from-slate-100 to-[#0B1020] border-slate-300 text-slate-800",
                    },
                  ].map((t) => {
                    const Icon = t.icon;
                    const isSelected = theme === t.id;
                    return (
                      <div
                        key={t.id}
                        onClick={() => {
                          setTheme(t.id);
                          showInfo("Theme Updated", `Switched to ${t.label}.`);
                        }}
                        className={cn(
                          "cursor-pointer rounded-2xl border p-4 transition-all shadow-2xs hover:shadow-md",
                          isSelected
                            ? "border-primary-500 bg-primary-50/20 ring-2 ring-primary-500/20 dark:border-primary-500"
                            : "border-slate-200 hover:border-slate-300 dark:border-slate-800"
                        )}
                      >
                        {/* Preview Thumbnail Box */}
                        <div
                          className={cn(
                            "h-20 w-full rounded-xl border flex flex-col justify-between p-2 mb-3",
                            t.previewBg
                          )}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-primary-500" />
                            <span className="h-1.5 w-12 rounded bg-slate-400/40" />
                          </div>
                          <div className="space-y-1">
                            <div className="h-2 w-full rounded bg-slate-400/20" />
                            <div className="h-2 w-2/3 rounded bg-slate-400/20" />
                          </div>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <Icon className="h-4 w-4 text-primary-600" />
                            <span>{t.label}</span>
                          </span>
                          {isSelected && <Check className="h-4 w-4 text-primary-600" />}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">{t.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* SECTION 7: PLAN & BILLING */}
            {activeSection === "billing" && (() => {
              const planKey = planDetails?.currentPlan || currentSettings.plan.currentPlan || "free_pilot";
              const activeStudents = planDetails?.currentStudents ?? currentSettings.plan.currentStudents ?? 0;
              const studentLimit = planDetails?.studentLimit ?? currentSettings.plan.maxStudents ?? 50;
              const usagePercent = planDetails?.usagePercent ?? currentSettings.plan.usagePercent ?? 0;
              const remainingSlots = planDetails?.remainingSlots ?? currentSettings.plan.remainingSlots;
              const isLimitReached = Boolean(planDetails?.isLimitReached ?? currentSettings.plan.isLimitReached);
              const plansList = Array.isArray(planDetails?.availablePlans) ? planDetails.availablePlans : [];
              const currentPlanObj = plansList.find((p) => p.plan === planKey);

              return (
                <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-6">
                  <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                      Subscription Plan &amp; Student Limit
                    </h3>
                    <p className="text-xs text-slate-500">
                      Live active student quota and available subscription tiers from your academy plan.
                    </p>
                  </div>

                  {isLimitReached && (
                    <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200 flex items-start gap-2.5">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                      <div>
                        <p className="font-bold">Student Limit Reached ({activeStudents} / {studentLimit})</p>
                        <p className="mt-0.5 leading-relaxed">
                          Your academy has reached the maximum allowed active students for the{" "}
                          <span className="capitalize font-semibold">{planKey.replace("_", " ")}</span> plan. New student enrollments will return HTTP 402 until you upgrade your plan or archive inactive students.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Current Plan Card */}
                  <div className="rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-teal-50/50 p-5 dark:border-indigo-900/60 dark:from-indigo-950/30 dark:to-teal-950/20">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-xs font-bold text-primary-700 dark:bg-primary-950/80 dark:text-primary-300 capitalize">
                          <Sparkles className="h-3.5 w-3.5" /> {currentPlanObj?.name || planKey.replace("_", " ")} Plan
                        </span>
                        <h4 className="mt-2 font-heading text-xl font-bold text-slate-900 dark:text-slate-100">
                          {currentPlanObj
                            ? currentPlanObj.pricePkr === 0
                              ? "Rs. 0 / Month (Pilot Trial)"
                              : `${formatPKR(currentPlanObj.pricePkr)} / Month`
                            : planKey === "free_pilot"
                              ? "Rs. 0 / Month (Pilot Trial)"
                              : "Active Subscription"}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {currentPlanObj?.description ||
                            `Active student capacity: ${studentLimit === "Unlimited" ? "Unlimited students" : `up to ${studentLimit} active students`}.`}
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Remaining Slots
                        </p>
                        <p
                          className={cn(
                            "text-xl font-extrabold",
                            isLimitReached ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {remainingSlots !== null && remainingSlots !== undefined
                            ? remainingSlots
                            : studentLimit === "Unlimited"
                              ? "Unlimited"
                              : Math.max(0, Number(studentLimit) - Number(activeStudents))}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Usage Progress Bars */}
                  <div className="space-y-4">
                    <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                      Current Quota Utilization
                    </h4>

                    <div>
                      <div className="flex justify-between text-xs font-semibold mb-1.5">
                        <span>Enrolled Active Students</span>
                        <span
                          className={cn(
                            isLimitReached
                              ? "text-rose-600"
                              : usagePercent >= 80
                                ? "text-amber-600"
                                : "text-primary-600"
                          )}
                        >
                          {activeStudents} / {studentLimit} Students
                          {studentLimit !== "Unlimited" ? ` (${usagePercent}%)` : ""}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            isLimitReached
                              ? "bg-rose-600"
                              : usagePercent >= 80
                                ? "bg-amber-500"
                                : "bg-primary-600"
                          )}
                          style={{
                            width: `${studentLimit === "Unlimited" ? 100 : Math.min(100, usagePercent || 0)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                      <span>Active Classes in Academy</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{classesList.length} Batches</span>
                    </div>
                  </div>

                  {/* Available Plans from Backend */}
                  {plansList.length > 0 && (
                    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                        Available Subscription Plans
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {plansList.map((tier) => {
                          const isCurrent = tier.plan === planKey;
                          return (
                            <div
                              key={tier.plan}
                              className={cn(
                                "rounded-xl border p-4 space-y-2",
                                isCurrent
                                  ? "border-primary-500 bg-primary-50/30 dark:bg-primary-950/20"
                                  : "border-slate-200 dark:border-slate-800"
                              )}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-heading text-sm font-bold text-slate-900 dark:text-white">
                                  {tier.name}
                                </span>
                                {isCurrent && <Badge variant="primary" className="text-[10px]">Current</Badge>}
                              </div>
                              <p className="text-lg font-extrabold text-primary-600 dark:text-primary-400">
                                {tier.pricePkr === 0 ? "Free" : `${formatPKR(tier.pricePkr)}/mo`}
                              </p>
                              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                Limit: {tier.studentLimit === "Unlimited" ? "Unlimited Students" : `${tier.studentLimit} Active Students`}
                              </p>
                              <p className="text-[11px] text-slate-500 leading-relaxed">
                                {tier.description}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })()}
          </div>
        </div>
      )}

      {/* 3. Floating Unsaved Changes Warning Bar */}
      <AnimatePresence>
        {isOwner && hasUnsavedChanges && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.25 }}
            className="fixed bottom-6 left-4 right-4 md:left-auto md:right-8 z-50 flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/95 p-3.5 sm:px-6 shadow-2xl backdrop-blur-md dark:border-slate-800 dark:bg-[#131A2E]/95 md:min-w-[440px]"
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" />
              <span>You have unsaved changes</span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDiscardChanges}
                className="text-xs min-h-[40px]"
              >
                Discard
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveChanges}
                disabled={isSaving}
                className="text-xs min-h-[40px]"
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                Save Changes
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. MODAL: ADD CLASS */}
      <Modal
        isOpen={isAddClassModalOpen}
        onClose={() => setIsAddClassModalOpen(false)}
        title="Add Class Category"
        className="max-w-md"
      >
        <form onSubmit={handleAddClass} className="space-y-3.5 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Class Batch Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Class 10 - Matric"
              value={newClassForm.name}
              onChange={(e) => setNewClassForm({ ...newClassForm, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Section
              </label>
              <input
                type="text"
                placeholder="A"
                value={newClassForm.section}
                onChange={(e) => setNewClassForm({ ...newClassForm, section: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Monthly Fee (PKR)
              </label>
              <input
                type="number"
                placeholder="5000"
                value={newClassForm.monthlyFee}
                onChange={(e) => setNewClassForm({ ...newClassForm, monthlyFee: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddClassModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isAddingClass}>
              Add Class
            </Button>
          </div>
        </form>
      </Modal>

      {/* 5. MODAL: INVITE MEMBER */}
      <Modal
        isOpen={isInviteModalOpen}
        onClose={() => !isInviting && setIsInviteModalOpen(false)}
        title="Invite Faculty or Staff Member"
        className="max-w-md"
      >
        <form onSubmit={handleInviteMember} className="space-y-3.5 pt-2">
          {inviteGeneralError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{inviteGeneralError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Sir Asadullah"
              value={inviteForm.name}
              onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
              className={cn(
                "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100",
                inviteErrors.name && "border-rose-500"
              )}
            />
            {inviteErrors.name && <p className="mt-1 text-xs text-rose-500">{inviteErrors.name}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Email Address <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              placeholder="e.g. asad@academy.pk"
              value={inviteForm.email}
              onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
              className={cn(
                "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100",
                inviteErrors.email && "border-rose-500"
              )}
            />
            {inviteErrors.email && <p className="mt-1 text-xs text-rose-500">{inviteErrors.email}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Contact Phone <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="03001234567"
                value={inviteForm.phone}
                onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })}
                className={cn(
                  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100",
                  inviteErrors.phone && "border-rose-500"
                )}
              />
              {inviteErrors.phone && <p className="mt-1 text-xs text-rose-500">{inviteErrors.phone}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Staff Role
              </label>
              <select
                value={inviteForm.role}
                onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 capitalize"
              >
                <option value="teacher">Teacher / Faculty</option>
                <option value="staff">Staff / Admin</option>
              </select>
            </div>
          </div>

          {inviteForm.role === "teacher" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Subject
                </label>
                <input
                  type="text"
                  placeholder="Physics"
                  value={inviteForm.subject}
                  onChange={(e) => setInviteForm({ ...inviteForm, subject: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Qualification
                </label>
                <input
                  type="text"
                  placeholder="M.Sc"
                  value={inviteForm.qualification}
                  onChange={(e) => setInviteForm({ ...inviteForm, qualification: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Salary (PKR)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="35000"
                  value={inviteForm.salary}
                  onChange={(e) => setInviteForm({ ...inviteForm, salary: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isInviting}
              onClick={() => setIsInviteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isInviting} disabled={isInviting}>
              Invite Member
            </Button>
          </div>
        </form>
      </Modal>

      {/* 6. ONE-TIME STAFF TEMPORARY PASSWORD DIALOG */}
      <Modal
        isOpen={Boolean(createdStaffCredentials)}
        onClose={() => {
          setCreatedStaffCredentials(null);
          setCopiedStaffPassword(false);
        }}
        title="Staff Temporary Password"
        className="max-w-md"
      >
        {createdStaffCredentials && (
          <div className="space-y-4 pt-2 text-left">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200 flex items-start gap-2.5">
              <KeyRound className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p className="leading-relaxed">
                <strong>Shown once only:</strong> Save or share this temporary password now. It is never stored in the frontend and cannot be retrieved again after closing this dialog.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Staff Member:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {createdStaffCredentials.name} (<span className="capitalize">{createdStaffCredentials.role}</span>)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Login Email:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {createdStaffCredentials.email}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <span className="text-slate-500 block">Temporary Password:</span>
                  <span className="font-mono text-sm font-bold text-primary-600 dark:text-primary-400 select-all">
                    {createdStaffCredentials.temporaryPassword}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(createdStaffCredentials.temporaryPassword);
                      setCopiedStaffPassword(true);
                      showSuccess("Copied", "Temporary password copied to clipboard.");
                    } catch {
                      showError("Copy Failed", "Please copy the temporary password manually.");
                    }
                  }}
                  leftIcon={copiedStaffPassword ? Check : Copy}
                  className="text-xs shrink-0"
                >
                  {copiedStaffPassword ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const summary = `Email: ${createdStaffCredentials.email}\nTemporary Password: ${createdStaffCredentials.temporaryPassword}${createdStaffCredentials.inviteLink ? `\nLogin Link: ${createdStaffCredentials.inviteLink}` : ""}`;
                    await navigator.clipboard.writeText(summary);
                    showSuccess("Copied", "Full login credentials copied.");
                  } catch {
                    showError("Copy Failed", "Could not copy credentials.");
                  }
                }}
                leftIcon={Copy}
                className="text-xs"
              >
                Copy All Details
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setCreatedStaffCredentials(null);
                  setCopiedStaffPassword(false);
                }}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* 7. REMOVE TEAM MEMBER MODAL */}
      <Modal
        isOpen={Boolean(deletingMember)}
        onClose={() => !isDeletingMember && setDeletingMember(null)}
        title="Remove Staff Member"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to remove{" "}
            <strong className="text-slate-900 dark:text-white">{deletingMember?.name}</strong> (
            <span className="capitalize">{deletingMember?.role}</span>)? Their portal access will be revoked immediately.
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeletingMember}
              onClick={() => setDeletingMember(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={isDeletingMember}
              disabled={isDeletingMember}
              onClick={handleConfirmRemoveMember}
            >
              Remove Member
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading settings...</div>}>
      <SettingsContent />
    </Suspense>
  );
}
