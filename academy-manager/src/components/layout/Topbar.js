"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Menu,
  Search,
  Bell,
  User,
  Settings,
  Building2,
  LogOut,
  X,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./ThemeToggle";
import { Avatar } from "@/components/ui/Avatar";
import { useAuth } from "@/context/AuthContext";

// Map pathname to human-readable page titles
const pageTitles = {
  "/dashboard": "Dashboard",
  "/dashboard/login-activity": "Login Activity",
  "/students": "Students",
  "/classes": "Classes & Batches",
  "/attendance": "Daily Attendance",
  "/fees": "Fee Management",
  "/results": "Exams & Results",
  "/settings": "Academy Settings",
};

const ROLE_CONFIG = {
  owner: {
    label: "Owner",
    badgeClass: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
  },
  staff: {
    label: "Staff",
    badgeClass: "bg-teal-500/20 text-teal-300 border-teal-500/40",
  },
  teacher: {
    label: "Teacher",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  },
  parent: {
    label: "Parent",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  },
};

export function Topbar({ onMenuClick }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, academy, logout } = useAuth();
  const searchInputRef = useRef(null);

  const roleKey = user?.role?.toLowerCase() || "staff";
  const roleInfo = ROLE_CONFIG[roleKey] || {
    label: user?.role || "Staff",
    badgeClass: "bg-slate-500/20 text-slate-300 border-slate-500/40",
  };

  // States
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Page title lookup
  const pageTitle = pageTitles[pathname] || "Dashboard";

  // Global keyboard shortcut "/" to focus search input
  useEffect(() => {
    function handleKeyDown(e) {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setIsDropdownOpen(false);
        setMobileSearchOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close avatar dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    }

    if (isDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isDropdownOpen]);

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between px-4 sm:px-6 select-none bg-gradient-to-r from-[#0F1E36] via-[#142646] to-[#1E3A5F] text-white border-b border-[#1E3A5F]/70 shadow-md backdrop-blur-md dark:from-[#070D19] dark:via-[#0B1324] dark:to-[#0F1B33] dark:border-slate-800/80">
      {/* Left: Mobile hamburger menu & Portal Title (Inspired by University Portal) */}
      <div className="flex items-center space-x-3">
        {/* Hamburger button */}
        <button
          onClick={onMenuClick}
          className="flex lg:hidden rounded-xl p-2 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Portal Branding and Page Title */}
        <div className="flex flex-col">
          <div className="flex items-center space-x-2">
            <span className="font-heading text-sm sm:text-base font-extrabold tracking-tight text-white drop-shadow-xs truncate max-w-[160px] sm:max-w-none">
              {academy?.name || "Lahore Leads Academy"}
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
              Student Portal
            </span>
          </div>
          <span className="hidden md:flex items-center space-x-1.5 text-[11px] text-blue-200/75 font-medium">
            <span className="text-white/80 font-semibold">{pageTitle}</span>
            <span>•</span>
            <span>Academic Session 2026</span>
          </span>
        </div>
      </div>

      {/* Center: Search input with "/" shortcut */}
      <div className="hidden md:flex flex-1 max-w-md mx-6">
        <div className="relative w-full">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-blue-300/70">
            <Search className="h-4 w-4" />
          </div>
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search students, roll numbers, fees..."
            className="w-full rounded-xl border border-white/15 bg-white/10 py-1.5 pl-10 pr-9 text-xs text-white placeholder-blue-200/60 shadow-inner backdrop-blur-sm transition-all focus:border-cyan-400 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
          />
          {/* Keyboard shortcut hint */}
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
            <kbd className="hidden sm:inline-flex items-center justify-center rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-200 shadow-2xs">
              /
            </kbd>
          </div>
        </div>
      </div>

      {/* Right: Status badge, Notification, ThemeToggle, User Avatar */}
      <div className="flex items-center space-x-2 sm:space-x-3">
        {/* Mobile Search Icon Button */}
        <button
          onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
          className="flex md:hidden rounded-xl p-2 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
          aria-label="Toggle mobile search"
        >
          {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
        </button>

        {/* Live Status Pill (University Portal Style) */}
        <div className="hidden lg:flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Live Demo</span>
        </div>

        {/* Notification Bell with pulsing indicator */}
        <button
          className="relative rounded-xl p-2 text-blue-100 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500 ring-2 ring-[#0F1E36]" />
          </span>
        </button>

        {/* Theme Toggle styled for the navy navbar */}
        <ThemeToggle className="border-white/15 bg-white/10 text-white hover:bg-white/20 dark:border-white/10 dark:bg-white/5" />

        {/* User Avatar with Green Online indicator and Persistent Role Badge */}
        <div className="relative pl-1 sm:pl-2 border-l border-white/15" ref={dropdownRef}>
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center gap-2 rounded-xl p-1 hover:bg-white/10 cursor-pointer transition-colors"
            aria-expanded={isDropdownOpen}
            aria-haspopup="true"
            aria-label="User account menu"
          >
            <div className="relative shrink-0">
              <Avatar name={user?.name || "Admin User"} size="sm" className="ring-2 ring-white/20" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0F1E36]" />
            </div>

            {/* Persistent Role Badge next to avatar on mobile; name + badge on desktop */}
            <div className="flex items-center gap-1.5 text-left pr-1">
              <span className="hidden md:inline-block text-xs font-semibold text-white max-w-[130px] truncate leading-tight">
                {user?.name || "User"}
              </span>
              <span
                className={cn(
                  "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider",
                  roleInfo.badgeClass
                )}
              >
                {roleInfo.label}
              </span>
            </div>
          </button>

          {/* Animated Dropdown Menu */}
          <AnimatePresence>
            {isDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 6 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="absolute right-0 mt-2 w-56 rounded-2xl border border-white/15 bg-[#0F1E36] p-2 shadow-2xl text-white backdrop-blur-xl dark:border-slate-800 dark:bg-[#0A1324] z-50"
              >
                {/* User Info Header */}
                <div className="px-3 py-2 border-b border-white/10 dark:border-white/5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-white truncate">
                      {user?.name || "Admin User"}
                    </p>
                    <span
                      className={cn(
                        "inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold border uppercase tracking-wider",
                        roleInfo.badgeClass
                      )}
                    >
                      {roleInfo.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-blue-200/80 truncate mt-0.5">
                    {user?.email || (user?.phone ? `+92 ${user.phone}` : "Academy Portal")}
                  </p>
                </div>

                {/* Dropdown Options */}
                <div className="pt-1.5 space-y-0.5">
                  {user?.role !== "teacher" && (
                    <>
                      <Link
                        href="/settings?tab=account"
                        onClick={() => setIsDropdownOpen(false)}
                        className="flex items-center space-x-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors"
                      >
                        <User className="h-4 w-4 text-cyan-400" />
                        <span>{user?.role === "owner" ? "Owner Profile" : "My Profile"}</span>
                      </Link>

                      <Link
                        href="/settings?tab=profile"
                        onClick={() => setIsDropdownOpen(false)}
                        className="flex items-center space-x-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors"
                      >
                        <Building2 className="h-4 w-4 text-amber-400" />
                        <span>Academy Settings</span>
                      </Link>
                    </>
                  )}

                  {user?.role === "owner" && (
                    <Link
                      href="/dashboard/login-activity"
                      onClick={() => setIsDropdownOpen(false)}
                      className="flex items-center space-x-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors"
                    >
                      <ShieldCheck className="h-4 w-4 text-indigo-400" />
                      <span>Login Activity</span>
                    </Link>
                  )}

                  <button
                    onClick={() => {
                      setIsDropdownOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center space-x-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4 text-rose-400" />
                    <span>Log Out</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Expandable Mobile Search Bar */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="absolute top-16 left-0 right-0 border-b border-[#1E3A5F]/70 bg-[#0F1E36] p-3 text-white md:hidden z-20 shadow-xl"
          >
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-blue-300/70" />
              <input
                autoFocus
                type="text"
                placeholder="Search students, roll numbers, fees..."
                className="w-full rounded-xl border border-white/20 bg-white/10 py-2 pl-9 pr-4 text-xs text-white placeholder-blue-200/60 focus:border-cyan-400 focus:bg-white/15 focus:outline-none focus:ring-1 focus:ring-cyan-400"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export default Topbar;