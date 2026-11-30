"use client";

import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <div className="rounded-2xl border border-danger-border bg-surface p-8 shadow-layered-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-h2 font-bold text-strong">
          Dispatch Console Connection Error
        </h1>
        <p className="mt-2 text-body-sm text-muted-ink">
          {error.message ||
            "Unable to load live incident telemetry from Supabase."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button type="button" onClick={reset}>
            <RefreshCw className="h-4 w-4" />
            Retry Stream
          </Button>
          <Link
            href="/login"
            className="inline-flex min-h-[42px] items-center rounded-lg border border-border-strong bg-surface px-4 text-sm font-semibold text-strong hover:bg-surface-subtle"
          >
            Operator Check-In
          </Link>
        </div>
      </div>
    </div>
  );
}
