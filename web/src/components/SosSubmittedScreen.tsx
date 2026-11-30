import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import type { SosCase } from '../types/rakshak';
import { OFFICIAL_LOGO_PATH } from '../utils/emergencyLogic';
import { triggerHaptic } from '../utils/haptics';
import { TactileButton } from './TactileButton';
import { ThemeToggle } from './ThemeToggle';

interface SosSubmittedScreenProps {
  sosCase: SosCase;
  resolvedDark: boolean;
  onToggleTheme: () => void;
  onTrackCase: () => void;
  onReturnHome: () => void;
}

export const SosSubmittedScreen: React.FC<SosSubmittedScreenProps> = ({
  sosCase,
  resolvedDark,
  onToggleTheme,
  onTrackCase,
  onReturnHome,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    triggerHaptic('success');
    navigator.clipboard?.writeText(sosCase.caseCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-dvh w-full bg-[#F6F8FC] dark:bg-[#0B0E14] text-[#141923] dark:text-[#F1F5F9] flex flex-col pt-safe pb-safe transition-colors duration-200">
      <header className="w-full max-w-3xl mx-auto px-5 pt-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            onReturnHome();
          }}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#4A5264] dark:text-[#94A3B8] hover:text-[#0047A9] dark:hover:text-[#60A5FA] cursor-pointer"
        >
          <img
            src={OFFICIAL_LOGO_PATH}
            alt="RAKSHAK Logo"
            className="w-7 h-7 rounded-lg object-contain bg-white p-0.5"
          />
          <span>RAKSHAK Hub</span>
        </button>
        <ThemeToggle resolvedDark={resolvedDark} onToggle={onToggleTheme} />
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-5 py-6 flex flex-col items-center justify-center">
        <motion.div
          initial={{ scale: 0.82, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center text-center"
        >
          <div className="relative flex items-center justify-center w-28 h-28 my-3">
            <div className="absolute inset-0 rounded-full bg-[#93F7BA]/60 dark:bg-[#059669]/35 scale-110 animate-pulse" />
            <div className="relative flex items-center justify-center w-24 h-24 rounded-full bg-[#007445] dark:bg-[#10B981] shadow-lg">
              <Check className="w-12 h-12 text-white stroke-[3]" />
            </div>
          </div>

          <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#141923] dark:text-white mt-2">
            Report Submitted
          </h1>
          <p className="text-base text-[#4A5264] dark:text-[#94A3B8] max-w-sm mt-1.5 leading-relaxed">
            Nearest responders and emergency dispatch have been notified.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08 }}
          className="w-full mt-7 bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_12px_32px_-10px_rgba(15,23,42,0.09)] p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between bg-[#F1F4FA] dark:bg-[#1A2230] px-4 py-3.5 rounded-2xl gap-3">
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#555E70] dark:text-[#94A3B8]">
                Reference
              </span>
              <span
                id="case-id"
                className="text-xl font-extrabold font-mono text-[#0047A9] dark:text-[#60A5FA] tracking-tight tabular-nums"
              >
                Case ID: {sosCase.caseCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy Case ID"
              className="w-11 h-11 rounded-xl bg-[#E1E5F0] dark:bg-[#242F42] text-[#141923] dark:text-white flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              {copied ? (
                <Check className="w-5 h-5 text-[#007445] dark:text-[#34D399]" />
              ) : (
                <Copy className="w-5 h-5" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-3.5 bg-[#F1F4FA] dark:bg-[#1A2230] p-4 rounded-2xl">
            <div className="w-11 h-11 rounded-full bg-[#D9E2FF] dark:bg-[#1E3A8A]/55 text-[#0047A9] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[24px]">local_police</span>
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-sm font-bold text-[#141923] dark:text-white truncate">
                {sosCase.dispatchCenter}
              </span>
              <span className="text-xs text-[#4A5264] dark:text-[#94A3B8]">
                {sosCase.responderUnit} · ETA {sosCase.etaMinutes} min
              </span>
            </div>
            <span className="text-xs font-bold text-[#005934] dark:text-[#34D399] shrink-0">
              Active
            </span>
          </div>

          {sosCase.media.length > 0 && (
            <p className="text-xs text-[#4A5264] dark:text-[#94A3B8] text-center tabular-nums">
              {sosCase.media.length} evidence {sosCase.media.length === 1 ? 'file' : 'files'} securely uploaded for dispatch triage
            </p>
          )}
        </motion.div>

        <div className="w-full mt-6 flex items-center justify-center gap-2.5 text-center px-3">
          <span className="relative flex h-3 w-3 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#007445] dark:bg-[#34D399] opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-[#005934] dark:bg-[#10B981]" />
          </span>
          <p className="text-sm font-semibold text-[#4A5264] dark:text-[#94A3B8]">
            Live GPS broadcast active · Keep your phone awake
          </p>
        </div>

        <div className="w-full mt-7">
          <TactileButton
            onClick={onTrackCase}
            haptic="selection"
            className="w-full h-14 bg-[#0B5ED7] hover:bg-[#0047A9] dark:bg-[#2563EB] text-white rounded-2xl text-base font-bold shadow-[0_10px_24px_-6px_rgba(11,94,215,0.45)]"
          >
            <span>Track Case</span>
            <ArrowRight className="w-5 h-5" />
          </TactileButton>
        </div>
      </main>
    </div>
  );
};
