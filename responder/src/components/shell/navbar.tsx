"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  Flame,
  FolderKanban,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  PawPrint,
  Phone,
  Radio,
  Settings2,
  UserCircle2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { copy } from "@/lib/copy";
import {
  formatRelativeTime,
  getEffectivePriority,
  getPriorityBadgeVariant,
} from "@/lib/geo";
import {
  clearOperatorSession,
  DEFAULT_OPERATOR_SESSION,
  readOperatorSession,
} from "@/lib/responder-session";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ResponderOperatorSession, SosCaseRow } from "@/lib/types";

const NAV_ITEMS = [
  { label: copy.nav.overview, href: "/", icon: LayoutDashboard },
  { label: copy.nav.cases, href: "/cases", icon: FolderKanban },
  { label: copy.nav.human, href: "/human", icon: HeartPulse },
  { label: copy.nav.animal, href: "/animal", icon: PawPrint },
  { label: copy.nav.fire, href: "/fire", icon: Flame },
  { label: copy.nav.backOffice, href: "/back-office", icon: Settings2 },
] as const;

function playNotificationBeep() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.setValueAtTime(988, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore autoplay blocks prior to user interaction
  }
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginRoute = pathname === "/login";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [alerts, setAlerts] = useState<SosCaseRow[]>([]);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(new Set());
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [operator, setOperator] = useState<ResponderOperatorSession>(
    DEFAULT_OPERATOR_SESSION,
  );
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const soundRef = useRef(soundEnabled);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const sync = () => setOperator(readOperatorSession());
    const raf = window.requestAnimationFrame(sync);
    window.addEventListener("rakshak-operator-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("rakshak-operator-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();

    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const json = (await res.json()) as {
            ok?: boolean;
            data?: { user?: { email?: string } };
          };
          setSignedInEmail(json.data?.user?.email ?? null);
        } else {
          setSignedInEmail(null);
        }
      })
      .catch(() => {
        if (active) setSignedInEmail(null);
      });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session?.user) {
        setSignedInEmail(null);
      }
    });

    if (isLoginRoute) {
      return () => {
        active = false;
        authSub.subscription.unsubscribe();
      };
    }

    const syncAlertsFromApi = async () => {
      try {
        const res = await fetch("/api/cases", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as {
          ok?: boolean;
          data?: { cases?: Array<{ sosCase: SosCaseRow }> };
        };
        if (json.ok && json.data?.cases) {
          const rows = json.data.cases.slice(0, 8).map((c) => c.sosCase);
          setAlerts(rows);
          setUnreadIds((prev) => {
            const next = new Set(prev);
            for (const r of rows) {
              if (r.status === "reported") next.add(r.id);
            }
            return next;
          });
        }
      } catch {
        // Ignore transient network errors
      }
    };

    void syncAlertsFromApi();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncAlertsFromApi();
      }
    }, 5000);

    const channel = supabase
      .channel("rakshak-navbar-alerts")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "sos_cases" },
        (payload) => {
          const row = payload.new as SosCaseRow | undefined;
          if (!row?.id) return;
          setAlerts((prev) => {
            const without = prev.filter((item) => item.id !== row.id);
            return [row, ...without].slice(0, 8);
          });
          if (payload.eventType === "INSERT") {
            setUnreadIds((prev) => new Set(prev).add(row.id));
            if (soundRef.current) playNotificationBeep();
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      window.clearInterval(interval);
      authSub.subscription.unsubscribe();
      void supabase.removeChannel(channel);
    };
  }, [isLoginRoute, pathname]);

  async function handleSignOut() {
    const supabase = getSupabaseBrowserClient();
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    await supabase.auth.signOut().catch(() => {});
    clearOperatorSession();
    setSignedInEmail(null);
    setMobileOpen(false);
    router.push("/login");
    router.refresh();
  }

  const isRouteActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const unreadCount = unreadIds.size;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border-default bg-surface/95 backdrop-blur-xs">
      {/* Direct emergency helplines strip (always visible) */}
      <div className="w-full bg-strong text-surface">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-2 px-4 py-1 sm:px-6">
          <div className="flex items-center gap-2 truncate text-[11px] font-medium text-surface/85 sm:text-caption">
            <Radio className="size-3.5 shrink-0 text-story-lime" aria-hidden="true" />
            <span className="truncate">{copy.brand.portalName}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {copy.emergencyNumbers.map((item) => (
              <a
                key={item.code}
                href={item.href}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-sm px-1.5 text-[11px] font-semibold text-surface transition-colors hover:bg-surface/10 sm:min-h-[36px] sm:gap-1.5 sm:px-2 sm:text-caption"
              >
                <Phone className="size-3 text-story-amber sm:size-3.5" aria-hidden="true" />
                <span className="font-mono tabular-nums">{item.code}</span>
                <span className="hidden text-surface/75 sm:inline">{item.label}</span>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Main Navigation */}
      <div className="mx-auto flex min-h-[60px] max-w-[1360px] items-center justify-between gap-3 px-4 py-1.5 sm:px-6 md:min-h-[68px]">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="inline-flex min-h-[44px] items-center gap-2.5 font-heading text-body-lg font-bold tracking-tight text-strong"
        >
          <Image
            src="/images/rakshak-mark.png"
            alt=""
            width={30}
            height={33}
            className="h-8 w-auto object-contain"
            priority
          />
          <span>{copy.brand.name}</span>
          <span className="hidden rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wide text-accent-primary sm:inline-block">
            Responder
          </span>
        </Link>

        {/* Desktop Nav (hidden on /login) */}
        {!isLoginRoute && signedInEmail ? (
          <nav aria-label="Responder navigation" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const active = isRouteActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-body-sm font-medium transition-colors",
                    active
                      ? "bg-strong font-semibold text-surface"
                      : "text-muted-ink hover:bg-surface-subtle hover:text-strong",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        ) : (
          <span className="hidden rounded-full border border-border-default bg-surface-subtle px-3 py-1 text-xs font-medium text-muted-ink lg:inline-block">
            Authorized Responder Authentication Required
          </span>
        )}

        {/* Right Actions: Live Notifications + Profile + Sign Out + Mobile Menu */}
        <div className="flex items-center gap-2">
          {!isLoginRoute && signedInEmail ? (
            <>
              {/* Live Notification Bell */}
              <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label={`Live alerts (${unreadCount} unread)`}
              aria-expanded={notifOpen}
              className="relative inline-flex size-11 items-center justify-center rounded-full border border-border-default bg-surface text-strong transition-colors hover:bg-surface-subtle"
            >
              <Bell className="size-5" aria-hidden="true" />
              {unreadCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-primary px-1 font-mono text-[10px] font-bold text-surface">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </button>

            {notifOpen ? (
              <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-border-default bg-surface shadow-layered-lg sm:w-96">
                <div className="flex items-center justify-between border-b border-border-default bg-canvas/70 px-4 py-3">
                  <div>
                    <p className="text-sm font-bold text-strong">
                      {copy.notifications.title}
                    </p>
                    <p className="text-[11px] text-subtle-ink">
                      {unreadCount} unread incoming alerts
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      title={soundEnabled ? "Mute alert chime" : "Enable alert chime"}
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-border-default bg-surface text-strong hover:bg-surface-subtle"
                    >
                      {soundEnabled ? (
                        <Volume2 className="size-3.5 text-accent-primary" />
                      ) : (
                        <VolumeX className="size-3.5 text-subtle-ink" />
                      )}
                    </button>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setUnreadIds(new Set())}
                        className="rounded-lg px-2 py-1 text-[11px] font-semibold text-accent-primary hover:bg-accent-soft"
                      >
                        {copy.notifications.markAllRead}
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="max-h-80 divide-y divide-border-default overflow-y-auto">
                  {alerts.length === 0 ? (
                    <p className="p-5 text-center text-xs text-muted-ink">
                      {copy.notifications.empty}
                    </p>
                  ) : (
                    alerts.map((item) => {
                      const prio = getEffectivePriority(item);
                      const isUnread = unreadIds.has(item.id);
                      return (
                        <Link
                          key={item.id}
                          href={`/cases/${encodeURIComponent(item.case_code)}`}
                          onClick={() => {
                            setNotifOpen(false);
                            setUnreadIds((prev) => {
                              const next = new Set(prev);
                              next.delete(item.id);
                              return next;
                            });
                          }}
                          className={cn(
                            "block px-4 py-3 transition-colors hover:bg-surface-subtle/60",
                            isUnread ? "bg-accent-soft/35" : "",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-strong">
                                {item.case_code}
                              </span>
                              <Badge variant={getPriorityBadgeVariant(prio)}>
                                {copy.priorities[prio]}
                              </Badge>
                            </div>
                            <span className="font-mono text-[11px] text-subtle-ink">
                              {formatRelativeTime(item.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs font-medium text-strong">
                            {item.triage_summary}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-ink">
                            {copy.categoryShort[item.category]} · {item.location_address}
                          </p>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {/* Profile / Auth Pill */}
          <Link
            href={signedInEmail ? "/profile" : "/login"}
            onClick={() => setMobileOpen(false)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-strong py-1.5 pl-3 pr-1.5 text-caption font-semibold text-surface transition-transform hover:scale-[1.02]"
          >
            <UserCircle2 className="size-4 text-story-amber" aria-hidden="true" />
            <span className="hidden max-w-[140px] truncate sm:inline">
              {signedInEmail ? operator.operatorName : copy.nav.login}
            </span>
            <span className="font-mono text-[11px] sm:hidden">
              {signedInEmail ? operator.badgeId : "Login"}
            </span>
            <span className="inline-flex size-7 items-center justify-center rounded-full bg-story-amber text-strong">
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </span>
          </Link>

          {signedInEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="hidden size-11 items-center justify-center rounded-full border border-border-default bg-surface text-strong transition-colors hover:bg-danger-soft hover:text-danger sm:inline-flex"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          ) : null}

          {!isLoginRoute && signedInEmail ? (
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex size-11 items-center justify-center rounded-lg border border-border-default bg-surface text-strong hover:bg-surface-subtle lg:hidden"
            >
              {mobileOpen ? (
                <X className="size-5" aria-hidden="true" />
              ) : (
                <Menu className="size-5" aria-hidden="true" />
              )}
            </button>
          ) : null}
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-strong py-1.5 pl-3 pr-1.5 text-caption font-semibold text-surface"
            >
              <UserCircle2 className="size-4 text-story-amber" aria-hidden="true" />
              <span>{copy.nav.login}</span>
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-story-amber text-strong">
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Hamburger Drawer */}
      {mobileOpen && !isLoginRoute && signedInEmail ? (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation"
          className="border-t border-border-default bg-surface px-4 pb-4 pt-2 shadow-layered-md lg:hidden"
        >
          <div className="mb-2 rounded-lg bg-surface-subtle p-3 text-caption">
            <p className="font-semibold text-strong">{operator.operatorName}</p>
            <p className="text-muted-ink">
              {signedInEmail ? signedInEmail : operator.dispatchHub}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isRouteActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex min-h-[44px] items-center justify-between rounded-lg px-3 text-body-sm font-medium transition-colors",
                    active
                      ? "bg-strong font-semibold text-surface"
                      : "text-muted-ink hover:bg-surface-subtle hover:text-strong",
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="size-4" aria-hidden="true" />
                    {item.label}
                  </span>
                  <ArrowUpRight className="size-4 opacity-50" aria-hidden="true" />
                </Link>
              );
            })}
            <Link
              href="/profile"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 text-body-sm font-medium text-muted-ink hover:bg-surface-subtle hover:text-strong"
            >
              <span className="inline-flex items-center gap-2">
                <UserCircle2 className="size-4" aria-hidden="true" />
                {copy.nav.profile}
              </span>
              <ArrowUpRight className="size-4 opacity-50" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 text-body-sm font-medium text-danger hover:bg-danger-soft"
            >
              <span className="inline-flex items-center gap-2">
                <LogOut className="size-4" aria-hidden="true" />
                Sign Out
              </span>
            </button>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
