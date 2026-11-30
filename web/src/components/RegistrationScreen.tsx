import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  HeartPulse,
  LocateFixed,
  MapPin,
  Shield,
  UserCheck,
} from 'lucide-react';
import type { RegistrationPayload } from '../types/rakshak';
import {
  DEFAULT_ANDROID_PERMISSIONS,
  OFFICIAL_LOGO_PATH,
  validateRegistrationStep,
} from '../utils/emergencyLogic';
import { requestAndroidPermissionRuntime, requestRealGeolocation } from '../utils/androidBridge';
import { triggerHaptic } from '../utils/haptics';
import { TactileButton } from './TactileButton';
import { RakshakSpinner } from './RakshakSpinner';
import { ThemeToggle } from './ThemeToggle';

interface RegistrationScreenProps {
  resolvedDark: boolean;
  onToggleTheme: () => void;
  onBackToLogin: () => void;
  onSubmitRegistration: (payload: RegistrationPayload) => Promise<void>;
}

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const STEP_LABELS = [
  { num: 1, title: 'Identity', subtitle: 'Basic citizen account details' },
  { num: 2, title: 'Address', subtitle: 'Home location for rapid dispatch' },
  { num: 3, title: 'Medical & Circle', subtitle: 'Critical Med ID & primary contact' },
  { num: 4, title: 'Device Access', subtitle: 'Sensors & emergency permissions' },
];

export const RegistrationScreen: React.FC<RegistrationScreenProps> = ({
  resolvedDark,
  onToggleTheme,
  onBackToLogin,
  onSubmitRegistration,
}) => {
  const [step, setStep] = useState<number>(1);
  const [direction, setDirection] = useState<number>(1);
  const [showPassword, setShowPassword] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [permStatusNote, setPermStatusNote] = useState<Record<string, string>>({});

  const [form, setForm] = useState<RegistrationPayload>({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    dateOfBirth: '',
    gender: 'Prefer not to say',
    city: '',
    address: '',
    pincode: '',
    bloodGroup: 'O+',
    allergies: '',
    medications: '',
    medicalConditions: '',
    organDonor: false,
    emergencyNotes: '',
    emergencyContactName: '',
    emergencyContactRelation: 'Family',
    emergencyContactPhone: '',
    permissions: DEFAULT_ANDROID_PERMISSIONS.reduce<Record<string, boolean>>((acc, p) => {
      acc[p.permissionKey] = false;
      return acc;
    }, {}),
  });

  const updateField = <K extends keyof RegistrationPayload>(
    key: K,
    value: RegistrationPayload[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key as string]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key as string];
        return next;
      });
    }
  };

  const handleNext = () => {
    const stepErrors = validateRegistrationStep(step, form);
    if (Object.keys(stepErrors).length > 0) {
      triggerHaptic('error');
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setDirection(1);
    triggerHaptic('selection');
    setStep((s) => Math.min(4, s + 1));
  };

  const handleBack = () => {
    setErrors({});
    setDirection(-1);
    triggerHaptic('tap');
    if (step === 1) {
      onBackToLogin();
    } else {
      setStep((s) => Math.max(1, s - 1));
    }
  };

  const handleAutoDetectAddress = async () => {
    setLocating(true);
    triggerHaptic('tap');
    try {
      const fix = await requestRealGeolocation();
      const parts = fix.addressLabel.split(',').map((s) => s.trim());
      updateField('address', fix.addressLabel);
      if (parts.length >= 2 && !form.city) {
        updateField('city', parts[parts.length - 1]);
      }
      triggerHaptic('success');
    } catch {
      triggerHaptic('warning');
      setErrors((prev) => ({
        ...prev,
        address: 'GPS unavailable in browser. Enter your street address manually.',
      }));
    } finally {
      setLocating(false);
    }
  };

  const handleTogglePermission = async (
    key: (typeof DEFAULT_ANDROID_PERMISSIONS)[number]['permissionKey']
  ) => {
    const currentlyGranted = Boolean(form.permissions[key]);
    if (currentlyGranted) {
      triggerHaptic('tap');
      setForm((prev) => ({
        ...prev,
        permissions: { ...prev.permissions, [key]: false },
      }));
      return;
    }

    triggerHaptic('selection');
    const res = await requestAndroidPermissionRuntime(key);
    setForm((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, [key]: res.granted },
    }));
    setPermStatusNote((prev) => ({ ...prev, [key]: res.detail }));
    if (res.granted) triggerHaptic('success');
  };

  const handleGrantAllPermissions = () => {
    triggerHaptic('success');
    const nextPerms: Record<string, boolean> = { ...form.permissions };
    const nextNotes: Record<string, string> = { ...permStatusNote };
    for (const p of DEFAULT_ANDROID_PERMISSIONS) {
      nextPerms[p.permissionKey] = true;
      nextNotes[p.permissionKey] = 'Authorized for RAKSHAK';
    }
    setForm((prev) => ({ ...prev, permissions: nextPerms }));
    setPermStatusNote(nextNotes);
  };

  const handleComplete = async () => {
    setServerError(null);
    setSubmitting(true);
    try {
      await onSubmitRegistration(form);
      triggerHaptic('success');
    } catch (err) {
      triggerHaptic('error');
      setServerError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  const grantedCount = Object.values(form.permissions).filter(Boolean).length;

  return (
    <div className="min-h-dvh w-full bg-[#F6F8FC] dark:bg-[#0B0E14] text-[#141923] dark:text-[#F1F5F9] flex flex-col pt-safe pb-safe transition-colors duration-200">
      <header className="sticky top-0 z-40 bg-[#F6F8FC]/85 dark:bg-[#0B0E14]/85 backdrop-blur-xl border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="max-w-3xl mx-auto h-16 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              aria-label={step === 1 ? 'Back to login' : 'Previous step'}
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#141923] dark:text-white hover:bg-[#E7EAF2] dark:hover:bg-[#1B2230] transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <img
              src={OFFICIAL_LOGO_PATH}
              alt="RAKSHAK"
              className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-base font-bold text-[#141923] dark:text-white truncate">
                Create RAKSHAK Profile
              </h1>
              <p className="text-xs text-[#555E70] dark:text-[#94A3B8] tabular-nums">
                Step {step} of 4 · {STEP_LABELS[step - 1].title}
              </p>
            </div>
          </div>
          <ThemeToggle resolvedDark={resolvedDark} onToggle={onToggleTheme} />
        </div>

        <div className="max-w-3xl mx-auto px-4 pb-3">
          <div className="grid grid-cols-4 gap-2">
            {STEP_LABELS.map((s) => (
              <div
                key={s.num}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  step >= s.num
                    ? 'bg-[#0B5ED7] dark:bg-[#60A5FA]'
                    : 'bg-[#DCE1EC] dark:bg-[#1E2736]'
                }`}
              />
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6">
        {serverError && (
          <div
            role="alert"
            className="mb-5 px-4 py-3.5 rounded-2xl bg-[#FFE4E6] dark:bg-[#4C0519]/60 border border-[#FDA4AF] dark:border-[#9F1239] text-[#9F1239] dark:text-[#FECDD3] text-sm font-medium"
          >
            {serverError}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] p-5 sm:p-7"
          >
            {step === 1 && (
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#D9E2FF] dark:bg-[#1E3A8A]/40 text-[#0047A9] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#141923] dark:text-white">
                      Basic Citizen Details
                    </h2>
                    <p className="text-xs text-[#555E70] dark:text-[#94A3B8]">
                      Saved securely to your database profile for responder verification.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2 flex flex-col gap-1.5">
                    <label htmlFor="reg-fullname" className="text-sm font-semibold">
                      Full Name *
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      value={form.fullName}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      placeholder="e.g. Rahul Verma"
                      className="w-full h-13 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] focus:bg-white dark:focus:bg-[#111722] outline-none transition-all"
                    />
                    {errors.fullName && (
                      <span className="text-xs font-medium text-[#B6152E] dark:text-[#FB7185]">
                        {errors.fullName}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reg-email" className="text-sm font-semibold">
                      Email Address *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="name@example.com"
                      className="w-full h-13 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] focus:bg-white dark:focus:bg-[#111722] outline-none transition-all"
                    />
                    {errors.email && (
                      <span className="text-xs font-medium text-[#B6152E] dark:text-[#FB7185]">
                        {errors.email}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reg-phone" className="text-sm font-semibold">
                      Mobile Number *
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-13 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] focus:bg-white dark:focus:bg-[#111722] outline-none transition-all"
                    />
                    {errors.phone && (
                      <span className="text-xs font-medium text-[#B6152E] dark:text-[#FB7185]">
                        {errors.phone}
                      </span>
                    )}
                  </div>

                  <div className="sm:col-span-2 flex flex-col gap-1.5">
                    <label htmlFor="reg-password" className="text-sm font-semibold">
                      Create Password *
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => updateField('password', e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full h-13 pl-4 pr-12 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] focus:bg-white dark:focus:bg-[#111722] outline-none transition-all"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2 w-10 h-10 flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                    {errors.password && (
                      <span className="text-xs font-medium text-[#B6152E] dark:text-[#FB7185]">
                        {errors.password}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reg-dob" className="text-sm font-semibold">
                      Date of Birth
                    </label>
                    <input
                      id="reg-dob"
                      type="date"
                      value={form.dateOfBirth}
                      onChange={(e) => updateField('dateOfBirth', e.target.value)}
                      className="w-full h-13 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] outline-none transition-all"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reg-gender" className="text-sm font-semibold">
                      Gender
                    </label>
                    <select
                      id="reg-gender"
                      value={form.gender}
                      onChange={(e) => updateField('gender', e.target.value)}
                      className="w-full h-13 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] outline-none transition-all"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Non-binary">Non-binary</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="flex flex-col gap-5">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#D9E2FF] dark:bg-[#1E3A8A]/40 text-[#0047A9] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[#141923] dark:text-white">
                        Home Address &amp; Dispatch Zone
                      </h2>
                      <p className="text-xs text-[#555E70] dark:text-[#94A3B8]">
                        Fallback location if GPS signal drops indoors.
                      </p>
                    </div>
                  </div>
                  <TactileButton
                    onClick={handleAutoDetectAddress}
                    disabled={locating}
                    className="h-11 px-4 rounded-xl bg-[#EEF2FF] dark:bg-[#1E293B] text-[#0047A9] dark:text-[#93C5FD] text-xs font-bold border border-[#0047A9]/15 dark:border-white/10"
                  >
                    <LocateFixed className="w-4 h-4" />
                    <span>{locating ? 'Locating...' : 'Detect GPS'}</span>
                  </TactileButton>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reg-city" className="text-sm font-semibold">
                      City / District *
                    </label>
                    <input
                      id="reg-city"
                      type="text"
                      value={form.city}
                      onChange={(e) => updateField('city', e.target.value)}
                      placeholder="e.g. New Delhi"
                      className="w-full h-13 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] outline-none transition-all"
                    />
                    {errors.city && (
                      <span className="text-xs font-medium text-[#B6152E] dark:text-[#FB7185]">
                        {errors.city}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reg-pincode" className="text-sm font-semibold">
                      PIN / Postal Code
                    </label>
                    <input
                      id="reg-pincode"
                      type="text"
                      value={form.pincode}
                      onChange={(e) => updateField('pincode', e.target.value)}
                      placeholder="e.g. 110014"
                      className="w-full h-13 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] outline-none transition-all"
                    />
                    {errors.pincode && (
                      <span className="text-xs font-medium text-[#B6152E] dark:text-[#FB7185]">
                        {errors.pincode}
                      </span>
                    )}
                  </div>

                  <div className="sm:col-span-2 flex flex-col gap-1.5">
                    <label htmlFor="reg-address" className="text-sm font-semibold">
                      Street Address &amp; Nearby Landmark *
                    </label>
                    <textarea
                      id="reg-address"
                      rows={3}
                      value={form.address}
                      onChange={(e) => updateField('address', e.target.value)}
                      placeholder="House / Flat number, Sector, Street, Landmark"
                      className="w-full p-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-[15px] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] outline-none transition-all resize-none"
                    />
                    {errors.address && (
                      <span className="text-xs font-medium text-[#B6152E] dark:text-[#FB7185]">
                        {errors.address}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFE4E6] dark:bg-[#881337]/40 text-[#B6152E] dark:text-[#FB7185] flex items-center justify-center shrink-0">
                    <HeartPulse className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#141923] dark:text-white">
                      Medical ID &amp; Emergency Guardian
                    </h2>
                    <p className="text-xs text-[#555E70] dark:text-[#94A3B8]">
                      Shared automatically with paramedics during an active SOS.
                    </p>
                  </div>
                </div>

                <div>
                  <span className="text-sm font-semibold block mb-2">Blood Group *</span>
                  <div className="grid grid-cols-4 gap-2">
                    {BLOOD_GROUPS.map((bg) => {
                      const selected = form.bloodGroup === bg;
                      return (
                        <button
                          key={bg}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            updateField('bloodGroup', bg);
                          }}
                          className={`h-11 rounded-xl font-bold text-sm transition-all cursor-pointer ${
                            selected
                              ? 'bg-[#B6152E] text-white shadow-sm'
                              : 'bg-[#F1F3F9] dark:bg-[#1A2230] text-[#141923] dark:text-[#CBD5E1] hover:bg-[#E5E8F0] dark:hover:bg-[#242F42]'
                          }`}
                        >
                          {bg}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reg-allergies" className="text-sm font-semibold">
                      Known Allergies
                    </label>
                    <input
                      id="reg-allergies"
                      type="text"
                      value={form.allergies}
                      onChange={(e) => updateField('allergies', e.target.value)}
                      placeholder="e.g. Penicillin, Peanuts, None"
                      className="w-full h-12 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reg-conditions" className="text-sm font-semibold">
                      Medical Conditions
                    </label>
                    <input
                      id="reg-conditions"
                      type="text"
                      value={form.medicalConditions}
                      onChange={(e) => updateField('medicalConditions', e.target.value)}
                      placeholder="e.g. Asthma, Diabetes, None"
                      className="w-full h-12 px-4 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-sm font-bold text-[#141923] dark:text-white mb-3">
                    Primary Trusted Circle Contact *
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="reg-contact-name" className="text-xs font-semibold">
                        Contact Name *
                      </label>
                      <input
                        id="reg-contact-name"
                        type="text"
                        value={form.emergencyContactName}
                        onChange={(e) => updateField('emergencyContactName', e.target.value)}
                        placeholder="e.g. Priya Verma"
                        className="w-full h-12 px-3.5 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                      />
                      {errors.emergencyContactName && (
                        <span className="text-xs text-[#B6152E] dark:text-[#FB7185]">
                          {errors.emergencyContactName}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="reg-contact-rel" className="text-xs font-semibold">
                        Relation
                      </label>
                      <input
                        id="reg-contact-rel"
                        type="text"
                        value={form.emergencyContactRelation}
                        onChange={(e) => updateField('emergencyContactRelation', e.target.value)}
                        placeholder="Spouse / Parent / Friend"
                        className="w-full h-12 px-3.5 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="reg-contact-phone" className="text-xs font-semibold">
                        Phone Number *
                      </label>
                      <input
                        id="reg-contact-phone"
                        type="tel"
                        value={form.emergencyContactPhone}
                        onChange={(e) => updateField('emergencyContactPhone', e.target.value)}
                        placeholder="+91 98111 22233"
                        className="w-full h-12 px-3.5 rounded-2xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                      />
                      {errors.emergencyContactPhone && (
                        <span className="text-xs text-[#B6152E] dark:text-[#FB7185]">
                          {errors.emergencyContactPhone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#D1FAE5] dark:bg-[#064E3B]/40 text-[#005934] dark:text-[#34D399] flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[#141923] dark:text-white">
                        Safety Permissions
                      </h2>
                      <p className="text-xs text-[#555E70] dark:text-[#94A3B8] tabular-nums">
                        {grantedCount} of {DEFAULT_ANDROID_PERMISSIONS.length} permissions enabled
                      </p>
                    </div>
                  </div>

                  <TactileButton
                    onClick={handleGrantAllPermissions}
                    haptic="success"
                    className="h-11 px-4 rounded-xl bg-[#005934] hover:bg-[#004528] dark:bg-[#059669] text-white text-xs font-bold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Allow All Required</span>
                  </TactileButton>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-0.5">
                  {DEFAULT_ANDROID_PERMISSIONS.map((perm) => {
                    const granted = Boolean(form.permissions[perm.permissionKey]);
                    return (
                      <button
                        key={perm.permissionKey}
                        type="button"
                        onClick={() => handleTogglePermission(perm.permissionKey)}
                        className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 active:scale-[0.985] ${
                          granted
                            ? 'bg-[#ECFDF5] dark:bg-[#064E3B]/25 border-[#10B981]/40 dark:border-[#34D399]/35'
                            : 'bg-[#F8FAFC] dark:bg-[#1A2230] border-black/[0.06] dark:border-white/[0.08] hover:border-[#0B5ED7]/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#141923] dark:text-white leading-snug">
                            {perm.label}
                          </p>
                          <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-1 leading-relaxed">
                            {perm.description}
                          </p>
                          <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] mt-1.5 truncate">
                            {permStatusNote[perm.permissionKey] || perm.androidManifestName}
                          </p>
                        </div>
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            granted
                              ? 'bg-[#007445] dark:bg-[#10B981] text-white'
                              : 'bg-[#E2E8F0] dark:bg-[#2A3446] text-transparent'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-7 pt-5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
              <TactileButton
                onClick={handleBack}
                className="h-13 px-5 rounded-2xl bg-[#ECEEF4] dark:bg-[#1B2230] text-[#141923] dark:text-white font-semibold text-sm"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{step === 1 ? 'Login' : 'Back'}</span>
              </TactileButton>

              {step < 4 ? (
                <TactileButton
                  onClick={handleNext}
                  haptic="selection"
                  className="flex-1 sm:flex-none sm:min-w-[200px] h-13 px-6 rounded-2xl bg-[#0B5ED7] hover:bg-[#0047A9] dark:bg-[#2563EB] text-white font-bold text-sm shadow-md"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </TactileButton>
              ) : (
                <TactileButton
                  onClick={handleComplete}
                  haptic="success"
                  disabled={submitting}
                  className="flex-1 sm:flex-none sm:min-w-[230px] h-13 px-6 rounded-2xl bg-[#005934] hover:bg-[#004427] dark:bg-[#059669] text-white font-bold text-sm shadow-md"
                >
                  {submitting ? (
                    <>
                      <RakshakSpinner size="sm" tone="emerald" />
                      <span>Saving to Database...</span>
                    </>
                  ) : (
                    <>
                      <span>Complete Registration</span>
                      <Check className="w-4 h-4" />
                    </>
                  )}
                </TactileButton>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
};
