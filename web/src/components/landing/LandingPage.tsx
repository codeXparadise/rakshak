import React, { useState } from "react";
import {
  ArrowUpRight,
  Download,
  Flame,
  HeartPulse,
  Menu,
  PawPrint,
  Phone,
  Smartphone,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { RakshakStoryCanvas } from "./rakshak-story-canvas";
import { copy } from "../../lib/copy";
import { scaleOnHover } from "../../lib/motion";
import {
  ANDROID_APK_DOWNLOAD_URL,
  OFFICIAL_LOGO_PATH,
} from "../../utils/emergencyLogic";
import { ThemeToggle } from "../ThemeToggle";

interface LandingPageProps {
  resolvedDark: boolean;
  onToggleTheme: () => void;
  onSignIn: () => void;
  onReportEmergency: () => void;
}

const CATEGORY_ACCENTS = {
  human: { icon: HeartPulse, bar: "border-l-accent-primary" },
  animal_bird: { icon: PawPrint, bar: "border-l-story-amber" },
  fire_rescue: { icon: Flame, bar: "border-l-strong" },
} as const;

const GUARANTEES = [
  {
    code: "01",
    label: "Self SOS",
    title: "10s safety countdown + instant Accept",
    detail:
      "Trigger Self SOS with a 10-second countdown, tap Accept & Dispatch Now for immediate help, or Cancel if safe.",
  },
  {
    code: "02",
    label: "Location",
    title: "One-tap GPS detection or incident address",
    detail:
      "Separate from your saved profile address, auto-detect the exact incident coordinates or enter a nearby landmark.",
  },
  {
    code: "03",
    label: "Evidence",
    title: "10-second voice note & photo capture",
    detail:
      "Record ambient audio or attach camera/gallery photos synced directly to Supabase Storage with your case.",
  },
  {
    code: "04",
    label: "Tracking",
    title: "Live Cases table, Trusted Circle & Alerts",
    detail:
      "Search and track every dispatch stage in real time, alert your Trusted Circle, and receive live responder popups.",
  },
] as const;

const SYSTEM_FACTS = [
  {
    value: "10s",
    unit: "self sos",
    caption: "Safety countdown with immediate Accept & Dispatch or Cancel.",
  },
  {
    value: "3",
    unit: "categories",
    caption: "Human Emergency, Animal & Bird Rescue, and Fire & Hazards.",
  },
  {
    value: "112",
    unit: "108 / 101",
    caption: "Direct official India emergency helplines kept on every SOS screen.",
  },
] as const;

const PROJECT_STEPS = [
  {
    number: "1",
    title: "Choose Self or Witness SOS",
    line: "Launch 10s Self SOS for yourself or report a Third-Person emergency for someone nearby.",
  },
  {
    number: "2",
    title: "Detect Incident Location & Evidence",
    line: "Auto-detect the incident's GPS coordinates, pick the emergency category, and attach audio or photos.",
  },
  {
    number: "3",
    title: "Track Live in Cases & Alerts",
    line: "Follow responder dispatch, ETA, and real-time timeline updates from your RAKSHAK dashboard.",
  },
] as const;

export const LandingPage: React.FC<LandingPageProps> = ({
  resolvedDark,
  onToggleTheme,
  onSignIn,
  onReportEmergency,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-dvh w-full bg-canvas text-strong flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 w-full border-b border-border-default bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <a href="#" className="inline-flex items-center gap-2.5">
              <img
                src={OFFICIAL_LOGO_PATH}
                alt="RAKSHAK"
                className="h-8 w-8 rounded-lg object-contain"
              />
              <span className="font-heading text-base font-bold tracking-tight text-strong">
                {copy.brand.name}
              </span>
            </a>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-5">
              <a
                href="#overview-content"
                className="text-caption font-medium text-muted-ink transition-colors hover:text-strong"
              >
                {copy.nav.home}
              </a>
              <a
                href="#how-it-works"
                className="text-caption font-medium text-muted-ink transition-colors hover:text-strong"
              >
                How it works
              </a>
            </nav>
          </div>

          <div className="hidden md:flex items-center gap-2.5">
            <ThemeToggle resolvedDark={resolvedDark} onToggle={onToggleTheme} />

            <a
              href={ANDROID_APK_DOWNLOAD_URL}
              download="rakshak.apk"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-default bg-surface-subtle px-3.5 text-caption font-semibold text-strong transition-colors hover:bg-surface"
            >
              <Download className="size-3.5 text-accent-primary" aria-hidden="true" />
              <span>Download App</span>
            </a>

            <a
              href="tel:112"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-3.5 text-caption font-semibold text-accent-primary transition-colors hover:bg-accent-primary hover:text-accent-primary-foreground"
            >
              <Phone className="size-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">112</span>
              <span>{copy.nav.emergencyStripLabel}</span>
            </a>

            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex min-h-[40px] items-center rounded-full border border-border-default bg-surface px-4 text-caption font-semibold text-strong transition-colors hover:bg-surface-subtle cursor-pointer"
            >
              {copy.nav.login}
            </button>

            <button
              type="button"
              onClick={onReportEmergency}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-accent-primary px-4 text-caption font-semibold text-accent-primary-foreground shadow-layered-sm transition-colors hover:bg-accent-primary-hover cursor-pointer"
            >
              <span>{copy.nav.report}</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle menu"
            className="md:hidden inline-flex size-10 items-center justify-center rounded-lg border border-border-default bg-surface text-strong"
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-border-default bg-surface px-4 py-4 space-y-3">
            <a
              href="#overview-content"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-body-sm font-medium text-muted-ink"
            >
              {copy.nav.home}
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-body-sm font-medium text-muted-ink"
            >
              How it works
            </a>
            <div className="flex flex-col gap-2 pt-2">
              <a
                href={ANDROID_APK_DOWNLOAD_URL}
                download="rakshak.apk"
                onClick={() => setMobileOpen(false)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-border-default bg-surface-subtle text-caption font-semibold text-strong"
              >
                <Download className="size-4 text-accent-primary" aria-hidden="true" />
                <span>Download Android APK (Beta Testing)</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignIn();
                }}
                className="w-full min-h-[44px] rounded-lg border border-border-default bg-surface text-caption font-semibold text-strong"
              >
                {copy.nav.login}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onReportEmergency();
                }}
                className="w-full min-h-[44px] rounded-lg bg-accent-primary text-caption font-semibold text-accent-primary-foreground"
              >
                {copy.nav.report}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full">
        <div className="space-y-16 pb-10 sm:space-y-24">
          {/* 1. Full-bleed scroll storytelling narrative */}
          <RakshakStoryCanvas onReportClick={onReportEmergency} />

          {/* 1.5 Android Beta Testing APK Download */}
          <section
            aria-label="Download Android APK for Beta Testing"
            className="mx-auto max-w-[1200px] px-4 sm:px-6"
          >
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-accent-border bg-surface p-5 shadow-layered-sm sm:flex-row sm:items-center sm:p-6">
              <div className="flex items-start gap-3.5">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-primary">
                  <Smartphone className="size-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-accent-primary">
                    Android App · Beta Testing
                  </span>
                  <p className="font-heading text-body-lg font-bold text-strong">
                    Click to download the Android APK (Beta Testing)
                  </p>
                  <p className="text-body-sm text-muted-ink">
                    Install rakshak.apk on Android 8.0+ devices for GPS SOS dispatch, CameraX evidence capture, and real-time responder tracking.
                  </p>
                </div>
              </div>
              <a
                href={ANDROID_APK_DOWNLOAD_URL}
                download="rakshak.apk"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-strong px-5 text-caption font-semibold text-surface shadow-layered-sm transition-transform hover:scale-[1.02]"
              >
                <Download className="size-4" aria-hidden="true" />
                <span>Download rakshak.apk</span>
              </a>
            </div>
          </section>

          {/* 2. Architectural overview split */}
          <section
            id="overview-content"
            aria-labelledby="dispatch-overview-heading"
            className="mx-auto max-w-[1200px] px-4 sm:px-6 grid items-start gap-8 scroll-mt-24 lg:grid-cols-12 lg:gap-12"
          >
            <div className="space-y-4 lg:sticky lg:top-28 lg:col-span-5">
              <p className="font-mono text-caption font-semibold uppercase tracking-widest text-accent-primary">
                How Dispatch Works
              </p>
              <h2
                id="dispatch-overview-heading"
                className="font-heading text-h2 font-bold leading-tight tracking-tight text-strong sm:text-h1"
              >
                Verified reporting, direct to local responders.
              </h2>
              <p className="max-w-[60ch] text-body leading-relaxed text-muted-ink sm:text-body-lg">
                Every report waits for backend storage before showing a reference code, routes by confirmed category and area, and records each status change on the server.
              </p>
            </div>

            <div className="divide-y divide-border-default overflow-hidden rounded-xl border border-border-default bg-surface shadow-layered-sm lg:col-span-7">
              {GUARANTEES.map((item) => (
                <motion.article
                  key={item.code}
                  initial={{ opacity: 1, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                  className="grid gap-3 p-5 sm:grid-cols-12 sm:items-baseline sm:gap-6 sm:p-6"
                >
                  <div className="flex items-center gap-2.5 sm:col-span-4">
                    <span className="font-mono text-caption font-bold text-accent-primary">
                      {item.code}
                    </span>
                    <span className="font-mono text-caption uppercase tracking-wider text-muted-ink">
                      {item.label}
                    </span>
                  </div>
                  <div className="space-y-1 sm:col-span-8">
                    <h3 className="font-heading text-body-lg font-bold text-strong">
                      {item.title}
                    </h3>
                    <p className="text-body-sm leading-relaxed text-muted-ink sm:text-body">
                      {item.detail}
                    </p>
                  </div>
                </motion.article>
              ))}
            </div>
          </section>

          {/* 3. Architectural stat ledger */}
          <section
            aria-label="Operational specifications"
            className="mx-auto max-w-[1200px] px-4 sm:px-6"
          >
            <div className="grid divide-y divide-border-default overflow-hidden rounded-xl border border-border-default bg-surface shadow-layered-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {SYSTEM_FACTS.map((fact) => (
                <div key={fact.value} className="p-6 sm:p-7">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-heading text-h1 font-bold tracking-tight text-strong sm:text-display">
                      {fact.value}
                    </span>
                    <span className="font-mono text-caption font-semibold uppercase tracking-wide text-muted-ink">
                      {fact.unit}
                    </span>
                  </div>
                  <p className="mt-2.5 max-w-[36ch] text-body-sm leading-relaxed text-muted-ink sm:text-body">
                    {fact.caption}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 5. How it works (3-step editorial sequence) */}
          <section
            id="how-it-works"
            aria-labelledby="how-heading"
            className="mx-auto max-w-[1200px] px-4 sm:px-6 space-y-6 sm:space-y-8 scroll-mt-24"
          >
            <div className="space-y-1.5">
              <p className="font-mono text-caption font-semibold uppercase tracking-widest text-muted-ink">
                Step by Step
              </p>
              <h2
                id="how-heading"
                className="font-heading text-h2 font-bold tracking-tight text-strong"
              >
                {copy.landing.howItWorks.heading}
              </h2>
            </div>

            <div className="grid gap-5 sm:grid-cols-3 sm:gap-6">
              {PROJECT_STEPS.map((step) => (
                <div
                  key={step.number}
                  className="flex flex-col justify-between rounded-xl border border-border-default bg-surface p-6 shadow-layered-sm"
                >
                  <div className="space-y-3">
                    <span className="font-mono text-caption font-bold text-accent-primary">
                      STEP 0{step.number}
                    </span>
                    <h3 className="font-heading text-body-lg font-bold text-strong">
                      {step.title}
                    </h3>
                    <p className="max-w-[65ch] text-body-sm leading-relaxed text-muted-ink sm:text-body">
                      {step.line}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 6. Who we help */}
          <section
            aria-labelledby="who-heading"
            className="mx-auto max-w-[1200px] px-4 sm:px-6 space-y-6 sm:space-y-8"
          >
            <div className="space-y-1.5">
              <p className="font-mono text-caption font-semibold uppercase tracking-widest text-muted-ink">
                Incident Types
              </p>
              <h2
                id="who-heading"
                className="font-heading text-h2 font-bold tracking-tight text-strong"
              >
                {copy.landing.whoWeHelp.heading}
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 sm:gap-5">
              {copy.landing.whoWeHelp.cards.map((card) => {
                const config = CATEGORY_ACCENTS[card.id];
                const Icon = config.icon;
                return (
                  <motion.div
                    key={card.id}
                    variants={scaleOnHover}
                    initial="rest"
                    whileHover="hover"
                    whileTap="tap"
                  >
                    <button
                      type="button"
                      onClick={onReportEmergency}
                      className={`group w-full text-left flex min-h-[156px] flex-col justify-between rounded-xl border border-border-default border-l-4 ${config.bar} bg-surface p-5 shadow-layered-sm transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary sm:min-h-[176px] sm:p-6 cursor-pointer`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <Icon className="size-5 text-strong" aria-hidden="true" />
                        <ArrowUpRight
                          className="size-4 text-muted-ink transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-strong"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="space-y-1.5 pt-5">
                        <h3 className="font-heading text-body-lg font-bold text-strong">
                          {card.title}
                        </h3>
                        <p className="text-body-sm leading-relaxed text-muted-ink sm:text-body">
                          {card.description}
                        </p>
                      </div>
                    </button>
                  </motion.div>
                );
              })}
            </div>
          </section>

          {/* 7. Civic trust disclaimer & emergency dial strip */}
          <section
            aria-label="Privacy and official emergency numbers"
            className="mx-auto max-w-[1200px] px-4 sm:px-6"
          >
            <div className="flex flex-col justify-between gap-5 rounded-xl border border-border-default bg-surface p-5 shadow-layered-sm sm:flex-row sm:items-center sm:p-6">
              <p className="max-w-[65ch] text-body-sm leading-relaxed text-muted-ink sm:text-body">
                {copy.landing.trustStrip.sentence}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {copy.emergencyNumbers.map((item) => (
                  <a
                    key={item.code}
                    href={item.href}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent-soft px-4 py-2 text-caption font-semibold text-accent-primary transition-colors hover:bg-accent-primary hover:text-accent-primary-foreground"
                  >
                    <Phone className="size-3.5" aria-hidden="true" />
                    <span className="font-mono tabular-nums">{item.code}</span>
                    <span>{item.label}</span>
                  </a>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-auto w-full border-t border-border-default bg-surface">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-6 px-4 py-8 sm:px-6">
          <div className="flex flex-wrap items-center gap-6">
            <a href="#" className="inline-flex items-center gap-2">
              <img
                src={OFFICIAL_LOGO_PATH}
                alt=""
                className="h-6 w-6 rounded object-contain"
              />
              <span className="font-heading text-caption font-bold tracking-tight text-strong">
                {copy.brand.name}
              </span>
            </a>
            <nav aria-label="Footer navigation" className="flex items-center gap-5">
              <a
                href="#overview-content"
                className="inline-flex min-h-[44px] items-center text-caption text-muted-ink transition-colors hover:text-strong"
              >
                {copy.nav.home}
              </a>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex min-h-[44px] items-center text-caption text-muted-ink transition-colors hover:text-strong cursor-pointer"
              >
                {copy.nav.login}
              </button>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {copy.emergencyNumbers.map((item) => (
              <a
                key={item.code}
                href={item.href}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent-border bg-accent-soft px-3 text-caption font-semibold text-accent-primary transition-colors hover:bg-accent-primary hover:text-accent-primary-foreground"
              >
                <Phone className="size-3.5" aria-hidden="true" />
                <span className="font-mono tabular-nums">{item.code}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};
