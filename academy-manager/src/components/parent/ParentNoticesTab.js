"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ChevronDown, Loader2, Megaphone, Pin, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn, formatDate } from "@/lib/utils";

export function ParentNoticesTab({
  notices,
  expandedNoticeId,
  onToggleNotice,
  isLoading,
  error,
  onRetry,
}) {
  return (
    <motion.div
      key="panel-notices"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2 }}
      className="space-y-3"
    >
      {isLoading ? (
        <div className="p-8 text-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin mx-auto mb-1 text-primary-600" />
          <p className="text-xs">Loading announcements...</p>
        </div>
      ) : error ? (
        <Card className="p-8 text-center border-rose-200 dark:border-rose-900/50 space-y-2">
          <AlertCircle className="h-8 w-8 text-rose-500 mx-auto" />
          <p className="text-sm font-semibold text-rose-600">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry} leftIcon={RefreshCw}>
            Retry
          </Button>
        </Card>
      ) : notices.length === 0 ? (
        <Card className="p-8 text-center border-dashed">
          <Megaphone className="h-8 w-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            No Announcements at this Time
          </p>
        </Card>
      ) : (
        notices.map((notice) => {
          const isExpanded = expandedNoticeId === notice.id;
          const isUnread = !notice.isRead && !notice.is_read;

          return (
            <Card
              key={`parent-notice-${notice.id}`}
              className={cn(
                "overflow-hidden p-0 border",
                notice.isPinned
                  ? "border-amber-300/80 dark:border-amber-800/50"
                  : "border-slate-200 dark:border-slate-800"
              )}
            >
              <button
                type="button"
                onClick={() => onToggleNotice(notice.id, !isUnread)}
                className="flex w-full items-start justify-between p-4 text-left hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-950/60 dark:text-primary-400 shrink-0 mt-0.5">
                    <Megaphone className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100">
                        {notice.title}
                      </h4>
                      {notice.isPinned && (
                        <Badge variant="warning" className="text-[10px] inline-flex items-center gap-0.5">
                          <Pin className="h-2.5 w-2.5" /> Pinned
                        </Badge>
                      )}
                      {notice.className && (
                        <Badge variant="neutral" className="text-[10px]">
                          {notice.className}
                        </Badge>
                      )}
                      {isUnread && (
                        <span
                          title="Unread"
                          className="h-2 w-2 rounded-full bg-rose-500 shrink-0"
                        />
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      {formatDate(notice.createdAt)} • By {notice.authorName || "Academy Staff"}
                    </span>
                  </div>
                </div>

                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-slate-400 transition-transform mt-1 shrink-0",
                    isExpanded && "rotate-180"
                  )}
                />
              </button>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300"
                  >
                    {notice.body || notice.content || "—"}
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          );
        })
      )}
    </motion.div>
  );
}
