import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCheck,
  ClipboardList,
  Clock,
  Download,
  HeartPulse,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Radio,
  Search,
  Shield,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  DevicePermission,
  EmergencyMode,
  HomeTab,
  SafeZone,
  SosCase,
  SupabaseSyncStatus,
  TrustedContact,
  UserProfile,
} from '../types/rakshak';
import {
  ANDROID_APK_DOWNLOAD_URL,
  CATEGORY_META,
  OFFICIAL_LOGO_PATH,
  formatShortTime,
  haversineDistanceKm,
} from '../utils/emergencyLogic';
import { getSavedAvatar } from './ProfilePermissionsDrawer';
import type { LiveGeoFix } from '../utils/androidBridge';
import { triggerHaptic } from '../utils/haptics';
import { TactileButton } from './TactileButton';
import { ThemeToggle } from './ThemeToggle';
import { RakshakSpinner } from './RakshakSpinner';

interface HomeHubScreenProps {
  profile: UserProfile;
  contacts: TrustedContact[];
  permissions: DevicePermission[];
  cases: SosCase[];
  safeZones: SafeZone[];
  safeZonesLoading: boolean;
  liveGeo: LiveGeoFix | null;
  sensorGForce: number;
  activeTab: HomeTab;
  resolvedDark: boolean;
  syncStatus: SupabaseSyncStatus | null;
  onSelectTab: (tab: HomeTab) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onStartSos: (mode: EmergencyMode) => void;
  onOpenCase: (sosCase: SosCase) => void;
  onAddContact: (input: {
    name: string;
    relation: string;
    phone: string;
    isPrimary?: boolean;
  }) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  onFilterSafeZones: (zoneType: string) => Promise<void>;
  onUpdateMedicalProfile: (patch: {
    bloodGroup: string;
    allergies: string;
    medications: string;
    medicalConditions: string;
    organDonor: boolean;
    emergencyNotes: string;
  }) => Promise<void>;
}

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export const HomeHubScreen: React.FC<HomeHubScreenProps> = ({
  profile,
  contacts,
  permissions,
  cases,
  safeZones,
  safeZonesLoading,
  liveGeo,
  sensorGForce,
  activeTab,
  resolvedDark,
  onSelectTab,
  onToggleTheme,
  onOpenSettings,
  onStartSos,
  onOpenCase,
  onAddContact,
  onDeleteContact,
  onFilterSafeZones,
  onUpdateMedicalProfile,
}) => {
  const firstName = profile.fullName.trim().split(/\s+/)[0] || profile.fullName;
  const activeCase = cases.find((c) => c.status !== 'resolved' && c.status !== 'cancelled') || null;
  const avatarUrl = getSavedAvatar(profile.id);

  const [notifOpen, setNotifOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`rakshak_read_notifs_${profile.id}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [toastAlert, setToastAlert] = useState<{
    id: string;
    title: string;
    message: string;
    caseObj?: SosCase;
  } | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  const notifications = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      message: string;
      timestamp: string;
      kind: 'case' | 'system';
      caseObj?: SosCase;
    }> = [];

    for (const c of cases) {
      for (const step of c.timeline) {
        if (step.status !== 'pending') {
          items.push({
            id: `${c.id}-${step.stepIndex}-${step.status}`,
            title: `${c.caseCode} · ${step.title}`,
            message: step.subtitle,
            timestamp: step.occurredAt || c.updatedAt,
            kind: 'case',
            caseObj: c,
          });
        }
      }
    }

    if (!liveGeo) {
      items.push({
        id: 'sys-gps-standby',
        title: 'Location Standby',
        message: 'Enable browser GPS or use the RAKSHAK Android app for continuous background tracking.',
        timestamp: new Date().toISOString(),
        kind: 'system',
      });
    }

    return items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [cases, liveGeo]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readNotifIds.includes(n.id)).length,
    [notifications, readNotifIds]
  );

  useEffect(() => {
    const currentIds = new Set(notifications.map((n) => n.id));
    if (seenNotifIdsRef.current === null) {
      seenNotifIdsRef.current = currentIds;
      return;
    }
    const newest = notifications.find(
      (n) => !seenNotifIdsRef.current!.has(n.id) && !readNotifIds.includes(n.id)
    );
    seenNotifIdsRef.current = currentIds;
    if (newest) {
      setToastAlert({
        id: newest.id,
        title: newest.title,
        message: newest.message,
        caseObj: newest.caseObj,
      });
      triggerHaptic('selection');
      const timer = window.setTimeout(() => setToastAlert(null), 5000);
      return () => window.clearTimeout(timer);
    }
  }, [notifications, readNotifIds]);

  const markNotifRead = (id: string) => {
    setReadNotifIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(`rakshak_read_notifs_${profile.id}`, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const markAllNotifsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadNotifIds(allIds);
    try {
      localStorage.setItem(`rakshak_read_notifs_${profile.id}`, JSON.stringify(allIds));
    } catch {
      // Ignore
    }
    triggerHaptic('tap');
  };

  const [addingContact, setAddingContact] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('Family');
  const [contactPhone, setContactPhone] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);
  const [savingContact, setSavingContact] = useState(false);

  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [caseSearch, setCaseSearch] = useState('');
  const [caseFilter, setCaseFilter] = useState<'all' | 'active' | 'resolved'>('all');

  const [medEdit, setMedEdit] = useState(false);
  const [medSavedNotice, setMedSavedNotice] = useState(false);
  const [medSaving, setMedSaving] = useState(false);
  const [medForm, setMedForm] = useState({
    bloodGroup: profile.bloodGroup || 'O+',
    allergies: profile.allergies || '',
    medications: profile.medications || '',
    medicalConditions: profile.medicalConditions || '',
    organDonor: profile.organDonor,
    emergencyNotes: profile.emergencyNotes || '',
  });

  useEffect(() => {
    setMedForm({
      bloodGroup: profile.bloodGroup || 'O+',
      allergies: profile.allergies || '',
      medications: profile.medications || '',
      medicalConditions: profile.medicalConditions || '',
      organDonor: profile.organDonor,
      emergencyNotes: profile.emergencyNotes || '',
    });
  }, [profile]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    if (contactName.trim().length < 2 || contactPhone.replace(/\D/g, '').length < 10) {
      triggerHaptic('error');
      setContactError('Enter a valid name and 10-digit phone number.');
      return;
    }
    setSavingContact(true);
    try {
      await onAddContact({
        name: contactName.trim(),
        relation: contactRelation.trim() || 'Guardian',
        phone: contactPhone.trim(),
        isPrimary: contacts.length === 0,
      });
      setContactName('');
      setContactRelation('Family');
      setContactPhone('');
      setAddingContact(false);
      triggerHaptic('success');
    } catch (err) {
      triggerHaptic('error');
      setContactError(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleSaveMedical = async (e: React.FormEvent) => {
    e.preventDefault();
    setMedSaving(true);
    try {
      await onUpdateMedicalProfile(medForm);
      setMedEdit(false);
      setMedSavedNotice(true);
      triggerHaptic('success');
      setTimeout(() => setMedSavedNotice(false), 2600);
    } finally {
      setMedSaving(false);
    }
  };

  const navItems: Array<{ id: HomeTab; label: string; icon: React.ReactNode }> = [
    { id: 'sos', label: 'SOS', icon: <Shield className="w-[22px] h-[22px]" /> },
    { id: 'cases', label: 'Cases', icon: <ClipboardList className="w-[22px] h-[22px]" /> },
    { id: 'circle', label: 'Circle', icon: <Users className="w-[22px] h-[22px]" /> },
    { id: 'zones', label: 'Zones', icon: <Navigation className="w-[22px] h-[22px]" /> },
    { id: 'med_id', label: 'Med ID', icon: <HeartPulse className="w-[22px] h-[22px]" /> },
  ];

  return (
    <div className="min-h-dvh w-full bg-[#F6F8FC] dark:bg-[#0B0E14] text-[#141923] dark:text-[#F1F5F9] flex flex-col transition-colors duration-200">
      <header className="fixed top-0 inset-x-0 z-40 pt-safe bg-[#F6F8FC]/85 dark:bg-[#0B0E14]/85 backdrop-blur-xl border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src={OFFICIAL_LOGO_PATH}
              alt="RAKSHAK Logo"
              className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 shadow-xs"
            />
            <span className="font-extrabold tracking-wider text-base text-[#0047A9] dark:text-[#60A5FA] whitespace-nowrap">
              RAKSHAK
            </span>
          </div>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-1 p-1 rounded-2xl bg-[#ECEEF4] dark:bg-[#151C28]"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onSelectTab(item.id);
                  }}
                  className={`px-4 h-10 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#232D3F] text-[#0047A9] dark:text-[#60A5FA] shadow-xs'
                      : 'text-[#4A5264] dark:text-[#94A3B8] hover:text-[#141923] dark:hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0 relative">
            <a
              href={ANDROID_APK_DOWNLOAD_URL}
              download="rakshak.apk"
              title="Click to download the Android APK (Beta Testing)"
              className="hidden sm:inline-flex h-11 px-3 rounded-2xl bg-[#ECEEF4] dark:bg-[#1B2230] border border-black/[0.06] dark:border-white/[0.08] items-center gap-1.5 text-xs font-semibold text-[#141923] dark:text-white hover:bg-[#E1E5F0] dark:hover:bg-[#242E40] transition-all"
            >
              <Download className="w-4 h-4 text-[#0047A9] dark:text-[#60A5FA]" />
              <span>APK</span>
            </a>

            <ThemeToggle resolvedDark={resolvedDark} onToggle={onToggleTheme} />

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setNotifOpen((prev) => !prev);
              }}
              aria-label="Notifications"
              className="relative w-11 h-11 rounded-2xl bg-[#ECEEF4] dark:bg-[#1B2230] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-center text-[#141923] dark:text-white hover:bg-[#E1E5F0] dark:hover:bg-[#242E40] active:scale-95 transition-all cursor-pointer"
            >
              <Bell className="w-[19px] h-[19px]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B6152E] text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setNotifOpen(false);
                onOpenSettings();
              }}
              aria-label="Open profile and account settings"
              className="h-11 px-3 rounded-2xl bg-[#ECEEF4] dark:bg-[#1B2230] border border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2 hover:bg-[#E1E5F0] dark:hover:bg-[#242E40] active:scale-95 transition-all cursor-pointer"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={firstName}
                  className="w-7 h-7 rounded-full object-cover"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-[#0047A9] dark:bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center">
                  {firstName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="hidden sm:inline text-xs font-bold text-[#141923] dark:text-white max-w-[100px] truncate">
                {firstName}
              </span>
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.97 }}
                  transition={{ duration: 0.16 }}
                  className="absolute right-0 top-14 w-[320px] sm:w-[360px] max-h-[420px] bg-white dark:bg-[#131924] rounded-2xl border border-black/[0.08] dark:border-white/[0.10] shadow-2xl overflow-hidden flex flex-col z-50"
                >
                  <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
                    <span className="text-sm font-extrabold text-[#141923] dark:text-white">
                      Alerts &amp; Updates
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotifsRead}
                        className="text-xs font-semibold text-[#0047A9] dark:text-[#60A5FA] inline-flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  <div className="overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#555E70] dark:text-[#94A3B8]">
                        No responder alerts yet.
                      </div>
                    ) : (
                      notifications.slice(0, 20).map((n) => {
                        const isRead = readNotifIds.includes(n.id);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNotifRead(n.id);
                              if (n.caseObj) {
                                setNotifOpen(false);
                                onOpenCase(n.caseObj);
                              }
                            }}
                            className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[#F6F8FC] dark:hover:bg-[#1A2230] transition-colors cursor-pointer ${
                              !isRead ? 'bg-[#0047A9]/[0.04] dark:bg-[#60A5FA]/[0.06]' : ''
                            }`}
                          >
                            <span
                              className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                !isRead
                                  ? 'bg-[#B6152E] dark:bg-[#FB7185]'
                                  : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#141923] dark:text-white truncate">
                                {n.title}
                              </p>
                              <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5 line-clamp-2">
                                {n.message}
                              </p>
                              <p className="text-[10px] text-[#94A3B8] mt-1 tabular-nums">
                                {formatShortTime(n.timestamp)}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto pt-20 pb-24 md:pb-10 px-4 sm:px-6">
        {activeTab === 'sos' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#141923] dark:text-white leading-tight">
                    Hello, {firstName}
                  </h1>
                  <div
                    title="Verified RAKSHAK Citizen Profile"
                    className="w-8 h-8 rounded-full bg-[#93F7BA] dark:bg-[#065F46] text-[#002110] dark:text-[#A7F3D0] flex items-center justify-center shrink-0"
                  >
                    <span
                      className="material-symbols-outlined text-[19px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      verified_user
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#00522F] dark:text-[#6EE7B7]">
                  <span className="inline-flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#007445] dark:bg-[#34D399] opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#005934] dark:bg-[#10B981]" />
                    </span>
                    <span>System Ready &amp; Monitoring</span>
                  </span>
                  <span aria-hidden="true" className="text-[#94A3B8]">
                    ·
                  </span>
                  <span className="text-[#424654] dark:text-[#94A3B8] tabular-nums">
                    {liveGeo
                      ? `GPS Active (~${liveGeo.accuracyMeters}m)`
                      : `Home Zone: ${profile.city || 'GPS Standby'}`}
                  </span>
                  <span aria-hidden="true" className="text-[#94A3B8] hidden sm:inline">
                    ·
                  </span>
                  <span className="text-[#424654] dark:text-[#94A3B8] tabular-nums hidden sm:inline">
                    Sensor {sensorGForce.toFixed(2)}g
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onOpenSettings();
                }}
                className="self-start sm:self-auto text-xs font-semibold text-[#0047A9] dark:text-[#60A5FA] hover:underline cursor-pointer inline-flex items-center gap-1.5"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Full native sensors on Android App</span>
              </button>
            </div>

            {activeCase && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onOpenCase(activeCase);
                }}
                className="w-full text-left p-4 sm:p-5 rounded-[22px] bg-[#0047A9] dark:bg-[#1D4ED8] text-white shadow-[0_10px_26px_-8px_rgba(0,71,169,0.45)] flex items-center justify-between gap-4 active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                    <Radio className="w-5 h-5 animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-blue-100 tabular-nums">
                      Active Incident · {activeCase.caseCode} · ETA {activeCase.etaMinutes} min
                    </p>
                    <p className="text-base font-bold truncate mt-0.5">
                      {CATEGORY_META[activeCase.category].responderTitle} — {activeCase.locationAddress}
                    </p>
                  </div>
                </div>
                <span className="px-3.5 py-2 rounded-xl bg-white text-[#0047A9] text-xs font-bold shrink-0 whitespace-nowrap">
                  Track Live
                </span>
              </button>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 w-full">
              <button
                type="button"
                id="card-self-sos"
                onClick={() => {
                  triggerHaptic('sos');
                  onStartSos('self');
                }}
                className="group relative text-left flex flex-col justify-between w-full min-h-[224px] p-6 rounded-[24px] bg-white dark:bg-[#141A24] border border-[#D93343]/20 dark:border-[#FB7185]/20 shadow-[0_12px_30px_-8px_rgba(217,51,67,0.20)] dark:shadow-[0_14px_34px_-10px_rgba(225,29,72,0.26)] overflow-hidden transition-all duration-150 hover:shadow-[0_16px_36px_-8px_rgba(217,51,67,0.28)] active:scale-[0.98] select-none cursor-pointer"
              >
                <div className="flex items-start justify-between w-full gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-[#D93343] text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                    <span
                      className="material-symbols-outlined text-[36px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      e911_emergency
                    </span>
                  </div>
                  <span className="text-xs font-extrabold tracking-wider uppercase text-[#B6152E] dark:text-[#FDA4AF] bg-[#FFDAD9] dark:bg-[#881337]/50 px-3 py-1.5 rounded-xl">
                    Urgent 112
                  </span>
                </div>

                <div className="flex flex-col gap-1.5 w-full mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[30px] sm:text-[32px] font-extrabold tracking-tight text-[#B6152E] dark:text-[#FB7185] leading-none">
                      Self SOS
                    </h2>
                    <div className="w-11 h-11 rounded-full bg-[#D93343]/10 dark:bg-[#FB7185]/15 flex items-center justify-center text-[#B6152E] dark:text-[#FB7185] group-hover:translate-x-1 transition-transform shrink-0">
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-base sm:text-lg text-[#424654] dark:text-[#CBD5E1] font-medium">
                    I need immediate emergency help
                  </p>
                </div>

                <div className="absolute -right-14 -bottom-14 w-36 h-36 rounded-full bg-[#D93343]/[0.05] pointer-events-none" />
              </button>

              <button
                type="button"
                id="card-third-person-sos"
                onClick={() => {
                  triggerHaptic('selection');
                  onStartSos('third_person');
                }}
                className="group relative text-left flex flex-col justify-between w-full min-h-[224px] p-6 rounded-[24px] bg-white dark:bg-[#141A24] border border-[#0B5ED7]/20 dark:border-[#60A5FA]/20 shadow-[0_12px_30px_-8px_rgba(11,94,215,0.16)] dark:shadow-[0_14px_34px_-10px_rgba(37,99,235,0.22)] overflow-hidden transition-all duration-150 hover:shadow-[0_16px_36px_-8px_rgba(11,94,215,0.25)] active:scale-[0.98] select-none cursor-pointer"
              >
                <div className="flex items-start justify-between w-full gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-[#0B5ED7] dark:bg-[#2563EB] text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                    <span
                      className="material-symbols-outlined text-[36px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      volunteer_activism
                    </span>
                  </div>
                  <span className="text-xs font-extrabold tracking-wider uppercase text-[#001945] dark:text-[#BFDBFE] bg-[#D9E2FF] dark:bg-[#1E3A8A]/55 px-3 py-1.5 rounded-xl">
                    Witness Dispatch
                  </span>
                </div>

                <div className="flex flex-col gap-1.5 w-full mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[30px] sm:text-[32px] font-extrabold tracking-tight text-[#0047A9] dark:text-[#60A5FA] leading-none">
                      Third-Person SOS
                    </h2>
                    <div className="w-11 h-11 rounded-full bg-[#0047A9]/10 dark:bg-[#60A5FA]/15 flex items-center justify-center text-[#0047A9] dark:text-[#60A5FA] group-hover:translate-x-1 transition-transform shrink-0">
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-base sm:text-lg text-[#424654] dark:text-[#CBD5E1] font-medium">
                    Reporting for someone else nearby
                  </p>
                </div>

                <div className="absolute -right-14 -bottom-14 w-36 h-36 rounded-full bg-[#0B5ED7]/[0.05] pointer-events-none" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-1">
              <section className="lg:col-span-8 bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-[#141923] dark:text-white">
                    Your Emergency Case Log
                  </h3>
                  <span className="text-xs text-[#555E70] dark:text-[#94A3B8] tabular-nums">
                    {cases.length} {cases.length === 1 ? 'record' : 'records'}
                  </span>
                </div>

                {cases.length === 0 ? (
                  <div className="py-7 px-4 text-center rounded-2xl bg-[#F6F8FC] dark:bg-[#1A2230]/60">
                    <p className="text-sm font-semibold text-[#141923] dark:text-white">
                      No emergencies reported yet
                    </p>
                    <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-1">
                      When you dispatch a Self SOS or Third-Person SOS, live case tracking and audio/photo evidence appear here from your database.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {cases.slice(0, 5).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          onOpenCase(c);
                        }}
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:opacity-85 transition-opacity cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-mono text-[#0047A9] dark:text-[#60A5FA] font-bold">
                            <span>{c.caseCode}</span>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className="font-sans font-semibold text-[#555E70] dark:text-[#94A3B8] capitalize">
                              {c.status.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-[#141923] dark:text-white truncate mt-0.5">
                            {CATEGORY_META[c.category].title} — {c.locationAddress}
                          </p>
                          <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5 tabular-nums">
                            {formatShortTime(c.createdAt)} · {c.responderUnit}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="lg:col-span-4 bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-5 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-[#141923] dark:text-white">
                    Citizen Readiness
                  </h3>
                  <div className="mt-3.5 space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[#555E70] dark:text-[#94A3B8]">Blood Group</span>
                      <span className="font-bold text-[#B6152E] dark:text-[#FB7185] font-mono">
                        {profile.bloodGroup || 'Not set'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#555E70] dark:text-[#94A3B8]">Trusted Circle</span>
                      <span className="font-bold text-[#141923] dark:text-white tabular-nums">
                        {contacts.length} {contacts.length === 1 ? 'contact' : 'contacts'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#555E70] dark:text-[#94A3B8]">Accelerometer</span>
                      <span className="font-mono text-xs font-semibold text-[#005934] dark:text-[#34D399] tabular-nums inline-flex items-center gap-1">
                        <Activity className="w-3.5 h-3.5" />
                        {sensorGForce.toFixed(2)}g
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/40 flex items-start gap-2">
                    <Smartphone className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                      Access background GPS, shake SOS &amp; silent SMS alerts on the{' '}
                      <span className="font-bold">RAKSHAK Android app</span>.
                    </p>
                  </div>
                </div>

                <TactileButton
                  onClick={onOpenSettings}
                  className="w-full h-11 rounded-xl bg-[#ECEEF4] dark:bg-[#1B2230] text-[#141923] dark:text-white text-xs font-bold"
                >
                  Manage Profile &amp; Account
                </TactileButton>
              </section>
            </div>
          </motion.div>
        )}

        {activeTab === 'cases' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-[#141923] dark:text-white">
                  SOS Cases
                </h1>
                <p className="text-sm text-[#555E70] dark:text-[#94A3B8]">
                  Track your emergency reports, incident locations, and responder dispatches.
                </p>
              </div>
              <span className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-[#ECEEF4] dark:bg-[#1B2230] text-xs font-bold text-[#141923] dark:text-white tabular-nums">
                {cases.length} {cases.length === 1 ? 'case' : 'cases'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#555E70] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={caseSearch}
                  onChange={(e) => setCaseSearch(e.target.value)}
                  placeholder="Search by case ID, incident address, responder, or status..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-white dark:bg-[#131924] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                />
              </div>
              <div className="flex items-center gap-1.5 bg-[#ECEEF4] dark:bg-[#151C28] p-1 rounded-xl self-start">
                {(['all', 'active', 'resolved'] as const).map((filterKey) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setCaseFilter(filterKey);
                    }}
                    className={`px-3.5 h-9 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer ${
                      caseFilter === filterKey
                        ? 'bg-white dark:bg-[#232D3F] text-[#0047A9] dark:text-[#60A5FA] shadow-xs'
                        : 'text-[#555E70] dark:text-[#94A3B8]'
                    }`}
                  >
                    {filterKey}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const q = caseSearch.trim().toLowerCase();
              const filteredCases = cases.filter((c) => {
                const isResolved = c.status === 'resolved' || c.status === 'cancelled';
                if (caseFilter === 'active' && isResolved) return false;
                if (caseFilter === 'resolved' && !isResolved) return false;
                if (!q) return true;
                return (
                  c.caseCode.toLowerCase().includes(q) ||
                  c.locationAddress.toLowerCase().includes(q) ||
                  c.category.toLowerCase().includes(q) ||
                  c.status.toLowerCase().includes(q) ||
                  c.responderUnit.toLowerCase().includes(q) ||
                  c.description.toLowerCase().includes(q)
                );
              });

              if (filteredCases.length === 0) {
                return (
                  <div className="p-8 rounded-[24px] bg-white dark:bg-[#131924] border border-black/[0.06] dark:border-white/[0.08] text-center">
                    <p className="text-sm font-bold text-[#141923] dark:text-white">
                      No matching SOS cases found
                    </p>
                    <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-1">
                      Try clearing your search or switching the status filter.
                    </p>
                  </div>
                );
              }

              return (
                <div className="rounded-2xl bg-white dark:bg-[#131924] border border-black/[0.08] dark:border-white/[0.10] shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#F1F4FA] dark:bg-[#1A2230] border-b border-black/[0.08] dark:border-white/[0.10] text-[11px] font-extrabold uppercase tracking-wider text-[#4A5264] dark:text-[#94A3B8]">
                          <th className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] whitespace-nowrap">
                            Case ID
                          </th>
                          <th className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] whitespace-nowrap">
                            Mode
                          </th>
                          <th className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] whitespace-nowrap">
                            Category
                          </th>
                          <th className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] min-w-[220px]">
                            Incident Address
                          </th>
                          <th className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] whitespace-nowrap">
                            Status
                          </th>
                          <th className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] whitespace-nowrap">
                            Responder &amp; ETA
                          </th>
                          <th className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] whitespace-nowrap">
                            Reported
                          </th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                        {filteredCases.map((c, idx) => {
                          const isResolved = c.status === 'resolved' || c.status === 'cancelled';
                          return (
                            <tr
                              key={c.id}
                              onClick={() => {
                                triggerHaptic('tap');
                                onOpenCase(c);
                              }}
                              className={`cursor-pointer transition-colors hover:bg-[#0047A9]/[0.05] dark:hover:bg-[#60A5FA]/[0.08] ${
                                idx % 2 === 1
                                  ? 'bg-[#F8FAFC] dark:bg-[#161D2A]/60'
                                  : 'bg-white dark:bg-[#131924]'
                              }`}
                            >
                              <td className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] font-mono font-extrabold text-[#0047A9] dark:text-[#60A5FA] whitespace-nowrap">
                                {c.caseCode}
                              </td>
                              <td className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] font-semibold text-[#141923] dark:text-white whitespace-nowrap">
                                {c.sosMode === 'self' ? 'Self SOS' : 'Third-Person'}
                              </td>
                              <td className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] capitalize text-[#4A5264] dark:text-[#CBD5E1] whitespace-nowrap">
                                {c.category}
                              </td>
                              <td className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] text-[#141923] dark:text-white">
                                <div className="flex items-start gap-1.5 max-w-[320px]">
                                  <MapPin className="w-3.5 h-3.5 text-[#B6152E] dark:text-[#FB7185] shrink-0 mt-0.5" />
                                  <span className="font-medium line-clamp-2">
                                    {c.locationAddress}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] whitespace-nowrap">
                                <span
                                  className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-md capitalize ${
                                    isResolved
                                      ? 'bg-[#D1FAE5] dark:bg-[#064E3B]/50 text-[#065F46] dark:text-[#6EE7B7]'
                                      : 'bg-[#FFDAD9] dark:bg-[#881337]/60 text-[#B6152E] dark:text-[#FDA4AF]'
                                  }`}
                                >
                                  {c.status.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] text-[#4A5264] dark:text-[#CBD5E1] whitespace-nowrap">
                                <span className="font-medium">{c.responderUnit}</span>
                                <span className="text-xs text-[#94A3B8] ml-1.5 tabular-nums">
                                  ({c.etaMinutes}m)
                                </span>
                              </td>
                              <td className="py-3 px-4 border-r border-black/[0.05] dark:border-white/[0.06] text-xs text-[#555E70] dark:text-[#94A3B8] whitespace-nowrap tabular-nums">
                                {formatShortTime(c.createdAt)}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0047A9] dark:text-[#60A5FA]">
                                  <span>Track</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </motion.div>
        )}

        {activeTab === 'circle' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-5"
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h1 className="text-2xl font-extrabold text-[#141923] dark:text-white">
                  Trusted Circle
                </h1>
                <p className="text-sm text-[#555E70] dark:text-[#94A3B8]">
                  Notified automatically with live GPS coordinates when you trigger SOS.
                </p>
              </div>
              <TactileButton
                onClick={() => setAddingContact((v) => !v)}
                className="h-11 px-4 rounded-2xl bg-[#0B5ED7] dark:bg-[#2563EB] text-white text-sm font-bold"
              >
                <UserPlus className="w-4 h-4" />
                <span>{addingContact ? 'Cancel' : 'Add Contact'}</span>
              </TactileButton>
            </div>

            {addingContact && (
              <form
                onSubmit={handleContactSubmit}
                className="bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-5 flex flex-col gap-4"
              >
                <h2 className="text-base font-bold">Add Emergency Guardian</h2>
                {contactError && (
                  <p className="text-xs font-semibold text-[#B6152E] dark:text-[#FB7185]">
                    {contactError}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Full name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="h-12 px-4 rounded-xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Relation (e.g. Mother, Friend)"
                    value={contactRelation}
                    onChange={(e) => setContactRelation(e.target.value)}
                    className="h-12 px-4 rounded-xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                  />
                  <input
                    type="tel"
                    placeholder="Mobile number"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="h-12 px-4 rounded-xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                    required
                  />
                </div>
                <div className="flex justify-end">
                  <TactileButton
                    type="submit"
                    disabled={savingContact}
                    className="h-11 px-6 rounded-xl bg-[#005934] dark:bg-[#059669] text-white text-sm font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{savingContact ? 'Saving...' : 'Save to Circle'}</span>
                  </TactileButton>
                </div>
              </form>
            )}

            {contacts.length === 0 ? (
              <div className="bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-8 text-center">
                <p className="text-base font-bold">No trusted contacts yet</p>
                <p className="text-sm text-[#555E70] dark:text-[#94A3B8] mt-1">
                  Add family members or friends who should receive instant SOS alerts.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {contacts.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white dark:bg-[#131924] rounded-[22px] border border-black/[0.06] dark:border-white/[0.08] p-5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-[#D9E2FF] dark:bg-[#1E3A8A]/50 text-[#0047A9] dark:text-[#93C5FD] font-extrabold text-lg flex items-center justify-center shrink-0">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-base font-bold text-[#141923] dark:text-white truncate">
                          {c.name}
                        </p>
                        <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5">
                          {c.relation} {c.isPrimary ? '· Primary Guardian' : ''}
                        </p>
                        <p className="text-xs font-mono font-semibold text-[#0047A9] dark:text-[#60A5FA] mt-1">
                          {c.phone}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`tel:${c.phone}`}
                        onClick={() => triggerHaptic('tap')}
                        aria-label={`Call ${c.name}`}
                        className="w-11 h-11 rounded-xl bg-[#ECFDF5] dark:bg-[#064E3B]/40 text-[#005934] dark:text-[#34D399] flex items-center justify-center hover:opacity-90"
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('warning');
                          onDeleteContact(c.id);
                        }}
                        aria-label={`Remove ${c.name}`}
                        className="w-11 h-11 rounded-xl bg-[#FFF1F2] dark:bg-[#4C0519]/40 text-[#B6152E] dark:text-[#FB7185] flex items-center justify-center hover:opacity-90 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {activeTab === 'zones' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-[#141923] dark:text-white">
                  Safe Zones &amp; Dispatch Hubs
                </h1>
                <p className="text-sm text-[#555E70] dark:text-[#94A3B8]">
                  Verified 24/7 hospitals, police posts, fire stations, and wildlife rescue hubs fetched from database.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {[
                { id: 'all', label: 'All Hubs' },
                { id: 'hospital', label: 'Hospitals' },
                { id: 'police', label: 'Police' },
                { id: 'fire', label: 'Fire & Rescue' },
                { id: 'animal_rescue', label: 'Animal Rescue' },
              ].map((f) => {
                const active = zoneFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setZoneFilter(f.id);
                      onFilterSafeZones(f.id);
                    }}
                    className={`h-10 px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0047A9] dark:bg-[#2563EB] text-white shadow-xs'
                        : 'bg-white dark:bg-[#131924] text-[#4A5264] dark:text-[#94A3B8] border border-black/[0.06] dark:border-white/[0.08]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {safeZonesLoading ? (
              <div className="py-12 flex justify-center">
                <RakshakSpinner size="md" label="Loading Safe Zones from database..." />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {safeZones.map((zone) => {
                  const dist =
                    liveGeo && zone.latitude && zone.longitude
                      ? `${haversineDistanceKm(liveGeo.latitude, liveGeo.longitude, zone.latitude, zone.longitude)} km`
                      : zone.city;
                  return (
                    <div
                      key={zone.id}
                      className="bg-white dark:bg-[#131924] rounded-[22px] border border-black/[0.06] dark:border-white/[0.08] p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#555E70] dark:text-[#94A3B8]">
                          <span className="capitalize text-[#0047A9] dark:text-[#60A5FA] font-bold">
                            {zone.zoneType.replace('_', ' ')}
                          </span>
                          <span className="font-mono tabular-nums">{dist}</span>
                        </div>
                        <h2 className="text-base font-bold text-[#141923] dark:text-white mt-1">
                          {zone.name}
                        </h2>
                        <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-1 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span>{zone.address}</span>
                        </p>
                        <p className="text-xs font-medium text-[#005934] dark:text-[#34D399] mt-2">
                          {zone.responseCapacity}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-black/[0.05] dark:border-white/[0.06]">
                        <span className="text-xs font-mono text-[#555E70] dark:text-[#94A3B8]">
                          Helpline: {zone.phone}
                        </span>
                        <a
                          href={`tel:${zone.phone}`}
                          onClick={() => triggerHaptic('tap')}
                          className="h-10 px-4 rounded-xl bg-[#EEF2FF] dark:bg-[#1E293B] text-[#0047A9] dark:text-[#93C5FD] text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call Hub</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {activeTab === 'med_id' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-5 max-w-3xl"
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h1 className="text-2xl font-extrabold text-[#141923] dark:text-white">
                  Emergency Medical ID
                </h1>
                <p className="text-sm text-[#555E70] dark:text-[#94A3B8]">
                  Transmitted to ambulance paramedics when you activate SOS.
                </p>
              </div>
              <TactileButton
                onClick={() => setMedEdit((v) => !v)}
                className="h-11 px-4 rounded-2xl bg-[#ECEEF4] dark:bg-[#1B2230] text-[#141923] dark:text-white text-sm font-bold"
              >
                {medEdit ? 'Cancel Edit' : 'Edit Medical ID'}
              </TactileButton>
            </div>

            {medSavedNotice && (
              <div className="px-4 py-3 rounded-2xl bg-[#ECFDF5] dark:bg-[#064E3B]/40 text-[#005934] dark:text-[#A7F3D0] text-sm font-semibold">
                Medical ID saved to database.
              </div>
            )}

            {!medEdit ? (
              <div className="bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-6 flex flex-col gap-5">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
                  <div>
                    <p className="text-xs font-semibold text-[#555E70] dark:text-[#94A3B8]">
                      Card Holder
                    </p>
                    <h2 className="text-xl font-extrabold text-[#141923] dark:text-white mt-0.5">
                      {profile.fullName}
                    </h2>
                    <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-1">
                      {profile.city} · {profile.phone}
                    </p>
                  </div>
                  <div className="w-16 h-16 rounded-2xl bg-[#B6152E] text-white flex flex-col items-center justify-center shrink-0">
                    <span className="text-[10px] font-semibold uppercase opacity-85">Blood</span>
                    <span className="text-xl font-extrabold font-mono leading-none mt-0.5">
                      {profile.bloodGroup || 'O+'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#1A2230]">
                    <p className="text-xs font-semibold text-[#555E70] dark:text-[#94A3B8]">
                      Allergies
                    </p>
                    <p className="font-semibold text-[#141923] dark:text-white mt-1">
                      {profile.allergies || 'None reported'}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#1A2230]">
                    <p className="text-xs font-semibold text-[#555E70] dark:text-[#94A3B8]">
                      Medical Conditions
                    </p>
                    <p className="font-semibold text-[#141923] dark:text-white mt-1">
                      {profile.medicalConditions || 'None reported'}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#1A2230]">
                    <p className="text-xs font-semibold text-[#555E70] dark:text-[#94A3B8]">
                      Current Medications
                    </p>
                    <p className="font-semibold text-[#141923] dark:text-white mt-1">
                      {profile.medications || 'None reported'}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#1A2230]">
                    <p className="text-xs font-semibold text-[#555E70] dark:text-[#94A3B8]">
                      Organ Donor
                    </p>
                    <p className="font-semibold text-[#141923] dark:text-white mt-1">
                      {profile.organDonor ? 'Registered Organ Donor' : 'Not specified'}
                    </p>
                  </div>
                </div>

                {profile.emergencyNotes && (
                  <div className="p-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#1A2230]">
                    <p className="text-xs font-semibold text-[#555E70] dark:text-[#94A3B8]">
                      Paramedic Notes
                    </p>
                    <p className="text-sm text-[#141923] dark:text-white mt-1">
                      {profile.emergencyNotes}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleSaveMedical}
                className="bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] p-6 flex flex-col gap-4"
              >
                <div>
                  <span className="text-sm font-semibold block mb-2">Blood Group</span>
                  <div className="grid grid-cols-4 gap-2">
                    {BLOOD_GROUPS.map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setMedForm((p) => ({ ...p, bloodGroup: bg }))}
                        className={`h-11 rounded-xl font-bold text-sm cursor-pointer ${
                          medForm.bloodGroup === bg
                            ? 'bg-[#B6152E] text-white'
                            : 'bg-[#F1F3F9] dark:bg-[#1A2230] text-[#141923] dark:text-slate-200'
                        }`}
                      >
                        {bg}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="med-allergies" className="text-xs font-semibold">
                      Allergies
                    </label>
                    <input
                      id="med-allergies"
                      type="text"
                      value={medForm.allergies}
                      onChange={(e) => setMedForm((p) => ({ ...p, allergies: e.target.value }))}
                      className="h-12 px-4 rounded-xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="med-conditions" className="text-xs font-semibold">
                      Medical Conditions
                    </label>
                    <input
                      id="med-conditions"
                      type="text"
                      value={medForm.medicalConditions}
                      onChange={(e) =>
                        setMedForm((p) => ({ ...p, medicalConditions: e.target.value }))
                      }
                      className="h-12 px-4 rounded-xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-col gap-1.5">
                    <label htmlFor="med-meds" className="text-xs font-semibold">
                      Current Medications
                    </label>
                    <input
                      id="med-meds"
                      type="text"
                      value={medForm.medications}
                      onChange={(e) => setMedForm((p) => ({ ...p, medications: e.target.value }))}
                      className="h-12 px-4 rounded-xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-col gap-1.5">
                    <label htmlFor="med-notes" className="text-xs font-semibold">
                      Emergency Responder Notes
                    </label>
                    <textarea
                      id="med-notes"
                      rows={3}
                      value={medForm.emergencyNotes}
                      onChange={(e) =>
                        setMedForm((p) => ({ ...p, emergencyNotes: e.target.value }))
                      }
                      className="p-4 rounded-xl bg-[#F1F3F9] dark:bg-[#1A2230] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7] resize-none"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={medForm.organDonor}
                    onChange={(e) => setMedForm((p) => ({ ...p, organDonor: e.target.checked }))}
                    className="w-5 h-5 rounded accent-[#0B5ED7]"
                  />
                  <span className="text-sm font-semibold">Registered Organ Donor</span>
                </label>

                <TactileButton
                  type="submit"
                  disabled={medSaving}
                  className="h-13 rounded-2xl bg-[#0B5ED7] dark:bg-[#2563EB] text-white font-bold text-sm"
                >
                  {medSaving ? 'Saving Medical ID...' : 'Save Medical Profile'}
                </TactileButton>
              </form>
            )}
          </motion.div>
        )}
      </main>

      <AnimatePresence>
        {toastAlert && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-20 right-4 z-50 w-[310px] sm:w-[350px] p-4 rounded-2xl bg-[#141923] dark:bg-[#1E2736] text-white shadow-2xl border border-white/15 flex items-start gap-3"
          >
            <div className="w-8 h-8 rounded-xl bg-[#B6152E] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-white" />
            </div>
            <div
              className="flex-1 min-w-0 cursor-pointer"
              onClick={() => {
                markNotifRead(toastAlert.id);
                if (toastAlert.caseObj) {
                  onOpenCase(toastAlert.caseObj);
                }
                setToastAlert(null);
              }}
            >
              <p className="text-xs font-extrabold truncate">{toastAlert.title}</p>
              <p className="text-xs text-slate-300 mt-0.5 line-clamp-2">{toastAlert.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setToastAlert(null)}
              aria-label="Dismiss alert"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <nav
        aria-label="Bottom Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-[#F6F8FC]/92 dark:bg-[#0B0E14]/92 backdrop-blur-xl border-t border-black/[0.06] dark:border-white/[0.08]"
      >
        <div className="grid grid-cols-5 items-center h-16 px-2">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  triggerHaptic('selection');
                  onSelectTab(item.id);
                }}
                className={`flex flex-col items-center justify-center h-14 rounded-2xl transition-colors cursor-pointer ${
                  active
                    ? 'text-[#0047A9] dark:text-[#60A5FA] font-bold'
                    : 'text-[#555E70] dark:text-[#94A3B8]'
                }`}
              >
                {item.icon}
                <span className="text-[11px] mt-1 leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
