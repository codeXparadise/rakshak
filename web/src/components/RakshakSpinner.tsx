import React from 'react';

interface RakshakSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  tone?: 'primary' | 'urgent' | 'emerald';
}

export const RakshakSpinner: React.FC<RakshakSpinnerProps> = ({
  size = 'md',
  label,
  tone = 'primary',
}) => {
  const dims =
    size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-20 h-20' : 'w-11 h-11';

  const outerStroke =
    tone === 'urgent'
      ? 'stroke-[#D93343] dark:stroke-[#FB7185]'
      : tone === 'emerald'
        ? 'stroke-[#007445] dark:stroke-[#34D399]'
        : 'stroke-[#0B5ED7] dark:stroke-[#60A5FA]';

  const innerStroke =
    tone === 'urgent'
      ? 'stroke-[#FDA4AF] dark:stroke-[#FFE4E6]'
      : tone === 'emerald'
        ? 'stroke-[#6EE7B7] dark:stroke-[#A7F3D0]'
        : 'stroke-[#D93343] dark:stroke-[#F43F5E]';

  const waveBg =
    tone === 'urgent'
      ? 'bg-[#D93343]/20'
      : tone === 'emerald'
        ? 'bg-[#007445]/20'
        : 'bg-[#0B5ED7]/18';

  return (
    <div
      className="inline-flex flex-col items-center justify-center gap-3"
      role="status"
      aria-live="polite"
    >
      <div className={`relative flex items-center justify-center ${dims}`}>
        {size !== 'sm' && (
          <span
            className={`absolute inset-1 rounded-full ${waveBg} animate-rakshak-radar pointer-events-none`}
          />
        )}
        {/* Outer Counter-Rotating Orbital Arc */}
        <svg
          viewBox="0 0 64 64"
          className="absolute inset-0 w-full h-full animate-rakshak-orbit"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="32"
            cy="32"
            r="27"
            className="stroke-slate-300/40 dark:stroke-slate-700/50"
            strokeWidth="3.5"
          />
          <path
            d="M32 5 A27 27 0 0 1 59 32"
            className={outerStroke}
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>

        {/* Inner Reverse-Rotating Precision Ring */}
        <svg
          viewBox="0 0 64 64"
          className="absolute inset-0 w-full h-full animate-rakshak-orbit-reverse"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M32 52 A20 20 0 0 1 12 32"
            className={innerStroke}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>

        {/* Center Live ECG Shield Pulse */}
        <svg
          viewBox="0 0 48 48"
          className="relative w-1/2 h-1/2"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6 25 H15 L19 15 L24 35 L29 19 L33 25 H42"
            className={`${innerStroke} animate-rakshak-ecg`}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {label && (
        <span className="text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-300">
          {label}
        </span>
      )}
    </div>
  );
};
