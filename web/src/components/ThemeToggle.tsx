import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { triggerHaptic } from '../utils/haptics';

interface ThemeToggleProps {
  resolvedDark: boolean;
  onToggle: () => void;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ resolvedDark, onToggle }) => {
  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic('selection');
        onToggle();
      }}
      aria-label={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#ECEEF4] dark:bg-[#1B2230] text-[#191C1F] dark:text-[#F1F5F9] border border-black/[0.06] dark:border-white/[0.08] hover:bg-[#E1E4EE] dark:hover:bg-[#242D3E] active:scale-95 transition-all duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7]"
    >
      {resolvedDark ? (
        <Sun className="w-[19px] h-[19px] text-amber-400" />
      ) : (
        <Moon className="w-[19px] h-[19px] text-[#0047A9]" />
      )}
    </button>
  );
};
