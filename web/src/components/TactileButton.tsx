import React, { useState } from 'react';
import { triggerHaptic, type HapticPattern } from '../utils/haptics';

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface TactileButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  haptic?: HapticPattern;
  rippleClassName?: string;
}

export const TactileButton: React.FC<TactileButtonProps> = ({
  children,
  className = '',
  haptic = 'tap',
  rippleClassName = 'bg-white/30 dark:bg-white/20',
  onPointerDown,
  onClick,
  disabled,
  type = 'button',
  ...rest
}) => {
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!disabled) {
      triggerHaptic(haptic);
      const rect = e.currentTarget.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 0.65;
      const x = e.clientX - rect.left - size / 2;
      const y = e.clientY - rect.top - size / 2;
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
      setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 500);
    }
    onPointerDown?.(e);
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onClick={onClick}
      className={`relative overflow-hidden select-none transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.975] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] dark:focus-visible:ring-[#60A5FA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6F8FC] dark:focus-visible:ring-offset-[#0B0E14] disabled:opacity-55 disabled:pointer-events-none cursor-pointer ${className}`}
      {...rest}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className={`pointer-events-none absolute rounded-full animate-astryx-ripple ${rippleClassName}`}
          style={{
            left: `${r.x}px`,
            top: `${r.y}px`,
            width: `${r.size}px`,
            height: `${r.size}px`,
          }}
        />
      ))}
      <span className="relative z-10 inline-flex items-center justify-center gap-2 w-full whitespace-nowrap">
        {children}
      </span>
    </button>
  );
};
