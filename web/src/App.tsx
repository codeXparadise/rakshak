import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  DevicePermission,
  EmergencyCategory,
  EmergencyMode,
  HomeTab,
  RegistrationPayload,
  SafeZone,
  ScreenRoute,
  SosCase,
  SupabaseSyncStatus,
  ThemeMode,
  TrustedContact,
  UserProfile,
} from './types/rakshak';
import {
  addTrustedContactApi,
  advanceCaseStageApi,
  createSosCaseApi,
  deleteTrustedContactApi,
  fetchPublicConfig,
  fetchSafeZonesApi,
  fetchSchemaSql,
  loginUserApi,
  migrateDirectPostgresApi,
  registerUserApi,
  setSessionToken,
  subscribeToCaseRealtime,
  updatePermissionApi,
  updateProfileApi,
  uploadCaseMediaApi,
  verifySupabaseSync,
} from './services/api';
import {
  requestRealGeolocation,
  subscribePhysicalSensors,
  type LiveGeoFix,
} from './utils/androidBridge';
import { setGlobalHapticsEnabled, triggerHaptic } from './utils/haptics';
import { LoginScreen } from './components/LoginScreen';
import { RegistrationScreen } from './components/RegistrationScreen';
import { HomeHubScreen } from './components/HomeHubScreen';
import { CategorySelectionScreen } from './components/CategorySelectionScreen';
import {
  ReportEmergencyScreen,
  type PendingMediaAttachment,
} from './components/ReportEmergencyScreen';
import { SosSubmittedScreen } from './components/SosSubmittedScreen';
import { SelfSosCountdownScreen } from './components/SelfSosCountdownScreen';
import { CaseTrackingScreen } from './components/CaseTrackingScreen';
import { ProfilePermissionsDrawer } from './components/ProfilePermissionsDrawer';
import { LandingPage } from './components/landing/LandingPage';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function App() {
  const [route, setRoute] = useState<ScreenRoute>('landing');
  const [homeTab, setHomeTab] = useState<HomeTab>('sos');
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemPrefersDark());

  // Authenticated Database State (Zero hardcoded user/case data)
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [permissions, setPermissions] = useState<DevicePermission[]>([]);
  const [cases, setCases] = useState<SosCase[]>([]);
  const [safeZones, setSafeZones] = useState<SafeZone[]>([]);
  const [safeZonesLoading, setSafeZonesLoading] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<SupabaseSyncStatus | null>(null);

  // Active SOS Flow State
  const [selectedSosMode, setSelectedSosMode] = useState<EmergencyMode>('self');
  const [selectedCategory, setSelectedCategory] = useState<EmergencyCategory>('human');
  const [activeCase, setActiveCase] = useState<SosCase | null>(null);

  // Hardware Telemetry State
  const [liveGeo, setLiveGeo] = useState<LiveGeoFix | null>(null);
  const [sensorGForce, setSensorGForce] = useState<number>(1.0);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const resolvedDark = themeMode === 'system' ? systemDark : themeMode === 'dark';

  // Listen to OS system dark/light preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedDark);
  }, [resolvedDark]);

  // Load public Supabase config & sync status on launch
  useEffect(() => {
    fetchPublicConfig()
      .then((cfg) => setSyncStatus(cfg.syncStatus))
      .catch(() => {});
  }, []);

  // Load Safe Zones from database once signed in
  const loadSafeZones = useCallback(async (zoneType?: string) => {
    setSafeZonesLoading(true);
    try {
      const res = await fetchSafeZonesApi(zoneType);
      setSafeZones(res.zones);
    } catch {
      setSafeZones([]);
    } finally {
      setSafeZonesLoading(false);
    }
  }, []);

  // Attempt live GPS lock & physical sensor listener after login
  useEffect(() => {
    if (!profile) return;
    setGlobalHapticsEnabled(profile.hapticsEnabled);
    loadSafeZones();

    requestRealGeolocation()
      .then((fix) => setLiveGeo(fix))
      .catch(() => {});

    const unsubSensors = subscribePhysicalSensors(({ gForce }) => {
      setSensorGForce(gForce);
    });
    return () => unsubSensors();
  }, [profile, loadSafeZones]);

  // Subscribe to live Realtime updates whenever tracking an active case
  useEffect(() => {
    if (!activeCase || (route !== 'tracking' && route !== 'submitted')) return;
    const unsub = subscribeToCaseRealtime(
      activeCase.id,
      Boolean(syncStatus?.realtimeEnabled),
      (updated) => {
        setActiveCase(updated);
        setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      }
    );
    return () => unsub();
  }, [activeCase?.id, route, syncStatus?.realtimeEnabled]);

  const handleToggleTheme = () => {
    const next: ThemeMode = resolvedDark ? 'light' : 'dark';
    setThemeMode(next);
    if (profile) {
      updateProfileApi({ themePreference: next })
        .then((res) => setProfile(res.profile))
        .catch(() => {});
    }
  };

  const handleLogin = async (identifier: string, password: string) => {
    const session = await loginUserApi(identifier, password);
    setProfile(session.profile);
    setContacts(session.contacts);
    setPermissions(session.permissions);
    setCases(session.cases);
    setSyncStatus(session.syncStatus);
    if (session.profile.themePreference && session.profile.themePreference !== 'system') {
      setThemeMode(session.profile.themePreference);
    }
    setHomeTab('sos');
    setRoute('home');
  };

  const handleRegister = async (payload: RegistrationPayload) => {
    const session = await registerUserApi(payload);
    setProfile(session.profile);
    setContacts(session.contacts);
    setPermissions(session.permissions);
    setCases(session.cases);
    setSyncStatus(session.syncStatus);
    setHomeTab('sos');
    setRoute('home');
  };

  const handleSignOut = () => {
    setSessionToken(null);
    setProfile(null);
    setContacts([]);
    setPermissions([]);
    setCases([]);
    setActiveCase(null);
    setSettingsOpen(false);
    setRoute('login');
  };

  const handleStartSos = (mode: EmergencyMode) => {
    setSelectedSosMode(mode);
    if (mode === 'self') {
      setRoute('self_sos');
    } else {
      setRoute('category');
    }
  };

  const handleAutoSelfSosDispatch = async (payload: {
    locationAddress: string;
    latitude: number | null;
    longitude: number | null;
    accuracyMeters: number;
    description: string;
    audioBlob: Blob | null;
  }) => {
    const { sosCase } = await createSosCaseApi({
      sosMode: 'self',
      category: 'human',
      locationAddress: payload.locationAddress,
      latitude: payload.latitude,
      longitude: payload.longitude,
      accuracyMeters: payload.accuracyMeters,
      description: payload.description,
      quickTags: ['Self SOS', 'Auto-Dispatched', 'Unresponsive 10s'],
    });

    let latestCase = sosCase;
    if (payload.audioBlob) {
      try {
        const uploaded = await uploadCaseMediaApi(
          sosCase.id,
          payload.audioBlob,
          `self-sos-audio-${Date.now()}.webm`,
          10
        );
        if (uploaded.sosCase) latestCase = uploaded.sosCase;
      } catch {
        // Continue even if optional audio upload fails
      }
    }

    setActiveCase(latestCase);
    setCases((prev) => [latestCase, ...prev.filter((c) => c.id !== latestCase.id)]);
    return latestCase;
  };

  const handleSelectCategory = (category: EmergencyCategory) => {
    setSelectedCategory(category);
    setRoute('report');
  };

  const handleSubmitSos = async (payload: {
    locationAddress: string;
    latitude: number | null;
    longitude: number | null;
    accuracyMeters: number;
    description: string;
    quickTags: string[];
    attachments: PendingMediaAttachment[];
  }) => {
    const { sosCase } = await createSosCaseApi({
      sosMode: selectedSosMode,
      category: selectedCategory,
      locationAddress: payload.locationAddress,
      latitude: payload.latitude,
      longitude: payload.longitude,
      accuracyMeters: payload.accuracyMeters,
      description: payload.description,
      quickTags: payload.quickTags,
    });

    let latestCase = sosCase;
    for (const att of payload.attachments) {
      try {
        const uploaded = await uploadCaseMediaApi(
          sosCase.id,
          att.blob,
          att.fileName,
          att.durationSeconds
        );
        if (uploaded.sosCase) latestCase = uploaded.sosCase;
      } catch {
        // Continue dispatching even if an optional attachment fails
      }
    }

    setActiveCase(latestCase);
    setCases((prev) => [latestCase, ...prev.filter((c) => c.id !== latestCase.id)]);
    triggerHaptic('success');
    setRoute('submitted');
  };

  const handleAdvanceCase = async () => {
    if (!activeCase) return;
    const { sosCase } = await advanceCaseStageApi(activeCase.id);
    setActiveCase(sosCase);
    setCases((prev) => prev.map((c) => (c.id === sosCase.id ? sosCase : c)));
  };

  const handleUploadTrackingMedia = async (file: File) => {
    if (!activeCase) return;
    const res = await uploadCaseMediaApi(activeCase.id, file, file.name, 0);
    if (res.sosCase) {
      setActiveCase(res.sosCase);
      setCases((prev) => prev.map((c) => (c.id === res.sosCase!.id ? res.sosCase! : c)));
    }
  };

  const handleAddContact = async (input: {
    name: string;
    relation: string;
    phone: string;
    isPrimary?: boolean;
  }) => {
    const res = await addTrustedContactApi(input);
    setContacts(res.contacts);
  };

  const handleDeleteContact = async (id: string) => {
    const res = await deleteTrustedContactApi(id);
    setContacts(res.contacts);
  };

  const handleUpdateMedicalProfile = async (
    patch: Partial<UserProfile> & { email?: string }
  ) => {
    const res = await updateProfileApi(patch);
    setProfile(res.profile);
  };

  const handleTogglePermission = async (
    key: DevicePermission['permissionKey'],
    granted: boolean
  ) => {
    const res = await updatePermissionApi(key, granted);
    setPermissions(res.permissions);
  };

  const handleToggleHaptics = async (enabled: boolean) => {
    setGlobalHapticsEnabled(enabled);
    if (enabled) triggerHaptic('selection');
    const res = await updateProfileApi({ hapticsEnabled: enabled });
    setProfile(res.profile);
  };

  const handleVerifySupabase = async () => {
    const res = await verifySupabaseSync();
    setSyncStatus(res.syncStatus);
  };

  const handleMigratePostgres = async () => {
    const res = await migrateDirectPostgresApi();
    setSyncStatus(res.syncStatus);
    return { migrated: res.migrated, message: res.message };
  };

  const handleCopySchemaSql = async () => {
    const { sql } = await fetchSchemaSql();
    await navigator.clipboard?.writeText(sql).catch(() => {});
  };

  return (
    <div className="min-h-dvh w-full">
      <AnimatePresence mode="wait">
        {route === 'landing' && (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <LandingPage
              resolvedDark={resolvedDark}
              onToggleTheme={handleToggleTheme}
              onSignIn={() => setRoute(profile ? 'home' : 'login')}
              onReportEmergency={() => setRoute(profile ? 'home' : 'login')}
            />
          </motion.div>
        )}

        {route === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <LoginScreen
              resolvedDark={resolvedDark}
              onToggleTheme={handleToggleTheme}
              onLogin={handleLogin}
              onGoToRegister={() => setRoute('register')}
            />
          </motion.div>
        )}

        {route === 'register' && (
          <motion.div
            key="register"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <RegistrationScreen
              resolvedDark={resolvedDark}
              onToggleTheme={handleToggleTheme}
              onBackToLogin={() => setRoute('login')}
              onSubmitRegistration={handleRegister}
            />
          </motion.div>
        )}

        {route === 'home' && profile && (
          <motion.div
            key="home"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <HomeHubScreen
              profile={profile}
              contacts={contacts}
              permissions={permissions}
              cases={cases}
              safeZones={safeZones}
              safeZonesLoading={safeZonesLoading}
              liveGeo={liveGeo}
              sensorGForce={sensorGForce}
              activeTab={homeTab}
              resolvedDark={resolvedDark}
              syncStatus={syncStatus}
              onSelectTab={setHomeTab}
              onToggleTheme={handleToggleTheme}
              onOpenSettings={() => setSettingsOpen(true)}
              onStartSos={handleStartSos}
              onOpenCase={(c) => {
                setActiveCase(c);
                setRoute('tracking');
              }}
              onAddContact={handleAddContact}
              onDeleteContact={handleDeleteContact}
              onFilterSafeZones={loadSafeZones}
              onUpdateMedicalProfile={handleUpdateMedicalProfile}
            />
          </motion.div>
        )}

        {route === 'self_sos' && profile && (
          <motion.div
            key="self_sos"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <SelfSosCountdownScreen
              profile={profile}
              initialGeo={liveGeo}
              onCancel={() => setRoute('home')}
              onAutoDispatch={handleAutoSelfSosDispatch}
              onTrackCase={(c) => {
                setActiveCase(c);
                setRoute('tracking');
              }}
              onReturnHome={() => setRoute('home')}
            />
          </motion.div>
        )}

        {route === 'category' && profile && (
          <motion.div
            key="category"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <CategorySelectionScreen
              sosMode={selectedSosMode}
              liveGeo={liveGeo}
              resolvedDark={resolvedDark}
              onToggleTheme={handleToggleTheme}
              onBack={() => setRoute('home')}
              onSelectCategory={handleSelectCategory}
            />
          </motion.div>
        )}

        {route === 'report' && profile && (
          <motion.div
            key="report"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <ReportEmergencyScreen
              profile={profile}
              sosMode={selectedSosMode}
              category={selectedCategory}
              liveGeo={liveGeo}
              resolvedDark={resolvedDark}
              onToggleTheme={handleToggleTheme}
              onUpdateLiveGeo={setLiveGeo}
              onBack={() => setRoute('category')}
              onSubmitSos={handleSubmitSos}
            />
          </motion.div>
        )}

        {route === 'submitted' && activeCase && (
          <motion.div
            key="submitted"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <SosSubmittedScreen
              sosCase={activeCase}
              resolvedDark={resolvedDark}
              onToggleTheme={handleToggleTheme}
              onTrackCase={() => setRoute('tracking')}
              onReturnHome={() => setRoute('home')}
            />
          </motion.div>
        )}

        {route === 'tracking' && activeCase && (
          <motion.div
            key="tracking"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <CaseTrackingScreen
              sosCase={activeCase}
              resolvedDark={resolvedDark}
              syncStatus={syncStatus}
              onToggleTheme={handleToggleTheme}
              onBackHome={() => setRoute('home')}
              onAdvanceStage={handleAdvanceCase}
              onUploadAdditionalMedia={handleUploadTrackingMedia}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {profile && (
        <ProfilePermissionsDrawer
          open={settingsOpen}
          profile={profile}
          onClose={() => setSettingsOpen(false)}
          onUpdateProfile={handleUpdateMedicalProfile}
          onToggleHaptics={handleToggleHaptics}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  );
}
