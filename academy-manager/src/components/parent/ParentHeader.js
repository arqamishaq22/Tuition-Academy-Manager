"use client";

import { GraduationCap, LogOut, MessageCircle } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { resolveParentMediaUrl } from "./parentUtils";

export function ParentHeader({ academyContact, activeChild, onLogout }) {
  const logoSrc = resolveParentMediaUrl(academyContact?.logoUrl);

  return (
    <header className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/90 p-3.5 shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-[#131A2E]/90">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-accent-600 text-white shadow-sm overflow-hidden shrink-0">
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoSrc}
              alt={academyContact?.name || "Academy"}
              className="h-full w-full object-cover"
            />
          ) : (
            <GraduationCap className="h-5 w-5" />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-heading text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
              {academyContact?.name || "Academy Manager"}
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider bg-emerald-500/15 text-emerald-600 border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800">
              Parent
            </span>
          </div>

          {activeChild ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 mt-0.5 truncate">
              <span>
                Child:{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {activeChild.name}
                </strong>
              </span>
              {activeChild.className && (
                <span className="text-[10px] text-slate-400">
                  ({activeChild.className}
                  {activeChild.classSection ? ` - ${activeChild.classSection}` : ""})
                </span>
              )}
            </p>
          ) : (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Parent Portal
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {academyContact?.whatsAppLink && (
          <a
            href={academyContact.whatsAppLink}
            target="_blank"
            rel="noopener noreferrer"
            title="Chat with Academy on WhatsApp"
            aria-label="Chat with Academy on WhatsApp"
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 transition-colors"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Contact</span>
          </a>
        )}

        <ThemeToggle />

        <button
          type="button"
          onClick={onLogout}
          title="Logout"
          aria-label="Logout"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-rose-600 dark:border-slate-800 dark:bg-[#131A2E] dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
