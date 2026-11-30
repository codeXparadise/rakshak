import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <div className="rounded-2xl border border-border-default bg-surface p-8 shadow-layered-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-subtle text-strong">
          <ShieldAlert className="h-6 w-6 text-accent-primary" />
        </div>
        <h1 className="mt-4 text-h2 font-bold text-strong">
          SOS Case or Route Not Found
        </h1>
        <p className="mt-2 text-body-sm text-muted-ink">
          Verify the case reference code or return to the Live Responder Console
          to view active emergency alerts.
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-strong px-4 text-sm font-semibold text-surface hover:bg-strong/90"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Live Console
          </Link>
        </div>
      </div>
    </div>
  );
}
