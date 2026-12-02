"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GraduationCap, Mail, Lock, Eye, EyeOff, ArrowRight, UserCheck, Phone, Shield } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const { login, parentLogin } = useAuth();

  // Mode: "staff" (Owner/Staff/Teacher) or "parent" (Parent)
  const [loginMode, setLoginMode] = useState("staff");

  // Form states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [parentPassword, setParentPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showParentPassword, setShowParentPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // Validation & loading states
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState({ isOpen: false, type: "success", title: "", message: "" });

  // Quick fill helper for testing
  const handleQuickFill = (role) => {
    setErrors({});
    if (role === "owner") {
      setLoginMode("staff");
      setEmail("owner@demo.com");
      setPassword("Demo@1234");
    } else if (role === "teacher" || role === "t1") {
      setLoginMode("staff");
      setEmail("hamza@brightfuture.edu.pk");
      setPassword("Demo@1234");
    } else if (role === "t2") {
      setLoginMode("staff");
      setEmail("usman@brightfuture.edu.pk");
      setPassword("Demo@1234");
    } else if (role === "t3") {
      setLoginMode("staff");
      setEmail("ayesha@brightfuture.edu.pk");
      setPassword("Demo@1234");
    } else if (role === "parent" || role === "p1") {
      setLoginMode("parent");
      setParentPhone("0300-1110001");
      setParentPassword("Demo@1234");
    } else if (role === "p2") {
      setLoginMode("parent");
      setParentPhone("0300-1110002");
      setParentPassword("Demo@1234");
    } else if (role === "p3") {
      setLoginMode("parent");
      setParentPhone("0300-1110003");
      setParentPassword("Demo@1234");
    }
  };

  const validateStaffForm = () => {
    const newErrors = {};
    if (!email.trim()) {
      newErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      newErrors.password = "Password is required.";
    } else if (password.length < 8) {
      newErrors.password = "Password must be at least 8 characters long.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateParentForm = () => {
    const newErrors = {};
    if (!parentPhone.trim()) {
      newErrors.phone = "Phone number is required.";
    } else if (parentPhone.replace(/[^0-9]/g, "").length < 10) {
      newErrors.phone = "Please enter a valid Pakistani phone number (e.g. 0300-1110001).";
    }

    if (!parentPassword) {
      newErrors.password = "Password is required.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrors({});

    if (loginMode === "staff") {
      if (!validateStaffForm()) return;

      setIsLoading(true);
      try {
        const res = await login(email, password);
        setToast({
          isOpen: true,
          type: "success",
          title: "Welcome Back!",
          message: `Signing in as ${res.user.name} (${res.user.role})...`,
        });

        setTimeout(() => {
          if (res.user.mustChangePassword) {
            router.push("/change-password");
          } else if (res.user.role === "parent") {
            router.push("/parent");
          } else {
            router.push("/dashboard");
          }
        }, 600);
      } catch (err) {
        setIsLoading(false);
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
            title: "Sign In Failed",
            message: err.message || "Invalid credentials. Please verify and try again.",
          });
        }
      }
    } else {
      // Parent Login via Phone & Password
      if (!validateParentForm()) return;

      setIsLoading(true);
      try {
        const res = await parentLogin(parentPhone, parentPassword);
        setToast({
          isOpen: true,
          type: "success",
          title: "Welcome Parent!",
          message: `Signed in as ${res.user.name}. Opening Parent Portal...`,
        });

        setTimeout(() => {
          if (res.user?.mustChangePassword) {
            router.push("/change-password");
          } else {
            router.push("/parent");
          }
        }, 600);
      } catch (err) {
        setIsLoading(false);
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
            title: "Parent Login Failed",
            message: err.message || "Invalid phone number or password. Please verify and try again.",
          });
        }
      }
    }
  };

  return (
    <div className="w-full">
      {/* Mobile-only logo above form */}
      <div className="lg:hidden text-center mb-6">
        <Link href="/" className="inline-flex items-center space-x-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-primary-600 to-accent-500 text-white shadow-md">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="font-heading text-lg font-bold text-slate-900 dark:text-white">
            Academy Manager
          </span>
        </Link>
      </div>

      {/* Main Login Card */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xl dark:border-slate-800 dark:bg-[#131A2E]">
        <div className="space-y-1.5 mb-6 text-left">
          <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {loginMode === "staff" ? "Sign in to your academy" : "Sign in to Parent Portal"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {loginMode === "staff"
              ? "Enter your email and password to access the administrative portal."
              : "Enter your registered mobile phone number and password to view child progress."}
          </p>
        </div>

        {/* Mode Selector Tabs */}
        <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80 mb-5">
          <button
            type="button"
            onClick={() => {
              setLoginMode("staff");
              setErrors({});
            }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              loginMode === "staff"
                ? "bg-white text-slate-900 shadow-sm dark:bg-[#1E2742] dark:text-white"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            Academy Staff
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode("parent");
              setErrors({});
            }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              loginMode === "parent"
                ? "bg-white text-slate-900 shadow-sm dark:bg-[#1E2742] dark:text-white"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            Parent Portal
          </button>
        </div>

        {/* Quick Demo Credential Pills */}
        <div className="mb-5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 text-xs">
          <div className="flex items-center justify-between mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>Quick Fill Demo Personas:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleQuickFill("owner")}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800/60 hover:border-indigo-500 text-indigo-700 dark:text-indigo-300 transition-colors"
            >
              Owner (Arqam)
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill("t1")}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800/60 hover:border-amber-500 text-amber-700 dark:text-amber-300 transition-colors"
            >
              T1 (Hamza)
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill("t2")}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800/60 hover:border-amber-500 text-amber-700 dark:text-amber-300 transition-colors"
            >
              T2 (Usman)
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill("t3")}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800/60 hover:border-amber-500 text-amber-700 dark:text-amber-300 transition-colors"
            >
              T3 (Ayesha)
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill("p1")}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800/60 hover:border-emerald-500 text-emerald-700 dark:text-emerald-300 transition-colors"
            >
              P1 (Tariq • 1 Child)
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill("p2")}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800/60 hover:border-emerald-500 text-emerald-700 dark:text-emerald-300 transition-colors"
            >
              P2 (Asif • 2 Children)
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill("p3")}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800/60 hover:border-emerald-500 text-emerald-700 dark:text-emerald-300 transition-colors"
            >
              P3 (Rehman • 3 Children)
            </button>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4" noValidate>
          {loginMode === "staff" ? (
            <>
              {/* Email Field */}
              <Input
                id="email"
                type="email"
                label="Email Address"
                placeholder="admin@academy.pk"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
                }}
                error={errors.email}
                leftIcon={Mail}
              />

              {/* Password Field with Eye/EyeOff toggle */}
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                label="Password"
                placeholder="Enter at least 8 characters"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: null }));
                }}
                error={errors.password}
                leftIcon={Lock}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer transition-colors"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
              />

              {/* Remember me & Forgot Password */}
              <div className="flex items-center justify-between text-xs pt-1">
                <label className="flex items-center space-x-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setToast({
                      isOpen: true,
                      type: "info",
                      title: "Password Reset",
                      message: "Password recovery instructions sent to your registered email.",
                    });
                  }}
                  className="text-primary-600 hover:text-primary-700 dark:text-primary-400 font-semibold cursor-pointer transition-colors"
                >
                  Forgot password?
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Parent Phone Field */}
              <Input
                id="parentPhone"
                type="tel"
                label="Registered Mobile Phone"
                placeholder="0300-1110001"
                autoComplete="tel"
                value={parentPhone}
                onChange={(e) => {
                  setParentPhone(e.target.value);
                  if (errors.phone) setErrors((prev) => ({ ...prev, phone: null }));
                }}
                error={errors.phone}
                leftIcon={Phone}
              />

              {/* Parent Password Field */}
              <Input
                id="parentPassword"
                type={showParentPassword ? "text" : "password"}
                label="Password"
                placeholder="Enter your password"
                autoComplete="current-password"
                value={parentPassword}
                onChange={(e) => {
                  setParentPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: null }));
                }}
                error={errors.password}
                leftIcon={Lock}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowParentPassword(!showParentPassword)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer transition-colors"
                    aria-label={showParentPassword ? "Hide password" : "Show password"}
                  >
                    {showParentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal">
                Enter your registered mobile phone number and password provided by the academy administration.
              </p>
            </>
          )}

          {/* Submit Button */}
          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              className="w-full justify-center min-h-[44px] shadow-md shadow-primary-500/25 group text-sm font-semibold"
              isLoading={isLoading}
              disabled={isLoading}
            >
              <span>{loginMode === "staff" ? "Log in as Staff" : "Access Parent Portal"}</span>
              <ArrowRight className="h-4 w-4 ml-1 transition-transform group-hover:translate-x-1" />
            </Button>
          </div>
        </form>

        {/* Link to Signup */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          <span>Don&apos;t have an academy account? </span>
          <Link
            href="/signup"
            className="font-bold text-primary-600 hover:text-primary-700 dark:text-primary-400 transition-colors"
          >
            Start free pilot
          </Link>
        </div>
      </div>

      {/* Success / Alert Toast */}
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
