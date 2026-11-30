export type HapticPattern = 'tap' | 'selection' | 'success' | 'warning' | 'sos' | 'error';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 14,
  selection: 22,
  success: [20, 45, 35],
  warning: [35, 45, 35],
  sos: [60, 45, 60, 45, 110],
  error: [50, 35, 80],
};

let hapticsActive = true;

export function setGlobalHapticsEnabled(enabled: boolean): void {
  hapticsActive = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsActive;
}

declare global {
  interface Window {
    AndroidBridge?: {
      vibrate?: (patternJson: string) => void;
      requestPermission?: (manifestPermission: string) => boolean;
      callEmergency?: (phoneNumber: string) => void;
    };
  }
}

export function triggerHaptic(pattern: HapticPattern = 'tap'): void {
  if (!hapticsActive) return;

  try {
    const seq = PATTERNS[pattern];
    // Native Android WebView bridge hook when packaged via Capacitor/Android
    if (typeof window !== 'undefined' && window.AndroidBridge?.vibrate) {
      window.AndroidBridge.vibrate(JSON.stringify(seq));
      return;
    }

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(seq);
    }
  } catch {
    // Gracefully ignore in environments where Vibration API is restricted
  }
}
