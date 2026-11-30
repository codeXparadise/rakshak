import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { SosCase, UserProfile } from '../types/rakshak';
import type { LiveGeoFix } from '../utils/androidBridge';
import { triggerHaptic } from '../utils/haptics';

interface SelfSosCountdownScreenProps {
  profile: UserProfile;
  initialGeo: LiveGeoFix | null;
  onCancel: () => void;
  onAutoDispatch: (payload: {
    locationAddress: string;
    latitude: number | null;
    longitude: number | null;
    accuracyMeters: number;
    description: string;
    audioBlob: Blob | null;
  }) => Promise<SosCase>;
  onTrackCase: (sosCase: SosCase) => void;
  onReturnHome: () => void;
}

export const SelfSosCountdownScreen: React.FC<SelfSosCountdownScreenProps> = ({
  profile,
  initialGeo,
  onCancel,
  onAutoDispatch,
  onTrackCase,
  onReturnHome,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [isGreenState, setIsGreenState] = useState(false);
  const [dispatchedCase, setDispatchedCase] = useState<SosCase | null>(null);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const cancelledRef = useRef(false);
  const dispatchedRef = useRef(false);
  const intervalRef = useRef<number | null>(null);
  const liveGeoRef = useRef<LiveGeoFix | null>(initialGeo);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const executeDispatch = async (reasonLabel: string) => {
    if (dispatchedRef.current || cancelledRef.current) return;
    dispatchedRef.current = true;
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    setIsGreenState(true);
    triggerHaptic('sos');
    const audioBlob = await stopRecorder();
    if (cancelledRef.current) return;

    const geo = liveGeoRef.current;
    const lat = geo?.latitude ?? null;
    const lon = geo?.longitude ?? null;
    const acc = geo?.accuracyMeters ?? 25;
    const addressLabel =
      geo?.addressLabel ||
      (lat !== null && lon !== null ? `${lat.toFixed(5)}, ${lon.toFixed(5)}` : 'Current GPS Location');

    const mapsLink =
      lat !== null && lon !== null ? `https://maps.google.com/?q=${lat},${lon}` : '';
    const liveLink =
      lat !== null && lon !== null
        ? `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
        : '';

    const parts = [
      `${reasonLabel}.`,
      `Patient: ${profile.fullName} (${profile.phone}).`,
      `Blood Group: ${profile.bloodGroup || 'Unknown'}.`,
    ];
    if (profile.allergies?.trim()) parts.push(`Allergies: ${profile.allergies.trim()}.`);
    if (profile.medications?.trim()) parts.push(`Meds: ${profile.medications.trim()}.`);
    if (profile.medicalConditions?.trim())
      parts.push(`Conditions: ${profile.medicalConditions.trim()}.`);
    if (profile.organDonor) parts.push('Organ Donor: Yes.');
    if (profile.emergencyNotes?.trim()) parts.push(`Notes: ${profile.emergencyNotes.trim()}.`);
    if (lat !== null && lon !== null) {
      parts.push(`Coordinates: ${lat}, ${lon} (±${acc}m).`);
      parts.push(`Google Maps: ${mapsLink} | Live Location: ${liveLink}`);
    }

    try {
      const created = await onAutoDispatch({
        locationAddress: addressLabel,
        latitude: lat,
        longitude: lon,
        accuracyMeters: acc,
        description: parts.join(' '),
        audioBlob,
      });
      setDispatchedCase(created);
    } catch (err) {
      setDispatchError(err instanceof Error ? err.message : 'Failed to dispatch SOS.');
    }
  };

  const stopRecorder = async (): Promise<Blob | null> => {
    const recorder = recorderRef.current;
    const stream = streamRef.current;
    recorderRef.current = null;
    streamRef.current = null;

    if (!recorder || recorder.state === 'inactive') {
      stream?.getTracks().forEach((t) => t.stop());
      return chunksRef.current.length > 0
        ? new Blob(chunksRef.current, { type: 'audio/webm' })
        : null;
    }

    return new Promise((resolve) => {
      recorder.onstop = () => {
        stream?.getTracks().forEach((t) => t.stop());
        const blob =
          chunksRef.current.length > 0
            ? new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
            : null;
        resolve(blob);
      };
      try {
        recorder.stop();
      } catch {
        stream?.getTracks().forEach((t) => t.stop());
        resolve(null);
      }
    });
  };

  useEffect(() => {
    cancelledRef.current = false;

    // 1. Acquire fresh GPS fix in background
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          liveGeoRef.current = {
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: Math.round(pos.coords.accuracy || 25),
            addressLabel:
              initialGeo?.addressLabel ||
              `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`,
            source: 'gps',
          };
        },
        () => {
          // Keep initialGeo fallback
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
      );
    }

    // 2. Silently start 10s ambient audio capture if permitted
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          if (cancelledRef.current) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          chunksRef.current = [];
          const recorder = new MediaRecorder(stream);
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              chunksRef.current.push(ev.data);
            }
          };
          recorder.start(500);
          recorderRef.current = recorder;
        })
        .catch(() => {
          // Audio permission denied or unavailable; proceed without audio
        });
    }

    // 3. 10-second countdown
    let remaining = 10;
    const interval = window.setInterval(() => {
      if (cancelledRef.current || dispatchedRef.current) {
        window.clearInterval(interval);
        return;
      }
      remaining -= 1;
      setSecondsLeft(Math.max(0, remaining));

      if (remaining <= 0) {
        void executeDispatch('AUTO SELF SOS (Unresponsive after 10s)');
      }
    }, 1000);
    intervalRef.current = interval;

    return () => {
      cancelledRef.current = true;
      window.clearInterval(interval);
      void stopRecorder();
    };
  }, []);

  const handleCancelClick = async () => {
    cancelledRef.current = true;
    triggerHaptic('tap');
    await stopRecorder();
    onCancel();
  };

  return (
    <div
      className={`min-h-dvh w-full text-white flex flex-col justify-between px-6 py-10 transition-colors duration-300 ${
        isGreenState ? 'bg-[#047857]' : 'bg-[#B91C1C]'
      }`}
    >
      <div className="h-4" />

      {!isGreenState ? (
        <div className="flex flex-col items-center text-center gap-6 max-w-md mx-auto w-full">
          <span className="text-xs font-bold tracking-[0.18em] uppercase text-white/85">
            SELF SOS
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
            Are you sure you want Self SOS?
          </h1>
          <div className="w-40 h-40 rounded-full bg-white/18 flex items-center justify-center shadow-inner">
            <span className="text-6xl sm:text-7xl font-extrabold tabular-nums">
              {secondsLeft}
            </span>
          </div>
          <p className="text-sm text-white/80">
            Auto-dispatching with live GPS &amp; medical ID when timer reaches 0.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center gap-5 max-w-md mx-auto w-full">
          <div className="w-28 h-28 rounded-full bg-white/20 flex items-center justify-center">
            <Check className="w-16 h-16 text-white" strokeWidth={2.8} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Help is arriving soon!</h1>
          <p className="text-sm sm:text-base text-white/90 leading-relaxed">
            Emergency responders and your Trusted Circle have been notified with your live location.
          </p>

          <div className="w-full rounded-[18px] bg-white/16 p-5 flex flex-col items-center gap-1.5">
            <span className="text-[11px] font-bold tracking-widest uppercase text-white/80">
              TRACKING ID
            </span>
            <span className="text-2xl font-mono font-extrabold tracking-wide">
              {dispatchedCase?.caseCode || (dispatchError ? 'RETRY NEEDED' : 'Assigning...')}
            </span>
            {dispatchedCase ? (
              <span className="text-xs text-white/90">
                {dispatchedCase.responderUnit} · ETA {dispatchedCase.etaMinutes} min
              </span>
            ) : dispatchError ? (
              <span className="text-xs text-red-100">{dispatchError}</span>
            ) : null}
          </div>
        </div>
      )}

      <div className="max-w-md mx-auto w-full flex flex-col gap-2.5">
        {!isGreenState ? (
          <>
            <button
              type="button"
              onClick={() => void executeDispatch('CONFIRMED SELF SOS (Immediate Accept)')}
              className="w-full h-14 rounded-[18px] bg-white text-[#B91C1C] text-base font-extrabold tracking-wide shadow-lg hover:bg-white/95 active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5" strokeWidth={2.8} />
              <span>ACCEPT &amp; DISPATCH NOW</span>
            </button>
            <button
              type="button"
              onClick={handleCancelClick}
              className="w-full h-13 rounded-[18px] bg-white/15 border border-white/40 text-white text-sm font-bold tracking-wide hover:bg-white/25 active:scale-[0.99] transition-all cursor-pointer"
            >
              CANCEL
            </button>
          </>
        ) : (
          <>
            {dispatchedCase && (
              <button
                type="button"
                onClick={() => onTrackCase(dispatchedCase)}
                className="w-full h-14 rounded-2xl bg-white text-[#047857] text-base font-extrabold shadow-lg hover:bg-white/95 active:scale-[0.99] transition-all cursor-pointer"
              >
                Track Live Case
              </button>
            )}
            <button
              type="button"
              onClick={onReturnHome}
              className="w-full h-12 rounded-2xl text-white font-bold text-sm hover:bg-white/10 transition-colors cursor-pointer"
            >
              Return to Rakshak Hub
            </button>
          </>
        )}
      </div>
    </div>
  );
};
