import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  LocateFixed,
  MapPin,
  Mic,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { EmergencyCategory, EmergencyMode, UserProfile } from '../types/rakshak';
import { CATEGORY_META, OFFICIAL_LOGO_PATH } from '../utils/emergencyLogic';
import { requestRealGeolocation, type LiveGeoFix } from '../utils/androidBridge';
import { triggerHaptic } from '../utils/haptics';
import { TactileButton } from './TactileButton';
import { RakshakSpinner } from './RakshakSpinner';
import { ThemeToggle } from './ThemeToggle';

export interface PendingMediaAttachment {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  mediaType: 'audio' | 'image' | 'video';
  previewUrl: string;
  durationSeconds: number;
}

interface ReportEmergencyScreenProps {
  profile: UserProfile;
  sosMode: EmergencyMode;
  category: EmergencyCategory;
  liveGeo: LiveGeoFix | null;
  resolvedDark: boolean;
  onToggleTheme: () => void;
  onUpdateLiveGeo: (fix: LiveGeoFix) => void;
  onBack: () => void;
  onSubmitSos: (payload: {
    locationAddress: string;
    latitude: number | null;
    longitude: number | null;
    accuracyMeters: number;
    description: string;
    quickTags: string[];
    attachments: PendingMediaAttachment[];
  }) => Promise<void>;
}

export const ReportEmergencyScreen: React.FC<ReportEmergencyScreenProps> = ({
  profile,
  sosMode,
  category,
  liveGeo,
  resolvedDark,
  onToggleTheme,
  onUpdateLiveGeo,
  onBack,
  onSubmitSos,
}) => {
  const meta = CATEGORY_META[category];

  const defaultAddress = liveGeo?.addressLabel || '';

  const [locationAddress, setLocationAddress] = useState(defaultAddress);
  const [editingLocation, setEditingLocation] = useState(!defaultAddress);
  const [draftAddress, setDraftAddress] = useState(defaultAddress);
  const [refreshingGps, setRefreshingGps] = useState(false);

  const [description, setDescription] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<PendingMediaAttachment[]>([]);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      attachments.forEach((a) => URL.revokeObjectURL(a.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRefreshGps = async () => {
    setRefreshingGps(true);
    triggerHaptic('tap');
    try {
      const fix = await requestRealGeolocation();
      onUpdateLiveGeo(fix);
      setLocationAddress(fix.addressLabel);
      setDraftAddress(fix.addressLabel);
      triggerHaptic('success');
    } catch {
      triggerHaptic('warning');
      setMediaNotice('GPS signal could not refresh. You can edit the address manually.');
    } finally {
      setRefreshingGps(false);
    }
  };

  const handleSaveManualLocation = () => {
    const clean = draftAddress.trim();
    if (clean.length >= 3) {
      setLocationAddress(clean);
      triggerHaptic('success');
    }
    setEditingLocation(false);
  };

  const handleToggleTag = (tag: string) => {
    triggerHaptic('selection');
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleToggleVoiceRecord = async () => {
    setMediaNotice(null);

    if (isRecording && mediaRecorderRef.current) {
      triggerHaptic('success');
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      triggerHaptic('warning');
      setMediaNotice('Microphone capture is unavailable on this browser. Type details or attach media.');
      return;
    }

    try {
      triggerHaptic('selection');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      let elapsed = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size > 0) {
          const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
          const previewUrl = URL.createObjectURL(blob);
          setAttachments((prev) => [
            ...prev,
            {
              id: `audio-${Date.now()}`,
              blob,
              fileName: `sos-voice-note-${Date.now()}.${ext}`,
              mimeType,
              mediaType: 'audio',
              previewUrl,
              durationSeconds: Math.max(1, elapsed),
            },
          ]);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordSeconds(elapsed);
      }, 1000);
    } catch {
      triggerHaptic('warning');
      setMediaNotice('Microphone access was declined. You can type details or attach gallery evidence.');
    }
  };

  const handleFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    triggerHaptic('selection');
    const additions: PendingMediaAttachment[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 15 * 1024 * 1024) {
        setMediaNotice(`${file.name} exceeds the 15 MB limit.`);
        continue;
      }
      const mediaType: PendingMediaAttachment['mediaType'] = file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
          ? 'audio'
          : 'image';
      additions.push({
        id: `file-${Date.now()}-${Math.random()}`,
        blob: file,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        mediaType,
        previewUrl: URL.createObjectURL(file),
        durationSeconds: 0,
      });
    }
    setAttachments((prev) => [...prev, ...additions]);
  };

  const removeAttachment = (id: string) => {
    triggerHaptic('tap');
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  const handleDispatch = async () => {
    setSubmitError(null);
    if (!locationAddress.trim() || locationAddress.trim().length < 3) {
      triggerHaptic('error');
      setSubmitError('Please enter or detect an incident location before submitting SOS.');
      return;
    }

    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }

    triggerHaptic('sos');
    setSubmitting(true);
    try {
      await onSubmitSos({
        locationAddress: locationAddress.trim(),
        latitude: liveGeo?.latitude ?? null,
        longitude: liveGeo?.longitude ?? null,
        accuracyMeters: liveGeo?.accuracyMeters ?? 3,
        description: description.trim(),
        quickTags: selectedTags,
        attachments,
      });
    } catch (err) {
      triggerHaptic('error');
      setSubmitError(err instanceof Error ? err.message : 'Unable to dispatch SOS.');
      setSubmitting(false);
    }
  };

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
              aria-label="Back to emergency categories"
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

      <main className="flex-1 w-full max-w-4xl mx-auto pt-20 pb-10 px-4 sm:px-6 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B6152E] dark:text-[#FB7185]">
            <span
              className="material-symbols-outlined text-[20px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              {meta.icon}
            </span>
            <span>{meta.title}</span>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span className="text-[#4A5264] dark:text-[#94A3B8] font-semibold">
              {sosMode === 'self' ? 'Self SOS' : 'Third-Person'}
            </span>
          </div>

          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#005934] dark:text-[#34D399]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#007445] dark:bg-[#10B981] animate-pulse" />
            <span>{liveGeo ? 'GPS Locked' : 'Location Ready'}</span>
          </div>
        </div>

        {submitError && (
          <div
            role="alert"
            className="px-4 py-3.5 rounded-2xl bg-[#FFE4E6] dark:bg-[#4C0519]/60 border border-[#FDA4AF] dark:border-[#9F1239] text-[#9F1239] dark:text-[#FECDD3] text-sm font-medium"
          >
            {submitError}
          </div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-[#131924] rounded-[24px] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_10px_28px_-8px_rgba(15,23,42,0.08)] p-5 sm:p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col bg-[#F1F4FA] dark:bg-[#1A2230] rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#007445] dark:text-[#34D399]" />
                <span>High Precision Auto-Detect</span>
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleRefreshGps}
                  disabled={refreshingGps}
                  title="Auto-detect incident location using GPS"
                  className="px-2.5 py-1 rounded-lg bg-[#0047A9] dark:bg-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <LocateFixed className={`w-3.5 h-3.5 ${refreshingGps ? 'animate-spin' : ''}`} />
                  <span>{refreshingGps ? 'Detecting...' : 'Detect Location'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setDraftAddress(locationAddress);
                    setEditingLocation((v) => !v);
                  }}
                  className="text-xs font-bold text-[#0047A9] dark:text-[#60A5FA] cursor-pointer"
                >
                  {editingLocation ? 'Cancel' : 'Edit Location'}
                </button>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#D9E2FF] dark:bg-[#1E3A8A]/50 flex items-center justify-center text-[#0047A9] dark:text-[#93C5FD] shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#555E70] dark:text-[#94A3B8]">
                  Incident Address (Where help is needed)
                </span>
                <p className="text-base font-bold text-[#141923] dark:text-white leading-snug mt-0.5">
                  {locationAddress || 'No incident location set yet'}
                </p>
                <p className="text-xs font-mono text-[#555E70] dark:text-[#94A3B8] mt-0.5 tabular-nums">
                  {liveGeo
                    ? `Accuracy ~${liveGeo.accuracyMeters}m · ${liveGeo.latitude.toFixed(4)}° N, ${liveGeo.longitude.toFixed(4)}° E`
                    : 'Click Detect Location or enter the incident address below'}
                </p>
              </div>
            </div>

            {editingLocation && (
              <div className="mt-3.5 pt-3.5 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  aria-label="Update address or landmark"
                  value={draftAddress}
                  onChange={(e) => setDraftAddress(e.target.value)}
                  placeholder="e.g. Near Metro Gate 2, Ring Road"
                  className="flex-1 h-12 px-4 rounded-xl bg-white dark:bg-[#111722] text-sm outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                />
                <TactileButton
                  onClick={handleSaveManualLocation}
                  className="h-12 px-5 rounded-xl bg-[#0B5ED7] dark:bg-[#2563EB] text-white text-sm font-bold"
                >
                  Save
                </TactileButton>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center justify-between gap-3 bg-[#EEF2FF] dark:bg-[#1E293B] rounded-2xl p-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isRecording
                      ? 'bg-[#D93343] text-white animate-pulse'
                      : 'bg-white dark:bg-[#0F172A] text-[#0047A9] dark:text-[#60A5FA]'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#141923] dark:text-white truncate">
                    {isRecording ? `Recording Audio · ${recordSeconds}s` : 'Voice SOS Note'}
                  </p>
                  <p className="text-[11px] text-[#4A5264] dark:text-[#94A3B8] truncate">
                    {isRecording ? 'Tap stop to attach audio' : 'Saved to cloud evidence storage'}
                  </p>
                </div>
              </div>
              <TactileButton
                onClick={handleToggleVoiceRecord}
                haptic={isRecording ? 'success' : 'selection'}
                aria-label={isRecording ? 'Stop voice recording' : 'Start voice recording'}
                className={`h-10 px-3.5 rounded-xl text-xs font-bold shrink-0 ${
                  isRecording
                    ? 'bg-[#D93343] text-white'
                    : 'bg-[#0B5ED7] dark:bg-[#2563EB] text-white'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop</span>
                  </>
                ) : (
                  <span>Record</span>
                )}
              </TactileButton>
            </div>

            <div className="flex items-center justify-between gap-2 bg-[#F1F4FA] dark:bg-[#1A2230] rounded-2xl p-3.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#141923] dark:text-white">
                  Photo / Video Evidence
                </p>
                <p className="text-[11px] text-[#4A5264] dark:text-[#94A3B8]">
                  Camera or photo gallery
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*,video/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*,video/*,audio/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    cameraInputRef.current?.click();
                  }}
                  aria-label="Capture photo with camera"
                  className="w-10 h-10 rounded-xl bg-white dark:bg-[#111722] text-[#0047A9] dark:text-[#60A5FA] flex items-center justify-center shadow-xs cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    galleryInputRef.current?.click();
                  }}
                  aria-label="Choose from gallery photos and videos"
                  className="w-10 h-10 rounded-xl bg-white dark:bg-[#111722] text-[#0047A9] dark:text-[#60A5FA] flex items-center justify-center shadow-xs cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {mediaNotice && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FEF3C7] dark:bg-[#451A03]/60 text-[#92400E] dark:text-[#FDE68A] text-xs font-medium">
              <span>{mediaNotice}</span>
              <button
                type="button"
                aria-label="Dismiss notice"
                onClick={() => setMediaNotice(null)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#555E70] dark:text-[#94A3B8]">
                Queued Evidence ({attachments.length})
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.06] dark:border-white/[0.08]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {att.mediaType === 'image' ? (
                        <img
                          src={att.previewUrl}
                          alt={att.fileName}
                          className="w-11 h-11 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-[#D9E2FF] dark:bg-[#1E3A8A]/50 text-[#0047A9] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                          <Mic className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">{att.fileName}</p>
                        {att.mediaType === 'audio' ? (
                          <audio src={att.previewUrl} controls className="h-7 w-full mt-1" />
                        ) : (
                          <p className="text-[11px] text-[#555E70] dark:text-[#94A3B8] capitalize">
                            {att.mediaType} ready for upload
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      aria-label={`Remove ${att.fileName}`}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-[#B6152E] dark:text-[#FB7185] hover:bg-[#FFE4E6] dark:hover:bg-[#4C0519]/40 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="emergency-detail" className="text-base font-bold">
                What happened?
              </label>
              <span className="text-xs text-[#555E70] dark:text-[#94A3B8]">Optional if urgent</span>
            </div>
            <textarea
              id="emergency-detail"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe briefly (e.g. fallen, bleeding, unconscious)..."
              className="w-full p-4 rounded-2xl bg-[#F1F4FA] dark:bg-[#1A2230] text-base text-[#141923] dark:text-white placeholder:text-[#737785] dark:placeholder:text-[#64748B] border border-transparent focus:border-[#0B5ED7] dark:focus:border-[#60A5FA] focus:bg-white dark:focus:bg-[#111722] outline-none transition-all resize-none"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#555E70] dark:text-[#94A3B8]">
              One-Tap Quick Tags
            </span>
            <div className="flex flex-wrap gap-2">
              {meta.quickTags.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleToggleTag(tag)}
                    className={`h-10 px-4 rounded-xl text-sm font-semibold transition-all active:scale-95 cursor-pointer ${
                      active
                        ? 'bg-[#B6152E] text-white shadow-xs'
                        : 'bg-[#ECEEF4] dark:bg-[#1C2434] text-[#191C1F] dark:text-[#E2E8F0] hover:bg-[#E1E4EE] dark:hover:bg-[#263146]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>

        <div className="flex flex-col gap-2.5 pt-1">
          <TactileButton
            id="sos-button"
            onClick={handleDispatch}
            haptic="sos"
            disabled={submitting}
            className="w-full min-h-[64px] bg-[#B6152E] hover:bg-[#991126] dark:bg-[#E11D48] dark:hover:bg-[#BE123C] text-white rounded-2xl text-xl font-extrabold tracking-wide shadow-[0_12px_28px_-6px_rgba(182,21,46,0.48)]"
          >
            {submitting ? (
              <>
                <RakshakSpinner size="sm" tone="urgent" />
                <span>DISPATCHING SOS...</span>
              </>
            ) : (
              <>
                <span
                  className="material-symbols-outlined text-[30px]"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  sos
                </span>
                <span>SUBMIT SOS</span>
              </>
            )}
          </TactileButton>

          <div className="flex items-center justify-center gap-1.5 text-xs text-[#4A5264] dark:text-[#94A3B8]">
            <CheckCircle2 className="w-4 h-4 text-[#007445] dark:text-[#34D399]" />
            <span>Dispatches immediately to nearest emergency unit &amp; Trusted Circle</span>
          </div>
        </div>
      </main>
    </div>
  );
};
