"use client";

import { useState, useEffect, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Skeleton } from "@/components/ui/Skeleton";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { MobileNav } from "@/components/layout/MobileNav";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { cn } from "@/lib/utils";

export default function DashboardLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();
  const toast = useToast();
  const showError = useCallback(
    (title, msg) => {
      if (typeof toast?.showError === "function") return toast.showError(title, msg);
      if (typeof toast?.error === "function") return toast.error(msg || title, title);
    },
    [toast]
  );

  const isOwnerOnlyPage = pathname.startsWith("/dashboard/login-activity");
  const isTeacherForbidden =
    user?.role === "teacher" &&
    [
      "/fees",
      "/settings",
      "/reports",
      "/team",
      "/reminders",
      "/dashboard/login-activity",
    ].some((prefix) => pathname.startsWith(prefix));

  const isAccessForbidden =
    isTeacherForbidden || (isOwnerOnlyPage && user?.role !== "owner");

  // Desktop sidebar collapse state (persisted in localStorage)
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("academy_sidebar_collapsed");
        if (stored !== null) {
          return JSON.parse(stored);
        }
      } catch {
        // Ignore localStorage errors
      }
    }
    return false;
  });
  // Mobile drawer open state
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Authentication & Password Change Check
  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace("/login");
      } else if (user.mustChangePassword) {
        router.replace("/change-password");
      } else if (user.role === "parent") {
        router.replace("/parent");
      }
    }
  }, [user, loading, router]);

  // Loading Skeleton while checking authentication session
  if (loading || !user || user.mustChangePassword || user.role === "parent") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B1020] flex items-center justify-center p-6">
        <div className="w-full max-w-4xl space-y-6 animate-pulse">
          <div className="flex items-center space-x-4">
            <Skeleton className="h-12 w-12 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-48 rounded-lg" />
              <Skeleton className="h-3 w-32 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  // Toggle collapse and save state
  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("academy_sidebar_collapsed", JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1020] dark:text-slate-100 flex overflow-x-clip font-body">
      {/* 1. Desktop Fixed Sidebar (visible on lg and up) */}
      <div className="hidden lg:block fixed inset-y-0 left-0 z-40">
        <Sidebar
          isCollapsed={isCollapsed}
          onToggleCollapse={handleToggleCollapse}
        />
      </div>

      {/* 2. Mobile Responsive Nav: Slide-in Drawer (below lg) & Bottom Tab Bar (below md) */}
      <MobileNav
        isDrawerOpen={mobileDrawerOpen}
        onCloseDrawer={() => setMobileDrawerOpen(false)}
        onOpenDrawer={() => setMobileDrawerOpen(true)}
      />

      {/* 3. Main Application Area (pushed right on lg and up) */}
      <div
        className={cn(
          "flex flex-1 flex-col min-w-0 transition-[padding] duration-300 ease-in-out",
          isCollapsed ? "lg:pl-20" : "lg:pl-64"
        )}
      >
        {/* Sticky Topbar */}
        <Topbar onMenuClick={() => setMobileDrawerOpen(true)} />

        {/* Content Area with Max Width 1400px and bottom padding for mobile tab bar */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8">
          <div className="max-w-[1400px] mx-auto w-full">
            {isAccessForbidden ? (
              <AccessDeniedCard
                title="Access Denied (403 Forbidden)"
                message={
                  isOwnerOnlyPage
                    ? "This section is restricted exclusively to Academy Owners."
                    : "Your account role does not have permission to access this page."
                }
                actionHref="/dashboard"
                actionLabel="Return to Dashboard"
              />
            ) : (
              children
            )}
          </div>
        </main>
      </div>
      <ChatWidget hasMobileBottomNav />
    </div>
  );
}
