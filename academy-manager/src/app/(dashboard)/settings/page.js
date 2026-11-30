"use client";

import { useState, useMemo, useEffect, useCallback, useRef, Suspense } from "react";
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
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { cn, formatPKR } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { settingsService } from "@/services/settingsService";
import { classService } from "@/services/classService";
import { authService } from "@/services/authService";

const SETTINGS_SECTIONS = [
  { id: "account", label: "Owner Profile", icon: User },
  { id: "profile", label: "Academy Profile", icon: Building2 },
  { id: "fee", label: "Fee Settings", icon: Wallet },
  { id: "classes", label: "Classes & Subjects", icon: BookOpen },
  { id: "team", label: "Team & Staff", icon: Users },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "billing", label: "Plan & Billing", icon: CreditCard },
];

function SettingsContent() {
  const { theme, setTheme } = useTheme();
  const { user, academy, setAcademy, updateUserData } = useAuth();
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

  // Team & Classes live states
  const [teamList, setTeamList] = useState([]);
  const [classesList, setClassesList] = useState([]);

  // New team member modal state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "teacher",
    subject: "",
  });
  const [inviteErrors, setInviteErrors] = useState({});

  // New class modal state
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState(false);
  const [isAddingClass, setIsAddingClass] = useState(false);
  const [newClassForm, setNewClassForm] = useState({
    name: "",
    section: "A",
    monthlyFee: 5000,
    subjects: "",
  });

  // Fetch live settings and team from API
  const loadAllSettings = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setIsLoading(true);
    }
    try {
      const [settingsRes, teamRes, classesRes] = await Promise.all([
        settingsService.getSettings(),
        settingsService.getTeam().catch(() => ({ data: [] })),
        classService.getClasses({ limit: 100 }).catch(() => ({ data: { classes: [] } })),
      ]);

      const sData = settingsRes.data;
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
        plan: sData.plan || {
          currentPlan: "free_pilot",
          currentStudents: 0,
          maxStudents: 50,
          usagePercent: 0,
        },
      };

      setSavedSettings(initial);
      setCurrentSettings(initial);
      setTeamList(teamRes.data?.team || teamRes.data || []);
      setClassesList(classesRes.data?.classes || classesRes.data || []);
    } catch (err) {
      showError(err.message || "Failed to load settings.");
    } finally {
      setIsLoading(false);
    }
  }, [showError]);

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
    setIsSaving(true);
    try {
      // 1. Profile update if changed
      if (JSON.stringify(savedSettings.profile) !== JSON.stringify(currentSettings.profile)) {
        const updatedProf = await settingsService.updateProfile({
          name: currentSettings.profile.name,
          address: currentSettings.profile.address,
          city: currentSettings.profile.city,
          phone: currentSettings.profile.phone,
          email: currentSettings.profile.email,
        });
        if (setAcademy) {
          setAcademy((prev) => ({
            ...prev,
            name: updatedProf.data?.name || currentSettings.profile.name,
            city: updatedProf.data?.city || currentSettings.profile.city,
          }));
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
      showError(err.message || "Failed to save settings.");
    } finally {
      setIsSaving(false);
    }
  };

  // Discard changes handler
  const handleDiscardChanges = () => {
    setCurrentSettings(JSON.parse(JSON.stringify(savedSettings)));
    showInfo("Changes Discarded", "Reverted uncommitted changes.");
  };

  // Logo File Upload
  const handleLogoFileChange = async (e) => {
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
      if (setAcademy) {
        setAcademy((prev) => ({ ...prev, logoUrl: newLogoUrl }));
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
    setInviteErrors({});

    if (!inviteForm.name.trim()) {
      setInviteErrors({ name: "Name is required" });
      return;
    }
    if (!inviteForm.email.trim()) {
      setInviteErrors({ email: "Email is required" });
      return;
    }
    if (!inviteForm.phone.trim()) {
      setInviteErrors({ phone: "Phone number is required" });
      return;
    }

    setIsInviting(true);
    try {
      await settingsService.inviteTeamMember({
        name: inviteForm.name.trim(),
        email: inviteForm.email.trim(),
        phone: inviteForm.phone.trim(),
        role: inviteForm.role.toLowerCase() === "staff" ? "staff" : "teacher",
        subject: inviteForm.subject.trim() || null,
      });

      showSuccess("Invitation Sent", `${inviteForm.name} added to academy staff.`);
      setIsInviteModalOpen(false);
      setInviteForm({ name: "", email: "", phone: "", role: "teacher", subject: "" });
      const teamRes = await settingsService.getTeam();
      setTeamList(teamRes.data?.team || teamRes.data || []);
    } catch (err) {
      if (err.fieldErrors) setInviteErrors(err.fieldErrors);
      showError(err.message || "Failed to invite team member.");
    } finally {
      setIsInviting(false);
    }
  };

  // Remove Team Member
  const handleRemoveMember = async (id) => {
    if (!window.confirm("Are you sure you want to remove this staff member?")) return;
    try {
      await settingsService.deleteTeamMember(id);
      showSuccess("Staff Removed", "Team member access revoked.");
      setTeamList((prev) => prev.filter((m) => m.id !== id && m.user_id !== id));
    } catch (err) {
      showError(err.message || "Failed to remove staff member.");
    }
  };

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
                          Academy: <span className="font-medium text-slate-700 dark:text-slate-300">{academy?.name || currentSettings.profile.name || "Bright Future Tuition Academy"}</span>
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
                        src={currentSettings.profile.logoUrl}
                        alt="Academy Logo"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <GraduationCap className="h-10 w-10" />
                    )}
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
                      value={currentSettings.profile.name}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, name: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Campus City
                    </label>
                    <select
                      value={currentSettings.profile.city}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, city: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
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
                      placeholder="03XXXXXXXXX"
                      value={currentSettings.profile.phone}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, phone: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Official Email Address
                    </label>
                    <input
                      type="email"
                      placeholder="contact@academy.edu.pk"
                      value={currentSettings.profile.email}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, email: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Campus Address
                    </label>
                    <input
                      type="text"
                      placeholder="Street address, sector, or block..."
                      value={currentSettings.profile.address}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          profile: { ...currentSettings.profile, address: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
                    />
                  </div>
                </div>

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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Standard Due Day of Each Month
                    </label>
                    <select
                      value={String(currentSettings.fees.feeDueDay)}
                      onChange={(e) =>
                        setCurrentSettings({
                          ...currentSettings,
                          fees: { ...currentSettings.fees, feeDueDay: Number(e.target.value) },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 min-h-[44px]"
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
                        disabled={!currentSettings.fees.lateFeeEnabled}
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
                        onClick={() =>
                          setCurrentSettings({
                            ...currentSettings,
                            fees: {
                              ...currentSettings.fees,
                              lateFeeEnabled: !currentSettings.fees.lateFeeEnabled,
                            },
                          })
                        }
                        className={cn(
                          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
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
                    value={currentSettings.fees.reminderTemplate}
                    onChange={(e) =>
                      setCurrentSettings({
                        ...currentSettings,
                        fees: { ...currentSettings.fees, reminderTemplate: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Allowed Variables: {"{student}"}, {"{amount}"}, {"{dueDate}"}, {"{month}"}, {"{academy}"}
                  </p>
                </div>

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
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                      Faculty &amp; Staff Members
                    </h3>
                    <p className="text-xs text-slate-500">
                      Manage instructors and administrative access roles.
                    </p>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsInviteModalOpen(true)}
                    leftIcon={UserPlus}
                    className="min-h-[44px]"
                  >
                    Invite Member
                  </Button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {teamList.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No staff members found.
                    </div>
                  ) : (
                    teamList.map((member) => (
                      <div
                        key={member.id || member.user_id}
                        className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-3">
                          <Avatar name={member.name} size="md" />
                          <div>
                            <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                              {member.name}
                            </h4>
                            <p className="text-xs text-slate-500">
                              {member.email} {member.phone ? `• ${member.phone}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <Badge variant="info" className="text-xs capitalize">
                            {member.role}
                          </Badge>

                          {member.role !== "owner" && (
                            <button
                              onClick={() => handleRemoveMember(member.id || member.user_id)}
                              title="Remove member"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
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
                          onClick={() =>
                            setCurrentSettings({
                              ...currentSettings,
                              notifications: {
                                ...currentSettings.notifications,
                                [item.key]: !isChecked,
                              },
                            })
                          }
                          className={cn(
                            "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[24px]",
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
            {activeSection === "billing" && (
              <Card className="p-5 sm:p-6 border border-slate-200 dark:border-slate-800 space-y-6">
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="font-heading text-lg font-bold text-slate-900 dark:text-slate-100">
                    Subscription &amp; Capacity
                  </h3>
                  <p className="text-xs text-slate-500">
                    Manage your academy manager plan, active student limits, and features.
                  </p>
                </div>

                {/* Current Plan Card */}
                <div className="rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-teal-50/50 p-5 dark:border-indigo-900/60 dark:from-indigo-950/30 dark:to-teal-950/20">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-xs font-bold text-primary-700 dark:bg-primary-950/80 dark:text-primary-300 capitalize">
                        <Sparkles className="h-3.5 w-3.5" /> {currentSettings.plan.currentPlan.replace("_", " ")} Plan
                      </span>
                      <h4 className="mt-2 font-heading text-xl font-bold text-slate-900 dark:text-slate-100">
                        {currentSettings.plan.currentPlan === "free_pilot" ? "Rs. 0 / Month (Pilot Trial)" : "Premium Plan"}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {currentSettings.plan.currentPlan === "free_pilot"
                          ? "Complimentary access for coaching centers in Pakistan with up to 50 active students."
                          : "Full access with advanced features and scalable capacity."}
                      </p>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        showInfo(
                          "Upgrade Options",
                          "Pro Plan starts at Rs. 3,500/month with unlimited students."
                        )
                      }
                      className="self-start sm:self-auto min-h-[44px]"
                    >
                      <span>Upgrade Plan</span>
                    </Button>
                  </div>
                </div>

                {/* Usage Progress Bars */}
                <div className="space-y-4">
                  <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                    Current Quota Utilization
                  </h4>

                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>Enrolled Active Students</span>
                      <span className="text-primary-600">
                        {currentSettings.plan.currentStudents} / {currentSettings.plan.maxStudents} Students ({currentSettings.plan.usagePercent}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-primary-600"
                        style={{ width: `${Math.min(100, currentSettings.plan.usagePercent || 0)}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>Active Classes</span>
                      <span className="text-accent-600">{classesList.length} Batches</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full rounded-full bg-accent-600" style={{ width: "40%" }} />
                    </div>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* 3. Floating Unsaved Changes Warning Bar */}
      <AnimatePresence>
        {hasUnsavedChanges && (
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
        onClose={() => setIsInviteModalOpen(false)}
        title="Invite Faculty or Staff Member"
        className="max-w-md"
      >
        <form onSubmit={handleInviteMember} className="space-y-3.5 pt-2">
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

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Primary Subject (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Physics"
              value={inviteForm.subject}
              onChange={(e) => setInviteForm({ ...inviteForm, subject: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsInviteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isInviting}>
              Invite Member
            </Button>
          </div>
        </form>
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
