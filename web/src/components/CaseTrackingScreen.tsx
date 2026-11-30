import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Navigation,
  Phone,
  Upload,
} from 'lucide-react';
import type { SosCase, SupabaseSyncStatus } from '../types/rakshak';
import { CATEGORY_META, OFFICIAL_LOGO_PATH, formatShortTime } from '../utils/emergencyLogic';
import { triggerHaptic } from '../utils/haptics';
import { TactileButton } from './TactileButton';
import { RakshakSpinner } from './RakshakSpinner';
import { ThemeToggle } from './ThemeToggle';

interface CaseTrackingScreenProps {
  sosCase: SosCase;
  resolvedDark: boolean;
  syncStatus: SupabaseSyncStatus | null;
  onToggleTheme: () => void;
  onBackHome: () => void;
  onAdvanceStage: () => Promise<void>;
  onUploadAdditionalMedia: (file: File) => Promise<void>;
}

export const CaseTrackingScreen: React.FC<CaseTrackingScreenProps> = ({
  sosCase,
  resolvedDark,
  syncStatus,
  onToggleTheme,
  onBackHome,
  onAdvanceStage,
  onUploadAdditionalMedia,
}) => {
  const [advancing, setAdvancing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const meta = CATEGORY_META[sosCase.category];
  const isResolved = sosCase.status === 'resolved';
  const isOnScene = sosCase.status === 'on_scene';

  const heroTitle = isResolved
    ? 'Case Resolved'
    : isOnScene
      ? 'Responders On Scene'
      : meta.responderTitle;

  const progressFraction =
    sosCase.status === 'resolved'
      ? 1
      : sosCase.status === 'on_scene'
        ? 0.96
        : sosCase.status === 'dispatched'
          ? 0.64
          : 0.3;

  const handleAdvance = async () => {
    setAdvancing(true);
    triggerHaptic('selection');
    try {
      await onAdvanceStage();
      triggerHaptic('success');
    } finally {
      setAdvancing(false);
    }
  };

  const handleFileChange = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploading(true);
    triggerHaptic('selection');
    try {
      await onUploadAdditionalMedia(file);
      triggerHaptic('success');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#F6F8FC] dark:bg-[#0B0E14] text-[#141923] dark:text-[#F1F5F9] flex flex-col transition-colors duration-200">
      <header className="fixed top-0 inset-x-0 z-40 pt-safe bg-[#F6F8FC]/85 dark:bg-[#0B0E14]/85 backdrop-blur-xl border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="max-w-5xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onBackHome();
              }}
              aria-label="Back to Home Hub"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#141923] dark:text-white hover:bg-[#E7EAF2] dark:hover:bg-[#1B2230] shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <img
              src={OFFICIAL_LOGO_PATH}
              alt="RAKSHAK Logo"
              className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 shrink-0"
            />
            <h1 className="text-lg font-bold text-[#141923] dark:text-white truncate">
              Active SOS Incident
            </h1>
          </div>
          <ThemeToggle resolvedDark={resolvedDark} onToggle={onToggleTheme} />
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto pt-20 pb-10 px-4 sm:px-6 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
          <span className="text-xl sm:text-2xl font-extrabold font-mono tracking-tight text-[#141923] dark:text-white tabular-nums">
            Case ID: {sosCase.caseCode}
          </span>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#005934] dark:text-[#34D399]">
            <span className="relative flex h-2.5 w-2.5">
              {!isResolved && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#007445] dark:bg-[#34D399] opacity-75" />
              )}
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#005934] dark:bg-[#10B981]" />
            </span>
            <span>
              {isResolved
                ? 'Incident Closed'
                : syncStatus?.realtimeEnabled
                  ? 'Live Link · Supabase Realtime'
                  : 'Live Link Active'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 flex flex-col gap-5 order-1">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-5 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.08)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#555E70] dark:text-[#94A3B8]">
                    {isResolved ? 'Completed Dispatch' : 'Active Dispatch'}
                  </p>
                  <h2 className="text-[26px] font-extrabold text-[#0047A9] dark:text-[#60A5FA] mt-1 leading-tight">
                    {heroTitle}
                  </h2>
                </div>
                <div className="relative flex items-center justify-center w-13 h-13 rounded-2xl bg-[#D9E2FF] dark:bg-[#1E3A8A]/55 shrink-0">
                  {!isResolved && (
                    <span className="absolute inset-0 rounded-2xl bg-[#0B5ED7] opacity-20 animate-ping" />
                  )}
                  <span
                    className="material-symbols-outlined text-[#0047A9] dark:text-[#93C5FD] text-[28px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    {sosCase.category === 'fire'
                      ? 'local_fire_department'
                      : sosCase.category === 'animal'
                        ? 'cruelty_free'
                        : 'ambulance'}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between p-3.5 bg-[#F1F4FA] dark:bg-[#1A2230] rounded-2xl">
                <div className="flex items-center gap-2.5">
                  <Clock className="w-5 h-5 text-[#0047A9] dark:text-[#60A5FA]" />
                  <span className="text-sm sm:text-base font-semibold text-[#141923] dark:text-white">
                    Estimated Arrival
                  </span>
                </div>
                <div className="flex items-baseline gap-1 font-mono tabular-nums">
                  {isResolved ? (
                    <span className="text-base font-extrabold text-[#005934] dark:text-[#34D399]">
                      Resolved
                    </span>
                  ) : isOnScene ? (
                    <span className="text-base font-extrabold text-[#005934] dark:text-[#34D399]">
                      Arrived
                    </span>
                  ) : (
                    <>
                      <span className="text-2xl font-extrabold text-[#005934] dark:text-[#34D399]">
                        {sosCase.etaMinutes}
                      </span>
                      <span className="text-sm font-bold text-[#005934] dark:text-[#34D399]">
                        mins
                      </span>
                    </>
                  )}
                </div>
              </div>
            </motion.div>

            <div className="w-full rounded-[24px] overflow-hidden border border-black/[0.06] dark:border-white/[0.08] shadow-sm relative h-44 bg-[#E6ECF7] dark:bg-[#0F172A]">
              <svg
                viewBox="0 0 600 220"
                className="w-full h-full object-cover"
                aria-label="Live responder route map"
              >
                <defs>
                  <pattern id="mapGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path
                      d="M 40 0 L 0 0 0 40"
                      fill="none"
                      className="stroke-slate-300/65 dark:stroke-slate-700/45"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <rect width="600" height="220" fill="url(#mapGrid)" />
                <path
                  d="M -10 155 Q 160 140 290 105 T 610 65"
                  fill="none"
                  className="stroke-white dark:stroke-slate-700"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                <path
                  d="M 185 -10 L 210 230"
                  fill="none"
                  className="stroke-white/80 dark:stroke-slate-800"
                  strokeWidth="9"
                />
                <path
                  d="M 435 -10 L 405 230"
                  fill="none"
                  className="stroke-white/80 dark:stroke-slate-800"
                  strokeWidth="9"
                />
                <path
                  d="M 90 148 Q 220 128 310 98 T 495 76"
                  fill="none"
                  className="stroke-[#0B5ED7] dark:stroke-[#60A5FA]"
                  strokeWidth="5"
                  strokeDasharray="10 8"
                  strokeLinecap="round"
                />
                <g
                  transform={`translate(${90 + Math.round(progressFraction * 370)}, ${148 - Math.round(progressFraction * 68)})`}
                >
                  <circle r="18" className="fill-[#0B5ED7]/20 dark:fill-[#60A5FA]/25" />
                  <circle r="9" className="fill-[#0B5ED7] dark:fill-[#3B82F6] stroke-white" strokeWidth="3" />
                </g>
                <g transform="translate(495, 76)">
                  <circle r="22" className="fill-[#D93343]/20" />
                  <circle r="10" className="fill-[#D93343] stroke-white" strokeWidth="3" />
                </g>
              </svg>

              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B0E14]/90 via-[#0B0E14]/55 to-transparent p-3.5 flex items-end justify-between gap-3">
                <div className="flex items-center gap-2 text-white min-w-0">
                  <Navigation className="w-4 h-4 text-[#93C5FD] shrink-0" />
                  <p className="text-xs font-semibold truncate tabular-nums">
                    {sosCase.responderUnit} ·{' '}
                    {isResolved
                      ? 'Completed'
                      : isOnScene
                        ? 'Arrived at incident location'
                        : `${sosCase.distanceKm.toFixed(1)} km away · ${sosCase.locationAddress}`}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 lg:row-span-2 flex flex-col gap-5 order-2">
            <div className="w-full bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-5 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.08)]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-[#141923] dark:text-white">
                  Response Timeline
                </h3>
                {!isResolved && (
                  <button
                    type="button"
                    disabled={advancing}
                    onClick={handleAdvance}
                    className="text-xs font-bold text-[#0047A9] dark:text-[#60A5FA] hover:underline cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {advancing
                      ? 'Updating...'
                      : isOnScene
                        ? 'Mark Resolved'
                        : 'Update Stage'}
                  </button>
                )}
              </div>

              <div className="flex flex-col">
                {sosCase.timeline.map((step, index) => {
                  const isLast = index === sosCase.timeline.length - 1;
                  const completed = step.status === 'completed';
                  const active = step.status === 'active';

                  return (
                    <div key={step.id} className="flex items-start gap-3.5">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center relative shrink-0 ${
                            completed
                              ? 'bg-[#005934] dark:bg-[#10B981] text-white'
                              : active
                                ? 'bg-[#0047A9] dark:bg-[#3B82F6] text-white shadow-md'
                                : 'bg-[#E7E9F0] dark:bg-[#1F2937] text-[#737785]'
                          }`}
                        >
                          {active && (
                            <span className="absolute -inset-1 rounded-full bg-[#0B5ED7] opacity-25 animate-ping" />
                          )}
                          {completed ? (
                            <Check className="w-4 h-4 stroke-[3]" />
                          ) : active ? (
                            <span className="material-symbols-outlined text-[17px]">
                              directions_run
                            </span>
                          ) : (
                            <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8] dark:bg-[#475569]" />
                          )}
                        </div>
                        {!isLast && (
                          <div
                            className={`w-0.5 h-8 ${
                              completed
                                ? 'bg-[#005934] dark:bg-[#10B981]'
                                : 'bg-[#E2E5EE] dark:bg-[#232D3F]'
                            }`}
                          />
                        )}
                      </div>

                      <div className="flex-1 pt-0.5 pb-3 flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-bold leading-snug ${
                              active
                                ? 'text-[#0047A9] dark:text-[#60A5FA]'
                                : completed
                                  ? 'text-[#141923] dark:text-white'
                                  : 'text-[#555E70] dark:text-[#94A3B8]'
                            }`}
                          >
                            {step.title}
                          </p>
                          <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5">
                            {step.subtitle}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 tabular-nums ${
                            active
                              ? 'text-[#0047A9] dark:text-[#93C5FD] font-bold'
                              : 'text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        >
                          {active ? 'Active' : formatShortTime(step.occurredAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="hidden lg:flex flex-col gap-2.5">
              <a
                href="tel:112"
                onClick={() => triggerHaptic('sos')}
                className="w-full h-14 bg-[#B6152E] hover:bg-[#991126] dark:bg-[#E11D48] text-white rounded-2xl flex items-center justify-center gap-3 font-bold text-base shadow-[0_10px_24px_-6px_rgba(182,21,46,0.45)] active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Phone className="w-5 h-5 shrink-0" />
                <span>Call Dispatcher (112)</span>
              </a>
              <p className="text-center text-xs text-[#555E70] dark:text-[#94A3B8]">
                Encrypted direct priority line · Audio recorded for medical assistance
              </p>

              {isResolved && (
                <TactileButton
                  onClick={onBackHome}
                  className="w-full h-12 mt-2 rounded-2xl bg-[#005934] dark:bg-[#059669] text-white font-bold text-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Return to Emergency Hub</span>
                </TactileButton>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-5 order-3">
            <div className="w-full bg-[#EEF2FF] dark:bg-[#172033] rounded-[22px] border border-[#0B5ED7]/15 dark:border-[#60A5FA]/20 p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#0F172A] flex items-center justify-center text-[#0047A9] dark:text-[#60A5FA] shadow-xs shrink-0">
                  <span className="material-symbols-outlined text-[20px]">smart_toy</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0047A9] dark:text-[#93C5FD]">
                    Dispatch Triage Summary
                  </p>
                  <p className="text-sm text-[#334155] dark:text-[#CBD5E1] mt-1 leading-relaxed">
                    {sosCase.triageSummary}
                  </p>
                </div>
              </div>
            </div>

            <div className="w-full bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-5">
              <div className="flex items-center justify-between gap-3 mb-3.5">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#141923] dark:text-white">
                    Uploaded Evidence
                  </h3>
                  <p className="text-xs text-[#555E70] dark:text-[#94A3B8]">
                    Synced with cloud evidence storage
                  </p>
                </div>
                <div className="shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*,audio/*"
                    className="hidden"
                    onChange={(e) => handleFileChange(e.target.files)}
                  />
                  <TactileButton
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="h-10 px-4 rounded-xl bg-[#ECEEF4] dark:bg-[#1B2230] text-[#141923] dark:text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {uploading ? (
                      <RakshakSpinner size="sm" />
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Add Media</span>
                      </>
                    )}
                  </TactileButton>
                </div>
              </div>

              {sosCase.media.length === 0 ? (
                <div className="py-5 px-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#1A2230]/60 text-center">
                  <p className="text-xs text-[#555E70] dark:text-[#94A3B8] inline-flex items-center gap-1.5">
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>No audio or photo evidence attached yet.</span>
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sosCase.media.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-2xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.05] dark:border-white/[0.06] flex flex-col gap-2"
                    >
                      {item.mediaType === 'image' && (
                        <img
                          src={item.publicUrl}
                          alt={item.fileName}
                          className="w-full h-32 rounded-xl object-cover"
                        />
                      )}
                      {item.mediaType === 'audio' && (
                        <audio src={item.publicUrl} controls className="w-full h-9" />
                      )}
                      {item.mediaType === 'video' && (
                        <video src={item.publicUrl} controls className="w-full h-32 rounded-xl" />
                      )}
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold truncate">{item.fileName}</span>
                        <span className="text-[#555E70] dark:text-[#94A3B8] shrink-0 tabular-nums">
                          {formatShortTime(item.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex lg:hidden flex-col gap-2.5 pt-1">
              <a
                href="tel:112"
                onClick={() => triggerHaptic('sos')}
                className="w-full h-14 bg-[#B6152E] hover:bg-[#991126] dark:bg-[#E11D48] text-white rounded-2xl flex items-center justify-center gap-3 font-bold text-base shadow-[0_10px_24px_-6px_rgba(182,21,46,0.45)] active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Phone className="w-5 h-5 shrink-0" />
                <span>Call Dispatcher (112)</span>
              </a>
              <p className="text-center text-xs text-[#555E70] dark:text-[#94A3B8]">
                Encrypted direct priority line · Audio recorded for medical assistance
              </p>

              {isResolved && (
                <TactileButton
                  onClick={onBackHome}
                  className="w-full h-12 mt-2 rounded-2xl bg-[#005934] dark:bg-[#059669] text-white font-bold text-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Return to Emergency Hub</span>
                </TactileButton>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
