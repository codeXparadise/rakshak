import React from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { EmergencyCategory, EmergencyMode } from '../types/rakshak';
import { CATEGORY_META, OFFICIAL_LOGO_PATH } from '../utils/emergencyLogic';
import type { LiveGeoFix } from '../utils/androidBridge';
import { triggerHaptic } from '../utils/haptics';
import { ThemeToggle } from './ThemeToggle';

interface CategorySelectionScreenProps {
  sosMode: EmergencyMode;
  liveGeo: LiveGeoFix | null;
  resolvedDark: boolean;
  onToggleTheme: () => void;
  onBack: () => void;
  onSelectCategory: (category: EmergencyCategory) => void;
}

const CATEGORIES: Array<{
  id: EmergencyCategory;
  iconBg: string;
  iconText: string;
}> = [
  {
    id: 'human',
    iconBg: 'bg-[#FFDAD6] dark:bg-[#7F1D1D]/50',
    iconText: 'text-[#93000A] dark:text-[#FCA5A5]',
  },
  {
    id: 'animal',
    iconBg: 'bg-[#93F7BA]/60 dark:bg-[#064E3B]/55',
    iconText: 'text-[#002110] dark:text-[#6EE7B7]',
  },
  {
    id: 'fire',
    iconBg: 'bg-[#FFDAD9] dark:bg-[#881337]/50',
    iconText: 'text-[#410008] dark:text-[#FDA4AF]',
  },
];

export const CategorySelectionScreen: React.FC<CategorySelectionScreenProps> = ({
  sosMode,
  liveGeo,
  resolvedDark,
  onToggleTheme,
  onBack,
  onSelectCategory,
}) => {
  return (
    <div className="min-h-dvh w-full bg-[#F6F8FC] dark:bg-[#0B0E14] text-[#141923] dark:text-[#F1F5F9] flex flex-col transition-colors duration-200">
      <header className="fixed top-0 inset-x-0 z-40 pt-safe bg-[#F6F8FC]/85 dark:bg-[#0B0E14]/85 backdrop-blur-xl border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="max-w-4xl mx-auto h-16 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onBack();
              }}
              aria-label="Go back to Home Hub"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#141923] dark:text-white hover:bg-[#E7EAF2] dark:hover:bg-[#1B2230] active:scale-95 transition-all shrink-0 cursor-pointer"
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

      <main className="flex-1 w-full max-w-4xl mx-auto pt-20 pb-10 px-4 sm:px-6 flex flex-col">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="pt-2 pb-6"
        >
          <p className="text-xs font-bold tracking-wider uppercase text-[#0047A9] dark:text-[#60A5FA]">
            Priority Triage · {sosMode === 'self' ? 'Self SOS' : 'Third-Person Witness'}
          </p>
          <h2 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#141923] dark:text-white mt-1 leading-tight">
            Select Emergency Type
          </h2>
          <p className="text-base text-[#4A5264] dark:text-[#94A3B8] mt-1">
            Tap to initiate rapid response
          </p>
        </motion.div>

        <div className="flex flex-col gap-4 sm:gap-5 w-full">
          {CATEGORIES.map((cat, idx) => {
            const meta = CATEGORY_META[cat.id];
            return (
              <motion.button
                key={cat.id}
                type="button"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => {
                  triggerHaptic('selection');
                  onSelectCategory(cat.id);
                }}
                className="w-full text-left bg-white dark:bg-[#131924] rounded-[24px] p-5 sm:p-6 border border-black/[0.06] dark:border-white/[0.08] shadow-[0_8px_24px_-6px_rgba(15,23,42,0.08)] hover:shadow-[0_14px_32px_-8px_rgba(0,71,169,0.16)] active:scale-[0.98] transition-all flex items-center gap-4 sm:gap-5 min-h-[108px] group cursor-pointer"
              >
                <div
                  className={`w-16 h-16 shrink-0 rounded-2xl ${cat.iconBg} ${cat.iconText} flex items-center justify-center transition-transform duration-150 group-hover:scale-105`}
                >
                  <span
                    className="material-symbols-outlined text-[36px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    {meta.icon}
                  </span>
                </div>

                <div className="flex flex-col flex-1 min-w-0 pr-1">
                  <span className="text-xl sm:text-[22px] font-bold text-[#141923] dark:text-white leading-tight">
                    {meta.title}
                  </span>
                  <span className="text-sm sm:text-base text-[#4A5264] dark:text-[#94A3B8] mt-1 line-clamp-1">
                    {meta.subtitle}
                  </span>
                </div>

                <div className="w-11 h-11 shrink-0 rounded-full bg-[#F1F3F9] dark:bg-[#1C2434] flex items-center justify-center text-[#4A5264] dark:text-[#94A3B8] group-hover:bg-[#0B5ED7] group-hover:text-white transition-colors">
                  <ChevronRight className="w-5 h-5" />
                </div>
              </motion.button>
            );
          })}
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.18 }}
          className="mt-8 p-4 rounded-2xl bg-[#EEF1F7] dark:bg-[#151C28] border border-black/[0.05] dark:border-white/[0.07] flex items-center gap-3.5"
        >
          <span className="w-3 h-3 rounded-full bg-[#007445] dark:bg-[#34D399] animate-pulse shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-bold text-[#141923] dark:text-white">
              Immediate GPS Triangulation Active
            </span>
            <span className="text-xs text-[#4A5264] dark:text-[#94A3B8] truncate tabular-nums">
              {liveGeo
                ? `Locked: ${liveGeo.addressLabel} (~${liveGeo.accuracyMeters}m accuracy)`
                : 'Your exact coordinates will transfer automatically on selection'}
            </span>
          </div>
        </motion.div>
      </main>
    </div>
  );
};
