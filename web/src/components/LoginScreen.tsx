import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { OFFICIAL_LOGO_PATH } from '../utils/emergencyLogic';
import { TactileButton } from './TactileButton';
import { RakshakSpinner } from './RakshakSpinner';
import { ThemeToggle } from './ThemeToggle';
import { triggerHaptic } from '../utils/haptics';

interface LoginScreenProps {
  resolvedDark: boolean;
  onToggleTheme: () => void;
  onLogin: (identifier: string, password: string) => Promise<void>;
  onGoToRegister: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  resolvedDark,
  onToggleTheme,
  onLogin,
  onGoToRegister,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      triggerHaptic('error');
      setError('Enter your registered phone or email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await onLogin(identifier.trim(), password);
      triggerHaptic('success');
    } catch (err) {
      triggerHaptic('error');
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#F6F8FC] dark:bg-[#0B0E14] text-[#141923] dark:text-[#F1F5F9] flex flex-col pt-safe pb-safe transition-colors duration-200">
      <header className="w-full max-w-6xl mx-auto px-5 pt-4 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src={OFFICIAL_LOGO_PATH}
            alt="RAKSHAK Logo"
            className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 shadow-xs"
          />
          <span className="font-extrabold tracking-tight text-sm text-[#0047A9] dark:text-[#60A5FA]">
            RAKSHAK
          </span>
        </div>
        <ThemeToggle resolvedDark={resolvedDark} onToggle={onToggleTheme} />
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 py-6 lg:py-10 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-left"
          >
            <div className="w-24 h-24 lg:w-28 lg:h-28 rounded-[28px] bg-white dark:bg-[#141A24] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_12px_32px_-8px_rgba(0,71,169,0.18)] flex items-center justify-center p-2.5 mb-5">
              <img
                src={OFFICIAL_LOGO_PATH}
                alt="RAKSHAK Official Shield Logo"
                className="w-full h-full object-contain"
              />
            </div>

            <h1 className="text-[28px] lg:text-[42px] font-extrabold tracking-tight text-[#141923] dark:text-white leading-tight">
              RAKSHAK
            </h1>
            <p className="text-base lg:text-lg text-[#4A5264] dark:text-[#94A3B8] mt-1.5 font-medium max-w-md">
              Smart Emergency Response
            </p>

            <div className="hidden lg:grid grid-cols-1 gap-3.5 mt-8 w-full max-w-md">
              <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-[#131924] border border-black/[0.05] dark:border-white/[0.07]">
                <div className="w-10 h-10 rounded-xl bg-[#D9E2FF] dark:bg-[#1E3A8A]/40 text-[#0047A9] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#141923] dark:text-white">
                    Instant Self &amp; Witness SOS
                  </p>
                  <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
                    Dispatches GPS coordinates, audio notes, and medical ID straight to local responders.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-[#131924] border border-black/[0.05] dark:border-white/[0.07]">
                <div className="w-10 h-10 rounded-xl bg-[#D1FAE5] dark:bg-[#064E3B]/40 text-[#005934] dark:text-[#34D399] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">satellite_alt</span>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#141923] dark:text-white">
                    Live Responder Telemetry
                  </p>
                  <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
                    Synced in real time with Supabase Realtime &amp; cloud evidence storage.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 w-full max-w-md mx-auto"
          >
            <div className="w-full bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_12px_36px_-10px_rgba(15,23,42,0.10)] dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.55)] p-6 sm:p-7">
              <div className="mb-5">
                <h2 className="text-xl font-bold text-[#141923] dark:text-white">
                  Sign in to your shield
                </h2>
                <p className="text-sm text-[#555E70] dark:text-[#94A3B8] mt-1">
                  Access your emergency hub, trusted circle, and medical ID.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 px-4 py-3 rounded-2xl bg-[#FFE4E6] dark:bg-[#4C0519]/60 border border-[#FDA4AF] dark:border-[#9F1239] text-[#9F1239] dark:text-[#FECDD3] text-sm font-medium"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="login-identifier"
                    className="text-sm font-semibold text-[#191C1F] dark:text-[#E2E8F0]"
                  >
                    Phone or Email
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-5 h-5 absolute left-4 text-[#6B7280] dark:text-[#94A3B8] pointer-events-none" />
                    <input
                      id="login-identifier"
                      name="identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter phone or email"
                      required
                      className="w-full h-14 pl-12 pr-4 bg-[#F1F3F9] dark:bg-[#1A2230] rounded-2xl text-[15px] text-[#141923] dark:text-white placeholder:text-[#737785] dark:placeholder:text-[#64748B] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] focus:bg-white dark:focus:bg-[#111722] outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="login-password"
                    className="text-sm font-semibold text-[#191C1F] dark:text-[#E2E8F0]"
                  >
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-5 h-5 absolute left-4 text-[#6B7280] dark:text-[#94A3B8] pointer-events-none" />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      required
                      className="w-full h-14 pl-12 pr-12 bg-[#F1F3F9] dark:bg-[#1A2230] rounded-2xl text-[15px] text-[#141923] dark:text-white placeholder:text-[#737785] dark:placeholder:text-[#64748B] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] focus:bg-white dark:focus:bg-[#111722] outline-none transition-all"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => {
                        triggerHaptic('tap');
                        setShowPassword((prev) => !prev);
                      }}
                      className="absolute right-2 w-11 h-11 rounded-xl flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8] hover:text-[#141923] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <TactileButton
                  type="submit"
                  haptic="selection"
                  disabled={submitting}
                  className="w-full h-14 mt-1 bg-[#0B5ED7] hover:bg-[#0047A9] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white font-bold text-base rounded-2xl shadow-[0_10px_24px_-6px_rgba(11,94,215,0.45)]"
                >
                  {submitting ? (
                    <>
                      <RakshakSpinner size="sm" tone="primary" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <span>Login</span>
                  )}
                </TactileButton>
              </form>
            </div>

            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onGoToRegister();
                }}
                className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-2xl text-sm font-semibold text-[#4A5264] dark:text-[#94A3B8] hover:text-[#0047A9] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
              >
                <span>New user?</span>
                <span className="text-[#0047A9] dark:text-[#60A5FA] font-bold ml-1.5">
                  Register
                </span>
              </button>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
};
