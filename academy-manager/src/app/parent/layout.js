"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Skeleton } from "@/components/ui/Skeleton";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { ChatWidget } from "@/components/chat/ChatWidget";

export default function ParentLayout({ children }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace("/login");
      } else if (user.mustChangePassword) {
        router.replace("/change-password");
      }
    }
  }, [user, loading, router]);

  if (loading || !user || user.mustChangePassword) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B1020] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4 animate-pulse">
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (user.role !== "parent") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B1020] flex items-center justify-center p-6">
        <div className="w-full max-w-lg">
          <AccessDeniedCard
            title="Access Denied (403 Forbidden)"
            message="The Parent Portal is accessible only to parent accounts."
            actionHref="/dashboard"
            actionLabel="Return to Dashboard"
          />
        </div>
      </div>
    );
  }

  return (
    <>
      {children}
      <ChatWidget />
    </>
  );
}
