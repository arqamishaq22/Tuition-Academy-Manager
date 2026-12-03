"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function AccessDeniedCard({
  title = "Access Denied (403 Forbidden)",
  message = "You do not have permission to view this resource.",
  actionHref = "/dashboard",
  actionLabel = "Return to Dashboard",
}) {
  return (
    <Card className="flex min-h-[50vh] flex-col items-center justify-center p-8 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20">
        <ShieldAlert className="h-8 w-8" />
      </div>
      <h2 className="font-heading text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
        {title}
      </h2>
      <p className="max-w-md text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6">
        {message}
      </p>
      {actionHref && (
        <Link href={actionHref}>
          <Button variant="primary" size="sm">
            {actionLabel}
          </Button>
        </Link>
      )}
    </Card>
  );
}

export default AccessDeniedCard;
