"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  Users,
  Search,
  Calendar,
  Filter,
  ArrowLeft,
  RefreshCw,
  Laptop,
  Smartphone,
  Globe,
  Clock,
  CheckCircle2,
  XCircle,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { dashboardService } from "@/services/dashboardService";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { AccessDeniedCard } from "@/components/ui/AccessDeniedCard";
import { cn } from "@/lib/utils";

const ROLE_STYLES = {
  owner: {
    label: "Owner",
    badge: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  },
  staff: {
    label: "Staff",
    badge: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
  },
  teacher: {
    label: "Teacher",
    badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  parent: {
    label: "Parent",
    badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
};

function formatRelativeTime(dateString) {
  if (!dateString) return "Recently";
  const date = new Date(dateString);
  const now = new Date();
  const diffSec = Math.floor((now - date) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-PK", { month: "short", day: "numeric" });
}

export default function LoginActivityPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { showError } = useToast();

  const [activities, setActivities] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [currentlySignedIn, setCurrentlySignedIn] = useState(0);
  const [activeUsers, setActiveUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadErrorStatus, setLoadErrorStatus] = useState(null);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchActivities = useCallback(async () => {
    if (!user || user.role !== "owner") return;
    setLoading(true);
    setLoadError("");
    setLoadErrorStatus(null);
    try {
      const res = await dashboardService.getLoginActivity({
        page,
        limit: 20,
        role: roleFilter || undefined,
        date: dateFilter || undefined,
        search: debouncedSearch || undefined,
      });

      if (res?.data) {
        setActivities(res.data.items || []);
        setPagination(res.data.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 });
        setCurrentlySignedIn(res.data.currentlySignedIn || 0);
        setActiveUsers(res.data.activeUsers || 0);
      }
    } catch (err) {
      const msg = err?.message || "Failed to load portal login activity.";
      setLoadError(msg);
      setLoadErrorStatus(err?.status || null);
      showError(msg);
    } finally {
      setLoading(false);
    }
  }, [user, page, roleFilter, dateFilter, debouncedSearch, showError]);

  useEffect(() => {
    let ignore = false;
    async function loadData() {
      if (!authLoading && user && user.role === "owner") {
        setLoading(true);
        setLoadError("");
        setLoadErrorStatus(null);
        try {
          const res = await dashboardService.getLoginActivity({
            page,
            limit: 20,
            role: roleFilter || undefined,
            date: dateFilter || undefined,
            search: debouncedSearch || undefined,
          });
          if (!ignore && res?.data) {
            setActivities(res.data.items || []);
            setPagination(res.data.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 });
            setCurrentlySignedIn(res.data.currentlySignedIn || 0);
            setActiveUsers(res.data.activeUsers || 0);
          }
        } catch (err) {
          if (!ignore) {
            const msg = err?.message || "Failed to load portal login activity.";
            setLoadError(msg);
            setLoadErrorStatus(err?.status || null);
            showError(msg);
          }
        } finally {
          if (!ignore) setLoading(false);
        }
      }
    }
    loadData();
    return () => {
      ignore = true;
    };
  }, [authLoading, user, page, roleFilter, dateFilter, debouncedSearch, showError]);

  // Authorization check: if not owner or API returns 403, display 403 screen
  if ((!authLoading && user && user.role !== "owner") || loadErrorStatus === 403) {
    return (
      <AccessDeniedCard
        title="Access Denied (403 Forbidden)"
        message={
          loadError ||
          "Portal Login Activity and audit trails are exclusively accessible to Academy Owners."
        }
      />
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              href="/dashboard"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Portal Login Activity
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Audit logs of authenticated sessions, sign-ins, and access attempts across all roles.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => fetchActivities()}
          disabled={loading}
          className="shrink-0 flex items-center gap-2"
        >
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Stats Cards: Currently Signed In & Active Sessions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Card className="bg-gradient-to-br from-indigo-500/10 via-transparent to-blue-500/5 border-indigo-500/20">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Currently Signed In</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {currentlySignedIn}
                </span>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Active Sessions
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Non-expired refresh tokens</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-teal-500/10 via-transparent to-emerald-500/5 border-teal-500/20">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Unique Users</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {activeUsers}
                </span>
                <span className="text-xs text-teal-600 dark:text-teal-400 font-medium">
                  Across devices
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Logged into academy accounts</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
              <Users className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-50/50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Filtered Records</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {pagination.total}
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Total matching activities</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-500/15 text-slate-600 dark:text-slate-400">
              <Filter className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search user by name or email..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>

            {/* Role Filter */}
            <div className="w-full md:w-48 shrink-0">
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer"
              >
                <option value="">All Roles</option>
                <option value="owner">Owner</option>
                <option value="staff">Staff</option>
                <option value="teacher">Teacher</option>
                <option value="parent">Parent</option>
              </select>
            </div>

            {/* Date Filter */}
            <div className="w-full md:w-44 shrink-0 relative">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer"
              />
            </div>

            {/* Clear Filters */}
            {(search || roleFilter || dateFilter) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setRoleFilter("");
                  setDateFilter("");
                  setPage(1);
                }}
                className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 shrink-0"
              >
                Clear Filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Activity Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold">Access Audit Log</CardTitle>
          <CardDescription>
            Detailed history of sign-ins, logouts, and failed attempts with device & IP info.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Device & Browser</th>
                  <th className="py-3 px-4">IP Address</th>
                  <th className="py-3 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={`skel-row-${i}`} className="animate-pulse">
                      <td className="py-3.5 px-4">
                        <div className="h-4 w-28 bg-slate-200 dark:bg-slate-800 rounded mb-1" />
                        <div className="h-3 w-20 bg-slate-100 dark:bg-slate-900 rounded" />
                      </td>
                      <td className="py-3.5 px-4"><div className="h-4 w-14 bg-slate-200 dark:bg-slate-800 rounded-full" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded-full" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 w-20 bg-slate-200 dark:bg-slate-800 rounded" /></td>
                    </tr>
                  ))
                ) : loadError ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center space-y-2">
                      <p className="text-rose-500 font-medium">{loadError}</p>
                      <Button variant="outline" size="sm" onClick={() => fetchActivities()}>
                        Retry
                      </Button>
                    </td>
                  </tr>
                ) : activities.length > 0 ? (
                  activities.map((item) => {
                    const roleCfg = ROLE_STYLES[item.role?.toLowerCase()] || {
                      label: item.role || "User",
                      badge: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/30",
                    };

                    const isFailed = item.event === "failed_login";
                    const isLogout = item.event === "logout";

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors">
                        {/* User Column */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={item.userName} size="sm" />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {item.userName}
                              </p>
                              {item.userEmail && (
                                <p className="text-[11px] text-slate-400 truncate">
                                  {item.userEmail}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Role Column */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider",
                              roleCfg.badge
                            )}
                          >
                            {roleCfg.label}
                          </span>
                        </td>

                        {/* Event Column */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isFailed ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30">
                              <XCircle className="h-3 w-3" />
                              Failed Login
                            </span>
                          ) : isLogout ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30">
                              <LogOut className="h-3 w-3" />
                              Logout
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                              <CheckCircle2 className="h-3 w-3" />
                              Login
                            </span>
                          )}
                        </td>

                        {/* Device Column */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                            {item.device?.includes("iPhone") || item.device?.includes("Android") ? (
                              <Smartphone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            ) : (
                              <Laptop className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate max-w-[170px]" title={item.userAgent || item.device}>
                              {item.device || "Unknown Device"}
                            </span>
                          </div>
                        </td>

                        {/* IP Address */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                          {item.ip || "—"}
                        </td>

                        {/* Timestamp */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 dark:text-slate-400">
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {formatRelativeTime(item.time)}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {item.time ? new Date(item.time).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : "—"}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      No login activities matching your filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-4 py-3">
              <span className="text-xs text-slate-500">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
              </span>

              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 px-2.5 text-xs"
                >
                  Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
