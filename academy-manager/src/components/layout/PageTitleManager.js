"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

const ROUTE_LABELS = {
  "/dashboard": "Dashboard",
  "/dashboard/login-activity": "Login Activity",
  "/students": "Students",
  "/classes": "Classes",
  "/attendance": "Attendance",
  "/fees": "Fees",
  "/results": "Results",
  "/reports": "Reports",
  "/reminders": "Reminders",
  "/settings": "Settings",
  "/notices": "Notices",
};

/**
 * Dynamically updates browser tab title (document.title) on every route change,
 * login, and logout.
 * - Login / Signup / Unauthenticated: "Academy Manager"
 * - Parent portal: "Parent | Academy Manager"
 * - Other authenticated routes: "${Role} | ${Section} | Academy Manager"
 * Role strictly sourced from useAuth() (populated by /auth/me), never URL or localStorage.
 */
export default function PageTitleManager() {
  const pathname = usePathname();
  const { user } = useAuth();

  useEffect(() => {
    // 1. Unauthenticated or public auth pages
    if (!user || pathname === "/login" || pathname === "/signup") {
      document.title = "Academy Manager";
      return;
    }

    const roleRaw = user.role || "";
    const roleCapitalized = roleRaw
      ? roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1).toLowerCase()
      : "";

    // 2. Parent portal route or parent role
    if (pathname.startsWith("/parent") || roleRaw === "parent") {
      document.title = `${roleCapitalized || "Parent"} | Academy Manager`;
      return;
    }

    // 3. Other authenticated routes
    let sectionTitle = ROUTE_LABELS[pathname];
    if (!sectionTitle) {
      // Fallback matching segments
      const segments = pathname.split("/").filter(Boolean);
      if (segments.length >= 2 && segments[0] === "dashboard" && segments[1] === "login-activity") {
        sectionTitle = "Login Activity";
      } else if (segments.length > 0) {
        const topSeg = `/${segments[0]}`;
        sectionTitle =
          ROUTE_LABELS[topSeg] ||
          segments[segments.length - 1]
            .replace(/[-_]/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());
      } else {
        sectionTitle = "Dashboard";
      }
    }

    if (roleCapitalized && sectionTitle) {
      document.title = `${roleCapitalized} | ${sectionTitle} | Academy Manager`;
    } else if (roleCapitalized) {
      document.title = `${roleCapitalized} | Academy Manager`;
    } else {
      document.title = "Academy Manager";
    }
  }, [pathname, user]);

  return null;
}
