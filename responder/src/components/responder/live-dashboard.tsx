"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  HeartPulse,
  MapPin,
  Mic,
  PawPrint,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Truck,
  Video,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { TacticalMap } from "@/components/map/tactical-map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-primitives";
import { copy } from "@/lib/copy";
import {
  buildGoogleMapsUrl,
  formatDateTime,
  formatRelativeTime,
  getEffectivePriority,
  getPriorityBadgeVariant,
  getStatusBadgeVariant,
} from "@/lib/geo";
import {
  DEFAULT_OPERATOR_SESSION,
  readOperatorSession,
} from "@/lib/responder-session";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  AiPriority,
  EnrichedSosCase,
  ResponderOperatorSession,
  Result,
  SafeZoneRow,
  SosCaseRow,
  SosCaseStatus,
  SosCategory,
} from "@/lib/types";

interface LiveDashboardProps {
  initialCases: EnrichedSosCase[];
  safeZones: SafeZoneRow[];
  dataWarning?: string;
}

type StatusFilter = "all" | "active" | SosCaseStatus;
type CategoryFilter = "all" | SosCategory;
type PriorityFilter = "all" | AiPriority;

function subscribeOperator(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => { };
  window.addEventListener("rakshak-operator-change", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("rakshak-operator-change", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getOperatorSnapshot(): ResponderOperatorSession {
  return readOperatorSession();
}

function getServerOperatorSnapshot(): ResponderOperatorSession {
  return DEFAULT_OPERATOR_SESSION;
}

function getCategoryIcon(category: SosCategory) {
  switch (category) {
    case "human":
      return <HeartPulse className="size-4 text-red-600" />;
    case "fire":
      return <Flame className="size-4 text-orange-600" />;
    case "animal":
      return <PawPrint className="size-4 text-teal-600" />;
  }
}

function getNextQuickAction(
  status: SosCaseStatus,
): { target: SosCaseStatus; label: string } | null {
  switch (status) {
    case "reported":
      return { target: "verified", label: "Verify" };
    case "verified":
      return { target: "dispatched", label: "Dispatch" };
    case "dispatched":
      return { target: "on_scene", label: "On Scene" };
    case "on_scene":
      return { target: "resolved", label: "Resolve" };
    case "resolved":
    case "cancelled":
      return null;
  }
}

export function LiveDashboard({
  initialCases,
  safeZones,
  dataWarning,
}: LiveDashboardProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const operator = useSyncExternalStore(
    subscribeOperator,
    getOperatorSnapshot,
    getServerOperatorSnapshot,
  );

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [realtimeState, setRealtimeState] = useState<
    "connecting" | "live" | "error"
  >("connecting");
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [aiBatchBusy, setAiBatchBusy] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState("");
  const [busyCaseCode, setBusyCaseCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [liveCases, setLiveCases] = useState<EnrichedSosCase[] | null>(null);
  const cases = liveCases ?? initialCases;
  const autoTriagedRef = useRef<Set<string>>(new Set());

  const syncFromServer = useCallback(async () => {
    try {
      const res = await fetch("/api/cases", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { cases?: EnrichedSosCase[] };
      };
      if (json.ok && json.data?.cases) {
        const latest = json.data.cases;
        setLiveCases(latest);
        setLastSyncAt(new Date().toLocaleTimeString());

        const pending = latest.find(
          (item) =>
            !item.sosCase.ai_analyzed_at &&
            !autoTriagedRef.current.has(item.sosCase.case_code),
        );
        if (pending) {
          autoTriagedRef.current.add(pending.sosCase.case_code);
          void fetch("/api/ai/triage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ caseCode: pending.sosCase.case_code }),
          })
            .then((r) => {
              if (r.ok) {
                void fetch("/api/cases", { cache: "no-store" })
                  .then((r2) => r2.json())
                  .then((j2: { ok?: boolean; data?: { cases?: EnrichedSosCase[] } }) => {
                    if (j2.ok && j2.data?.cases) setLiveCases(j2.data.cases);
                  });
              }
            })
            .catch(() => undefined);
        }
      }
    } catch {
      // Ignore transient network errors during background sync
    }
  }, []);

  const handleRefresh = useCallback(() => {
    void syncFromServer();
    router.refresh();
  }, [router, syncFromServer]);

  useEffect(() => {
    fetch("/api/ai/triage")
      .then((r) => r.json())
      .then((j: { ok?: boolean; data?: { online?: boolean } }) => {
        setAiOnline(Boolean(j?.data?.online));
      })
      .catch(() => setAiOnline(false));
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel("rakshak-overview-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "sos_cases" },
        () => {
          void syncFromServer();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "case_timeline_events" },
        () => {
          void syncFromServer();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "case_media" },
        () => {
          void syncFromServer();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setRealtimeState("live");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
          setRealtimeState("error");
      });

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncFromServer();
      }
    }, 3000);

    return () => {
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [syncFromServer]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let criticalCount = 0;
    let enRouteOrScene = 0;
    let closedCount = 0;
    let humanCount = 0;
    let animalCount = 0;
    let fireCount = 0;
    let prioCritical = 0;
    let prioMedium = 0;
    let prioLow = 0;
    let statusReported = 0;
    let statusVerified = 0;
    let statusDispatched = 0;
    let statusOnScene = 0;
    let statusResolved = 0;

    for (const item of cases) {
      const c = item.sosCase;
      const prio = getEffectivePriority(c);
      if (c.category === "human") humanCount += 1;
      else if (c.category === "animal") animalCount += 1;
      else if (c.category === "fire") fireCount += 1;

      if (prio === "critical") prioCritical += 1;
      else if (prio === "medium") prioMedium += 1;
      else prioLow += 1;

      if (c.status === "reported") statusReported += 1;
      else if (c.status === "verified") statusVerified += 1;
      else if (c.status === "dispatched") statusDispatched += 1;
      else if (c.status === "on_scene") statusOnScene += 1;
      else if (c.status === "resolved") statusResolved += 1;

      if (c.status === "resolved" || c.status === "cancelled") {
        closedCount += 1;
      } else {
        activeCount += 1;
        if (prio === "critical") criticalCount += 1;
      }
      if (c.status === "dispatched" || c.status === "on_scene") {
        enRouteOrScene += 1;
      }
    }
    const total = Math.max(1, cases.length);
    return {
      total: cases.length,
      activeCount,
      criticalCount,
      enRouteOrScene,
      closedCount,
      humanCount,
      animalCount,
      fireCount,
      humanPct: Math.round((humanCount / total) * 100),
      animalPct: Math.round((animalCount / total) * 100),
      firePct: Math.round((fireCount / total) * 100),
      prioCritical,
      prioMedium,
      prioLow,
      statusReported,
      statusVerified,
      statusDispatched,
      statusOnScene,
      statusResolved,
    };
  }, [cases]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = cases.filter((item) => {
      const c = item.sosCase;
      const prio = getEffectivePriority(c);

      if (statusFilter === "active") {
        if (c.status === "resolved" || c.status === "cancelled") return false;
      } else if (statusFilter !== "all" && c.status !== statusFilter) {
        return false;
      }

      if (categoryFilter !== "all" && c.category !== categoryFilter) {
        return false;
      }

      if (priorityFilter !== "all" && prio !== priorityFilter) {
        return false;
      }

      if (!q) return true;
      return [
        c.case_code,
        c.location_address,
        c.triage_summary,
        c.description ?? "",
        item.citizen?.full_name ?? "",
        item.citizen?.phone ?? "",
        item.primaryContact?.name ?? "",
        ...(c.quick_tags ?? []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    const rank: Record<AiPriority, number> = { critical: 0, medium: 1, low: 2 };
    return [...list].sort((a, b) => {
      const pa = rank[getEffectivePriority(a.sosCase)];
      const pb = rank[getEffectivePriority(b.sosCase)];
      if (pa !== pb) return pa - pb;
      return (
        new Date(b.sosCase.created_at).getTime() -
        new Date(a.sosCase.created_at).getTime()
      );
    });
  }, [cases, statusFilter, categoryFilter, priorityFilter, searchQuery]);

  async function handleQuickTransition(
    caseCode: string,
    targetStatus: SosCaseStatus,
  ) {
    setBusyCaseCode(caseCode);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/cases/${encodeURIComponent(caseCode)}/transition`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetStatus,
            responderUnit: operator.unitCallsign,
            dispatchCenter: operator.dispatchHub,
          }),
        },
      );
      const json = (await res.json()) as Result<SosCaseRow>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Failed to update case status.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `${caseCode} updated to ${copy.statuses[targetStatus]} (synced to user app).`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setBusyCaseCode(null);
    }
  }

  async function handleRunPendingAi() {
    setAiBatchBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/ai/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runPending: true }),
      });
      const json = (await res.json()) as Result<{ analyzedCount: number }>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "AI triage failed.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `Local AI analyzed ${json.data.analyzedCount} pending SOS case(s).`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Could not reach AI sidecar.",
      });
    } finally {
      setAiBatchBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Insight Header */}
      <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider ${realtimeState === "live"
                  ? "border-success-border bg-success-soft text-success"
                  : realtimeState === "error"
                    ? "border-danger-border bg-danger-soft text-danger"
                    : "border-warning-border bg-warning-soft text-warning"
                  }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${realtimeState === "live"
                    ? "animate-pulse bg-success"
                    : realtimeState === "error"
                      ? "bg-danger"
                      : "bg-warning"
                    }`}
                />
                {realtimeState === "live" ? "Live Sync On" : "Connecting"}
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${aiOnline
                  ? "border-info-border bg-info-soft text-info"
                  : "border-border-default bg-surface-subtle text-muted-ink"
                  }`}
              >
                <Bot className="size-3.5" />
                {aiOnline
                  ? "Local AI Ready (Mirage + Laya)"
                  : aiOnline === false
                    ? "Local AI Sidecar Offline"
                    : "Checking Local AI..."}
              </span>

              {lastSyncAt ? (
                <span className="font-mono text-xs text-subtle-ink">
                  Updated {lastSyncAt}
                </span>
              ) : null}
            </div>

            <h1 className="text-h1 font-bold tracking-tight text-strong">
              {copy.dashboard.title}
            </h1>
            <p className="max-w-2xl text-body-sm text-muted-ink">
              {copy.dashboard.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleRunPendingAi}
              disabled={aiBatchBusy}
              className="min-h-[44px]"
            >
              <Sparkles className="size-4 text-accent-primary" />
              {aiBatchBusy ? "Analyzing..." : "Run Local AI Triage"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleRefresh}
              aria-label="Refresh SOS queue"
              className="min-h-[44px]"
            >
              <RefreshCw className="size-4" />
            </Button>
          </div>
        </div>
      </section>

      {dataWarning ? (
        <div
          role="alert"
          className="rounded-xl border border-warning-border bg-warning-soft px-4 py-3 text-xs font-medium text-warning"
        >
          <strong>Database Access Notice:</strong> {dataWarning}
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-body-sm font-medium ${feedback.type === "success"
            ? "border-success-border bg-success-soft text-success"
            : "border-danger-border bg-danger-soft text-danger"
            }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Numerical KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("active");
            setPriorityFilter("all");
          }}
          className={`rounded-2xl border p-4 text-left transition-all ${statusFilter === "active" && priorityFilter === "all"
            ? "border-accent-primary bg-accent-soft/60"
            : "border-border-default bg-surface hover:border-border-strong"
            }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-subtle-ink">
            <span>Active SOS</span>
            <Activity className="size-4 text-accent-primary" />
          </div>
          <p className="mt-2 font-heading text-3xl font-bold text-strong">
            {stats.activeCount}
          </p>
          <p className="mt-0.5 text-xs text-muted-ink">Open incidents</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("active");
            setPriorityFilter("critical");
          }}
          className={`rounded-2xl border p-4 text-left transition-all ${priorityFilter === "critical"
            ? "border-danger bg-danger-soft/70"
            : "border-border-default bg-surface hover:border-border-strong"
            }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-subtle-ink">
            <span>Critical (AI)</span>
            <AlertTriangle className="size-4 text-danger" />
          </div>
          <p className="mt-2 font-heading text-3xl font-bold text-strong">
            {stats.criticalCount}
          </p>
          <p className="mt-0.5 text-xs text-muted-ink">AI-Suggested high urgency</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("dispatched");
            setPriorityFilter("all");
          }}
          className={`rounded-2xl border p-4 text-left transition-all ${statusFilter === "dispatched"
            ? "border-info bg-info-soft/70"
            : "border-border-default bg-surface hover:border-border-strong"
            }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-subtle-ink">
            <span>Units Active</span>
            <Truck className="size-4 text-info" />
          </div>
          <p className="mt-2 font-heading text-3xl font-bold text-strong">
            {stats.enRouteOrScene}
          </p>
          <p className="mt-0.5 text-xs text-muted-ink">Dispatched or on scene</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("resolved");
            setPriorityFilter("all");
          }}
          className={`rounded-2xl border p-4 text-left transition-all ${statusFilter === "resolved"
            ? "border-success bg-success-soft/70"
            : "border-border-default bg-surface hover:border-border-strong"
            }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-subtle-ink">
            <span>Resolved</span>
            <CheckCircle2 className="size-4 text-success" />
          </div>
          <p className="mt-2 font-heading text-3xl font-bold text-strong">
            {stats.closedCount}
          </p>
          <p className="mt-0.5 text-xs text-muted-ink">Completed cases</p>
        </button>
      </section>

      {/* Categorical & Numerical Stats Graphs */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Donut Chart + Division Links */}
        <div className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-strong">
                Categorical Split (Divisions)
              </h2>
              <p className="text-xs text-muted-ink">
                Click a division to open its dedicated board
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-strong">
              {stats.total} total
            </span>
          </div>

          <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
            {/* SVG Donut Graph */}
            <div className="relative flex size-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 100 100" className="size-36 -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="#ede6d6"
                  strokeWidth="14"
                />
                {stats.total > 0 ? (
                  <>
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth="14"
                      strokeDasharray={`${(stats.humanCount / stats.total) * 238.76} 238.76`}
                      strokeDashoffset="0"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#0d9488"
                      strokeWidth="14"
                      strokeDasharray={`${(stats.animalCount / stats.total) * 238.76} 238.76`}
                      strokeDashoffset={`${-((stats.humanCount / stats.total) * 238.76)}`}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#ea580c"
                      strokeWidth="14"
                      strokeDasharray={`${(stats.fireCount / stats.total) * 238.76} 238.76`}
                      strokeDashoffset={`${-(((stats.humanCount + stats.animalCount) / stats.total) * 238.76)}`}
                    />
                  </>
                ) : null}
              </svg>
              <div className="absolute text-center">
                <p className="font-heading text-2xl font-bold text-strong">
                  {stats.total}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-subtle-ink">
                  Cases
                </p>
              </div>
            </div>

            <div className="w-full space-y-2.5">
              {[
                {
                  key: "human" as const,
                  title: "Human SOS",
                  count: stats.humanCount,
                  pct: stats.humanPct,
                  href: "/human",
                  dotClass: "bg-red-600",
                },
                {
                  key: "animal" as const,
                  title: "Animal Rescue",
                  count: stats.animalCount,
                  pct: stats.animalPct,
                  href: "/animal",
                  dotClass: "bg-teal-600",
                },
                {
                  key: "fire" as const,
                  title: "Fire & Events",
                  count: stats.fireCount,
                  pct: stats.firePct,
                  href: "/fire",
                  dotClass: "bg-orange-600",
                },
              ].map((div) => (
                <Link
                  key={div.key}
                  href={div.href}
                  className="flex items-center justify-between rounded-xl border border-border-default bg-canvas/50 px-3 py-2 text-xs transition-colors hover:border-border-strong hover:bg-surface-subtle/60"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-strong">
                    <span className={`size-2.5 rounded-full ${div.dotClass}`} />
                    {div.title}
                  </span>
                  <span className="font-mono font-bold text-strong">
                    {div.count}{" "}
                    <span className="font-normal text-subtle-ink">
                      ({div.pct}%)
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Bar Charts: AI-Suggested Impact & Status Pipeline */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          {/* AI-Suggested Severity Bar Graph */}
          <div className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
            <h2 className="text-sm font-bold text-strong">
              AI-Suggested Impact Distribution
            </h2>
            <p className="text-xs text-muted-ink">
              Click a bar to filter queue by severity
            </p>
            <div className="mt-4 space-y-3">
              {[
                {
                  key: "critical" as const,
                  label: "Critical",
                  count: stats.prioCritical,
                  barClass: "bg-red-600",
                },
                {
                  key: "medium" as const,
                  label: "Medium",
                  count: stats.prioMedium,
                  barClass: "bg-amber-500",
                },
                {
                  key: "low" as const,
                  label: "Low",
                  count: stats.prioLow,
                  barClass: "bg-emerald-600",
                },
              ].map((row) => {
                const pct =
                  stats.total > 0
                    ? Math.round((row.count / stats.total) * 100)
                    : 0;
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => {
                      setStatusFilter("all");
                      setPriorityFilter(row.key);
                    }}
                    className="block w-full text-left"
                  >
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-strong">{row.label}</span>
                      <span className="font-mono text-subtle-ink">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className={`h-full rounded-full transition-all ${row.barClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Numerical Stage Pipeline Graph */}
          <div className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
            <h2 className="text-sm font-bold text-strong">
              Live Response Pipeline
            </h2>
            <p className="text-xs text-muted-ink">
              Case progression across 5 protocol stages
            </p>
            <div className="mt-4 flex h-32 items-end justify-between gap-2 pt-2">
              {[
                {
                  key: "reported" as const,
                  label: "New",
                  count: stats.statusReported,
                  color: "bg-red-600",
                },
                {
                  key: "verified" as const,
                  label: "Verified",
                  count: stats.statusVerified,
                  color: "bg-amber-500",
                },
                {
                  key: "dispatched" as const,
                  label: "Sent",
                  count: stats.statusDispatched,
                  color: "bg-blue-600",
                },
                {
                  key: "on_scene" as const,
                  label: "Scene",
                  count: stats.statusOnScene,
                  color: "bg-indigo-600",
                },
                {
                  key: "resolved" as const,
                  label: "Done",
                  count: stats.statusResolved,
                  color: "bg-emerald-600",
                },
              ].map((bar) => {
                const maxStage = Math.max(
                  1,
                  stats.statusReported,
                  stats.statusVerified,
                  stats.statusDispatched,
                  stats.statusOnScene,
                  stats.statusResolved,
                );
                const heightPct = Math.max(
                  8,
                  Math.round((bar.count / maxStage) * 100),
                );
                return (
                  <button
                    key={bar.key}
                    type="button"
                    onClick={() => {
                      setPriorityFilter("all");
                      setStatusFilter(bar.key);
                    }}
                    className="flex flex-1 flex-col items-center gap-1.5"
                  >
                    <span className="font-mono text-[11px] font-bold text-strong">
                      {bar.count}
                    </span>
                    <div className="flex h-20 w-full items-end rounded-md bg-surface-subtle/60 p-1">
                      <div
                        className={`w-full rounded ${bar.color}`}
                        style={{ height: `${bar.count === 0 ? 4 : heightPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-subtle-ink">
                      {bar.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Simple 1-Click Multi-Filter Strip */}
      <section className="space-y-3 rounded-2xl border border-border-default bg-surface p-4 shadow-layered-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle-ink" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search case code, citizen, phone, area, or trusted contact..."
              className="pl-10"
              aria-label="Search SOS cases"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", "critical", "medium", "low"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`min-h-[40px] rounded-lg border px-3 text-xs font-semibold transition-colors ${priorityFilter === p
                  ? "border-strong bg-strong text-surface"
                  : "border-border-default bg-canvas/60 text-strong hover:bg-surface-subtle"
                  }`}
              >
                {p === "all" ? "All Impact" : copy.priorities[p]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-default pt-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "active", label: "Active Only" },
                { key: "all", label: "All Cases" },
                { key: "reported", label: "Reported" },
                { key: "verified", label: "Verified" },
                { key: "dispatched", label: "Dispatched" },
                { key: "on_scene", label: "On Scene" },
                { key: "resolved", label: "Resolved" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-colors ${statusFilter === tab.key
                  ? "bg-accent-primary text-accent-primary-foreground"
                  : "bg-surface-subtle text-muted-ink hover:text-strong"
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["all", "human", "animal", "fire"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${categoryFilter === cat
                  ? "border-strong bg-strong text-surface"
                  : "border-border-default bg-surface text-muted-ink hover:text-strong"
                  }`}
              >
                {cat === "all" ? "All Divisions" : copy.categoryShort[cat]}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Split Command Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Scannable Live Feed */}
        <div className="space-y-3 lg:col-span-7">
          {filteredCases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center">
              <Radio className="mx-auto size-8 text-accent-primary" />
              <h2 className="mt-3 text-h3 font-bold text-strong">
                {cases.length === 0
                  ? copy.dashboard.emptyTitle
                  : "No cases match current filters"}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-body-sm text-muted-ink">
                Try resetting filters or visit Back-Office to trigger a drill SOS.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setStatusFilter("all");
                    setCategoryFilter("all");
                    setPriorityFilter("all");
                    setSearchQuery("");
                  }}
                >
                  Show All Cases
                </Button>
                <Link
                  href="/back-office"
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-strong px-4 text-xs font-semibold text-surface"
                >
                  Open Back-Office
                </Link>
              </div>
            </div>
          ) : (
            filteredCases.map((entry, idx) => {
              const { sosCase, citizen, primaryContact, mediaBreakdown } = entry;
              const prio = getEffectivePriority(sosCase);
              const quickAction = getNextQuickAction(sosCase.status);
              const mapsUrl = buildGoogleMapsUrl(
                sosCase.latitude,
                sosCase.longitude,
                sosCase.location_address,
              );

              return (
                <motion.article
                  key={sosCase.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(idx * 0.02, 0.15) }}
                  className="rounded-2xl border border-border-default bg-surface p-4 shadow-layered-sm transition-shadow hover:shadow-layered-md sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-strong px-2.5 py-1 font-mono text-xs font-bold text-surface">
                        {sosCase.case_code}
                      </span>
                      <Badge variant={getPriorityBadgeVariant(prio)}>
                        AI-Suggested: {copy.priorities[prio]}
                      </Badge>
                      <Badge variant={getStatusBadgeVariant(sosCase.status)}>
                        {copy.statuses[sosCase.status]}
                      </Badge>
                      <Badge variant="outline" className="gap-1">
                        {getCategoryIcon(sosCase.category)}
                        {copy.categoryShort[sosCase.category]}
                      </Badge>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-subtle-ink">
                      <Clock className="size-3.5" />
                      {formatRelativeTime(sosCase.created_at)}
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-base font-bold text-strong">
                    {sosCase.triage_summary}
                  </h2>

                  {sosCase.ai_reasoning ? (
                    <p className="mt-1.5 rounded-lg border border-info-border bg-info-soft/50 px-3 py-1.5 text-xs text-strong">
                      <strong className="text-info">AI Insight:</strong>{" "}
                      {sosCase.ai_reasoning}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-ink">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-accent-primary hover:underline"
                    >
                      <MapPin className="size-3.5 shrink-0" />
                      <span className="max-w-[240px] truncate">
                        {sosCase.location_address}
                      </span>
                      <ExternalLink className="size-3" />
                    </a>
                    <span className="font-mono text-[11px] text-subtle-ink">
                      {sosCase.distance_km.toFixed(1)} km · ETA {sosCase.eta_minutes}m
                    </span>
                    <span>
                      Citizen:{" "}
                      <strong className="text-strong">
                        {citizen?.full_name ?? "Verified"}
                      </strong>
                    </span>
                    {primaryContact ? (
                      <span>
                        Trusted:{" "}
                        <strong className="text-strong">
                          {primaryContact.name}
                        </strong>
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-default pt-3">
                    <div className="flex items-center gap-3 font-mono text-xs text-subtle-ink">
                      <span className="inline-flex items-center gap-1">
                        <Camera className="size-3.5" /> {mediaBreakdown.image}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Video className="size-3.5" /> {mediaBreakdown.video}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Mic className="size-3.5" /> {mediaBreakdown.audio}
                      </span>
                      <span>· {formatDateTime(sosCase.created_at)}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {quickAction ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyCaseCode === sosCase.case_code}
                          onClick={() =>
                            handleQuickTransition(
                              sosCase.case_code,
                              quickAction.target,
                            )
                          }
                          className="min-h-[40px]"
                        >
                          {busyCaseCode === sosCase.case_code
                            ? "Updating..."
                            : quickAction.label}
                        </Button>
                      ) : null}
                      <Link
                        href={`/cases/${encodeURIComponent(sosCase.case_code)}`}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-strong hover:bg-surface-subtle"
                      >
                        Details
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })
          )}
        </div>

        {/* Right: Live Map & Activity Feed */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="sticky top-28 space-y-4">
            <div className="rounded-2xl border border-border-default bg-surface p-4 shadow-layered-sm">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-h3 font-bold text-strong">Live Tactical Map</h2>
                  <p className="text-xs text-muted-ink">
                    {filteredCases.length} plotted cases · {safeZones.length} hubs
                  </p>
                </div>
                <Link
                  href="/safe-zones"
                  className="text-xs font-semibold text-accent-primary hover:underline"
                >
                  All Hubs
                </Link>
              </div>
              <TacticalMap
                cases={filteredCases.map((c) => c.sosCase)}
                safeZones={safeZones}
                heightClassName="h-[340px]"
                onSelectCase={(code) =>
                  router.push(`/cases/${encodeURIComponent(code)}`)
                }
              />
            </div>

            {/* Quick Live Activity Feed */}
            <div className="rounded-2xl border border-border-default bg-surface p-4 shadow-layered-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-strong">
                  Live Activity Stream
                </h3>
                <span className="font-mono text-[11px] text-subtle-ink">
                  Latest 5 events
                </span>
              </div>
              <ul className="mt-3 divide-y divide-border-default">
                {cases.slice(0, 5).map((entry) => {
                  const activeStep =
                    entry.timeline.find((t) => t.status === "active") ??
                    entry.timeline[entry.timeline.length - 1];
                  return (
                    <li key={entry.sosCase.id} className="py-2.5 text-xs">
                      <Link
                        href={`/cases/${encodeURIComponent(entry.sosCase.case_code)}`}
                        className="flex items-center justify-between gap-2 hover:text-accent-primary"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-strong">
                            {entry.sosCase.case_code} ·{" "}
                            {activeStep?.title ?? copy.statuses[entry.sosCase.status]}
                          </p>
                          <p className="truncate text-subtle-ink">
                            {entry.sosCase.location_address}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-subtle-ink">
                          {formatRelativeTime(entry.sosCase.updated_at)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
