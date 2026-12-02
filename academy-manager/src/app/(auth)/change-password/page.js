"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Lock, Eye, EyeOff, ArrowRight, ShieldAlert, LogOut } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";

export default function ForceChangePasswordPage() {
  const router = useRouter();
  const { user, loading, changePassword, logout } = useAuth();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState({ isOpen: false, type: "success", title: "", message: "" });

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace("/login");
      } else if (!user.mustChangePassword) {
        router.replace(user.role === "parent" ? "/parent" : "/dashboard");
      }
    }
  }, [user, loading, router]);

  const validateForm = () => {
    const newErrors = {};
    if (!currentPassword) {
      newErrors.currentPassword = "Temporary / current password is required.";
    }
    if (!newPassword) {
      newErrors.newPassword = "New password is required.";
    } else if (newPassword.length < 8) {
      newErrors.newPassword = "New password must be at least 8 characters long.";
    } else if (!/^(?=.*[A-Za-z])(?=.*\d)/.test(newPassword)) {
      newErrors.newPassword = "New password must contain at least one letter and one number.";
    } else if (newPassword === currentPassword) {
      newErrors.newPassword = "New password must be different from your temporary password.";
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = "Please confirm your new password.";
    } else if (confirmPassword !== newPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      setToast({
        isOpen: true,
        type: "success",
        title: "Password Updated",
        message: "Your password has been updated. Redirecting to your portal...",
      });

      const targetRoute = user?.role === "parent" ? "/parent" : "/dashboard";
      setTimeout(() => {
        router.replace(targetRoute);
      }, 600);
    } catch (err) {
      setIsSubmitting(false);
      if (err instanceof ApiError && err.fieldErrors?.length) {
        const map = {};
        err.fieldErrors.forEach((fe) => {
          map[fe.field] = fe.message;
        });
        setErrors(map);
      } else {
        setToast({
          isOpen: true,
          type: "error",
          title: "Password Update Failed",
          message: err.message || "Could not update password. Please verify your temporary password.",
        });
      }
    }
  };

  if (loading || !user || !user.mustChangePassword) {
    return null;
  }

  return (
    <div className="w-full">
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xl dark:border-slate-800 dark:bg-[#131A2E]">
        <div className="flex items-start space-x-3 mb-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3.5">
          <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <p className="font-semibold">Password Change Required</p>
            <p className="mt-0.5 opacity-90">
              You signed in with a temporary password. Please set a new personal password before accessing the academy portal.
            </p>
          </div>
        </div>

        <div className="space-y-1.5 mb-6 text-left">
          <h2 className="font-heading text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Set a new password
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Signed in as <span className="font-semibold text-slate-700 dark:text-slate-200">{user.name}</span>
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            id="currentPassword"
            type={showCurrent ? "text" : "password"}
            label="Temporary / Current Password"
            placeholder="Enter your temporary password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              if (errors.currentPassword) setErrors((prev) => ({ ...prev, currentPassword: null }));
            }}
            error={errors.currentPassword}
            leftIcon={Lock}
            rightElement={
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer transition-colors"
                aria-label={showCurrent ? "Hide password" : "Show password"}
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          <Input
            id="newPassword"
            type={showNew ? "text" : "password"}
            label="New Password"
            placeholder="Minimum 8 chars with letter and number"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (errors.newPassword) setErrors((prev) => ({ ...prev, newPassword: null }));
            }}
            error={errors.newPassword}
            leftIcon={Lock}
            rightElement={
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer transition-colors"
                aria-label={showNew ? "Hide password" : "Show password"}
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          <Input
            id="confirmPassword"
            type={showConfirm ? "text" : "password"}
            label="Confirm New Password"
            placeholder="Re-enter your new password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: null }));
            }}
            error={errors.confirmPassword}
            leftIcon={Lock}
            rightElement={
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer transition-colors"
                aria-label={showConfirm ? "Hide password" : "Show password"}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          <div className="pt-2 space-y-2.5">
            <Button
              type="submit"
              variant="primary"
              className="w-full justify-center min-h-[44px] shadow-md shadow-primary-500/25 group text-sm font-semibold"
              isLoading={isSubmitting}
              disabled={isSubmitting}
            >
              <span>Update Password &amp; Continue</span>
              <ArrowRight className="h-4 w-4 ml-1 transition-transform group-hover:translate-x-1" />
            </Button>

            <button
              type="button"
              onClick={logout}
              className="w-full inline-flex items-center justify-center space-x-1.5 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out and switch account</span>
            </button>
          </div>
        </form>
      </div>

      <Toast
        isOpen={toast.isOpen}
        onClose={() => setToast((prev) => ({ ...prev, isOpen: false }))}
        type={toast.type}
        title={toast.title}
        message={toast.message}
      />
    </div>
  );
}
