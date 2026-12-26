import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearActiveSession,
  getActiveSession,
  saveActiveSession,
  saveActivity,
} from '../db/novaDb';
import type {
  ActiveSessionDraft,
  ActivityMode,
  ActivityRecord,
  AppSettings,
  GpsPoint,
  GpsSignalStatus,
  KmSplit,
  StepSensorStatus,
} from '../types/nova';
import {
  computeCrossedSplits,
  estimateCalories,
  shouldAcceptGpsSegment,
  speakKmAnnouncement,
} from '../utils/metrics';
import { StepTracker } from '../services/stepTracker';

export type SessionPhase = 'idle' | 'running' | 'paused';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export function useWorkoutTracker({
  settings,
  onActivitySaved,
}: {
  settings: AppSettings;
  onActivitySaved: (record: ActivityRecord) => void;
}) {
  const [mode, setMode] = useState<ActivityMode>('run');
  const [phase, setPhase] = useState<SessionPhase>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [steps, setSteps] = useState(0);
  const [route, setRoute] = useState<GpsPoint[]>([]);
  const [splits, setSplits] = useState<KmSplit[]>([]);
  const [gpsStatus, setGpsStatus] = useState<GpsSignalStatus>('idle');
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | null>(null);
  const [gpsRejectedPoints, setGpsRejectedPoints] = useState(0);
  const [lastGpsError, setLastGpsError] = useState<string | null>(null);
  const [stepStatus, setStepStatus] = useState<StepSensorStatus>('idle');
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [recoveryDraft, setRecoveryDraft] = useState<ActiveSessionDraft | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const timerIdRef = useRef<number | null>(null);
  const stepTrackerRef = useRef<StepTracker | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(0);

  // Mutable refs for real-time callback accuracy
  const modeRef = useRef<ActivityMode>(mode);
  const phaseRef = useRef<SessionPhase>(phase);
  const elapsedRef = useRef(0);
  const distanceRef = useRef(0);
  const maxSpeedRef = useRef(0);
  const stepsRef = useRef(0);
  const routeRef = useRef<GpsPoint[]>([]);
  const splitsRef = useRef<KmSplit[]>([]);
  const lastSplitKmRef = useRef(0);
  const lastSplitElapsedRef = useRef(0);
  const rejectedRef = useRef(0);
  const accuracySumRef = useRef(0);
  const accuracyCountRef = useRef(0);
  const settingsRef = useRef(settings);
  const lastFixTimeRef = useRef<number>(0);
  const gpsStatusRef = useRef<GpsSignalStatus>('idle');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    gpsStatusRef.current = gpsStatus;
  }, [gpsStatus]);

  // Check for interrupted session draft on boot
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const draft = await getActiveSession();
        if (mounted && draft && (draft.elapsedSec > 5 || draft.distanceKm > 0.01 || draft.steps > 5)) {
          setRecoveryDraft(draft);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const persistDraft = useCallback(() => {
    if (!sessionIdRef.current || phaseRef.current === 'idle') return;
    const draft: ActiveSessionDraft = {
      id: sessionIdRef.current,
      mode: modeRef.current,
      status: phaseRef.current === 'paused' ? 'paused' : 'running',
      startedAt: startedAtRef.current,
      lastUpdatedAt: Date.now(),
      elapsedSec: elapsedRef.current,
      distanceKm: distanceRef.current,
      maxSpeedKmh: maxSpeedRef.current,
      steps: stepsRef.current,
      route: routeRef.current,
      splits: splitsRef.current,
      lastSplitKm: lastSplitKmRef.current,
      lastSplitElapsedSec: lastSplitElapsedRef.current,
      gpsRejectedPoints: rejectedRef.current,
      accuracySum: accuracySumRef.current,
      accuracyCount: accuracyCountRef.current,
    };
    void saveActiveSession(draft).catch(() => {});
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    try {
      const nav = navigator as unknown as {
        wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      wakeLockRef.current = await nav.wakeLock.request('screen');
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    try {
      await wakeLockRef.current?.release();
    } catch {
      // ignore
    }
    wakeLockRef.current = null;
    setWakeLockActive(false);
  }, []);

  // Re-acquire WakeLock when returning to foreground during an active workout
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && phaseRef.current === 'running') {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [acquireWakeLock]);

  const stopHardware = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (timerIdRef.current !== null) {
      window.clearInterval(timerIdRef.current);
      timerIdRef.current = null;
    }
    stepTrackerRef.current?.stop();
    void releaseWakeLock();
  }, [releaseWakeLock]);

  const handlePosition = useCallback(
    (pos: GeolocationPosition) => {
      if (phaseRef.current !== 'running') return;
      const coords = pos.coords;
      const accuracy = coords.accuracy;
      setGpsAccuracyM(Math.round(accuracy));
      setLastGpsError(null);
      lastFixTimeRef.current = Date.now();

      if (accuracy <= 15) setGpsStatus('good');
      else if (accuracy <= settingsRef.current.gpsMaxAccuracyM) setGpsStatus('fair');
      else setGpsStatus('weak');

      const point: GpsPoint = {
        lat: coords.latitude,
        lng: coords.longitude,
        accuracy,
        timestamp: pos.timestamp || Date.now(),
        speed: coords.speed,
        altitude: coords.altitude,
      };

      const prev = routeRef.current.length > 0 ? routeRef.current[routeRef.current.length - 1] : null;
      const check = shouldAcceptGpsSegment(
        prev,
        point,
        modeRef.current,
        settingsRef.current.gpsMaxAccuracyM
      );

      if (!check.accepted) {
        if (check.reason === 'spike' || check.reason === 'low_accuracy') {
          rejectedRef.current += 1;
          setGpsRejectedPoints(rejectedRef.current);
        }
        return;
      }

      accuracySumRef.current += accuracy;
      accuracyCountRef.current += 1;

      routeRef.current = [...routeRef.current, point];
      setRoute(routeRef.current);

      if (check.deltaMeters > 0) {
        distanceRef.current += check.deltaMeters / 1000;
        setDistanceKm(distanceRef.current);

        // Prefer native GPS doppler speed when reliable, else filtered segment speed
        const instKmh =
          typeof coords.speed === 'number' && coords.speed >= 0 && coords.speed < 15
            ? coords.speed * 3.6
            : check.speedMs * 3.6;
        setCurrentSpeedKmh(instKmh);
        if (instKmh > maxSpeedRef.current) {
          maxSpeedRef.current = instKmh;
          setMaxSpeedKmh(instKmh);
        }

        // Generate ALL crossed KM splits (handles jumping > 1 KM in a single GPS update)
        const crossedSplits = computeCrossedSplits(
          lastSplitKmRef.current,
          lastSplitElapsedRef.current,
          distanceRef.current,
          elapsedRef.current,
          Date.now()
        );
        if (crossedSplits.length > 0) {
          splitsRef.current = [...splitsRef.current, ...crossedSplits];
          setSplits(splitsRef.current);
          const latest = crossedSplits[crossedSplits.length - 1];
          lastSplitKmRef.current = latest.km;
          lastSplitElapsedRef.current = elapsedRef.current;
          persistDraft();

          if (settingsRef.current.voiceCoachEnabled) {
            speakKmAnnouncement(latest.km, latest.paceSecPerKm, settingsRef.current.language);
          }
        }
      }
    },
    [persistDraft]
  );

  const handlePositionError = useCallback((err: GeolocationPositionError) => {
    const isAr = settingsRef.current.language === 'ar';
    if (err.code === err.PERMISSION_DENIED) {
      setGpsStatus('denied');
      setLastGpsError(
        isAr
          ? 'يرجى السماح بإذن الموقع لتسجيل المسافة والمسار الفعلي على الخريطة.'
          : 'Please allow location access to record your real distance and route map.'
      );
    } else if (err.code === err.POSITION_UNAVAILABLE) {
      setGpsStatus('lost');
      setLastGpsError(
        isAr
          ? 'تعذر تحديد الموقع حالياً. تأكد من تفعيل GPS وانتقل لمكان مفتوح.'
          : 'Unable to determine your location right now. Check GPS and move to an open area.'
      );
    } else {
      setGpsStatus('weak');
      setLastGpsError(
        isAr
          ? 'إشارة الموقع ضعيفة مؤقتاً، جاري إعادة المحاولة تلقائياً.'
          : 'Location signal is temporarily weak. Retrying automatically.'
      );
    }
  }, []);

  const startHardware = useCallback(async () => {
    // 1. Timer + signal watchdog + crash-recovery autosave
    if (timerIdRef.current !== null) window.clearInterval(timerIdRef.current);
    timerIdRef.current = window.setInterval(() => {
      if (phaseRef.current !== 'running') return;
      elapsedRef.current += 1;
      setElapsedSec(elapsedRef.current);

      // Signal loss watchdog if > 15s since last fix
      if (
        lastFixTimeRef.current > 0 &&
        Date.now() - lastFixTimeRef.current > 15000 &&
        gpsStatusRef.current !== 'denied' &&
        gpsStatusRef.current !== 'unavailable'
      ) {
        setGpsStatus('lost');
        setCurrentSpeedKmh(0);
      }

      if (elapsedRef.current % 3 === 0) {
        persistDraft();
      }
    }, 1000);

    // 2. Real Geolocation GPS watch
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
    } else {
      setGpsStatus('searching');
      lastFixTimeRef.current = Date.now();
      watchIdRef.current = navigator.geolocation.watchPosition(
        handlePosition,
        handlePositionError,
        {
          enableHighAccuracy: true,
          maximumAge: 1000,
          timeout: 15000,
        }
      );
    }

    // 3. Real Step Motion Sensor
    if (!stepTrackerRef.current) {
      stepTrackerRef.current = new StepTracker(
        (count) => {
          stepsRef.current = count;
          setSteps(count);
        },
        (st) => setStepStatus(st)
      );
    }
    if (StepTracker.requiresExplicitPermission()) {
      const perm = await stepTrackerRef.current.requestPermission();
      if (perm === 'denied' || perm === 'unavailable') {
        setStepStatus(perm);
      } else {
        stepTrackerRef.current.start(stepsRef.current);
      }
    } else {
      stepTrackerRef.current.start(stepsRef.current);
    }

    // 4. Wake Lock
    void acquireWakeLock();
  }, [acquireWakeLock, handlePosition, handlePositionError, persistDraft]);

  const startSession = useCallback(
    async (targetMode?: ActivityMode) => {
      const activeMode = targetMode ?? modeRef.current;
      setMode(activeMode);
      modeRef.current = activeMode;
      setRecoveryDraft(null);

      sessionIdRef.current = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      startedAtRef.current = Date.now();
      elapsedRef.current = 0;
      distanceRef.current = 0;
      maxSpeedRef.current = 0;
      stepsRef.current = 0;
      routeRef.current = [];
      splitsRef.current = [];
      lastSplitKmRef.current = 0;
      lastSplitElapsedRef.current = 0;
      rejectedRef.current = 0;
      accuracySumRef.current = 0;
      accuracyCountRef.current = 0;

      setElapsedSec(0);
      setDistanceKm(0);
      setCurrentSpeedKmh(0);
      setMaxSpeedKmh(0);
      setSteps(0);
      setRoute([]);
      setSplits([]);
      setGpsAccuracyM(null);
      setGpsRejectedPoints(0);
      setLastGpsError(null);
      setPhase('running');
      phaseRef.current = 'running';

      await startHardware();
      persistDraft();
    },
    [persistDraft, startHardware]
  );

  const pauseSession = useCallback(() => {
    phaseRef.current = 'paused';
    setPhase('paused');
    setCurrentSpeedKmh(0);
    stepTrackerRef.current?.pause();
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    void releaseWakeLock();
    persistDraft();
  }, [persistDraft, releaseWakeLock]);

  const resumeSession = useCallback(async () => {
    phaseRef.current = 'running';
    setPhase('running');
    await startHardware();
    persistDraft();
  }, [persistDraft, startHardware]);

  const restoreRecoveryDraft = useCallback(async () => {
    if (!recoveryDraft) return;
    sessionIdRef.current = recoveryDraft.id;
    startedAtRef.current = recoveryDraft.startedAt;
    modeRef.current = recoveryDraft.mode;
    elapsedRef.current = recoveryDraft.elapsedSec;
    distanceRef.current = recoveryDraft.distanceKm;
    maxSpeedRef.current = recoveryDraft.maxSpeedKmh;
    stepsRef.current = recoveryDraft.steps;
    routeRef.current = recoveryDraft.route;
    splitsRef.current = recoveryDraft.splits;
    lastSplitKmRef.current = recoveryDraft.lastSplitKm;
    lastSplitElapsedRef.current = recoveryDraft.lastSplitElapsedSec;
    rejectedRef.current = recoveryDraft.gpsRejectedPoints;
    accuracySumRef.current = recoveryDraft.accuracySum;
    accuracyCountRef.current = recoveryDraft.accuracyCount;

    setMode(recoveryDraft.mode);
    setElapsedSec(recoveryDraft.elapsedSec);
    setDistanceKm(recoveryDraft.distanceKm);
    setMaxSpeedKmh(recoveryDraft.maxSpeedKmh);
    setSteps(recoveryDraft.steps);
    setRoute(recoveryDraft.route);
    setSplits(recoveryDraft.splits);
    setGpsRejectedPoints(recoveryDraft.gpsRejectedPoints);
    setRecoveryDraft(null);
    setPhase('paused');
    phaseRef.current = 'paused';
  }, [recoveryDraft]);

  const discardRecoveryDraft = useCallback(async () => {
    setRecoveryDraft(null);
    await clearActiveSession();
  }, []);

  const finishAndSave = useCallback(async (): Promise<ActivityRecord | null> => {
    stopHardware();
    const dur = elapsedRef.current;
    const dist = distanceRef.current;
    const avgSpeed = dur > 0 ? dist / (dur / 3600) : 0;
    const avgPace = dist >= 0.05 ? dur / dist : null;
    const bestSplitPace = splitsRef.current.reduce<number | null>(
      (best, s) => (best === null || s.paceSecPerKm < best ? s.paceSecPerKm : best),
      null
    );
    const calories = estimateCalories(
      modeRef.current,
      dur,
      dist,
      settingsRef.current.profile.weightKg
    );

    const record: ActivityRecord = {
      id: sessionIdRef.current ?? `act-${Date.now()}`,
      mode: modeRef.current,
      title:
        modeRef.current === 'run'
          ? settingsRef.current.language === 'ar'
            ? 'جولة جري'
            : 'Run Session'
          : settingsRef.current.language === 'ar'
          ? 'جولة مشي'
          : 'Walk Session',
      startedAt: startedAtRef.current || Date.now() - dur * 1000,
      endedAt: Date.now(),
      durationSec: dur,
      distanceKm: Number(dist.toFixed(4)),
      avgSpeedKmh: Number(avgSpeed.toFixed(2)),
      maxSpeedKmh: Number(maxSpeedRef.current.toFixed(2)),
      avgPaceSecPerKm: avgPace ? Math.round(avgPace) : null,
      bestPaceSecPerKm: bestSplitPace,
      steps: stepsRef.current,
      calories,
      route: routeRef.current,
      splits: splitsRef.current,
      stepSource: StepTracker.isSupported() ? 'device_motion' : 'unavailable',
      gpsRejectedPoints: rejectedRef.current,
      avgGpsAccuracyM:
        accuracyCountRef.current > 0
          ? Math.round(accuracySumRef.current / accuracyCountRef.current)
          : null,
    };

    await saveActivity(record);
    await clearActiveSession();

    // Reset state
    sessionIdRef.current = null;
    phaseRef.current = 'idle';
    setPhase('idle');
    setGpsStatus('idle');
    setCurrentSpeedKmh(0);
    onActivitySaved(record);
    return record;
  }, [onActivitySaved, stopHardware]);

  const discardCurrent = useCallback(async () => {
    stopHardware();
    await clearActiveSession();
    sessionIdRef.current = null;
    phaseRef.current = 'idle';
    setPhase('idle');
    setElapsedSec(0);
    setDistanceKm(0);
    setCurrentSpeedKmh(0);
    setMaxSpeedKmh(0);
    setSteps(0);
    setRoute([]);
    setSplits([]);
    setGpsStatus('idle');
    setGpsAccuracyM(null);
    setGpsRejectedPoints(0);
  }, [stopHardware]);

  // Cleanup hardware on unmount
  useEffect(() => {
    return () => {
      stopHardware();
    };
  }, [stopHardware]);

  const avgSpeedKmh = elapsedSec > 0 ? distanceKm / (elapsedSec / 3600) : 0;
  const avgPaceSecPerKm = distanceKm >= 0.05 ? elapsedSec / distanceKm : null;
  const bestPaceSecPerKm = splits.reduce<number | null>(
    (best, s) => (best === null || s.paceSecPerKm < best ? s.paceSecPerKm : best),
    null
  );
  const calories = estimateCalories(mode, elapsedSec, distanceKm, settings.profile.weightKg);

  return {
    mode,
    setMode,
    phase,
    elapsedSec,
    distanceKm,
    currentSpeedKmh,
    avgSpeedKmh,
    maxSpeedKmh,
    avgPaceSecPerKm,
    bestPaceSecPerKm,
    steps,
    calories,
    route,
    splits,
    gpsStatus,
    gpsAccuracyM,
    gpsRejectedPoints,
    lastGpsError,
    stepStatus,
    wakeLockActive,
    recoveryDraft,
    startSession,
    pauseSession,
    resumeSession,
    finishAndSave,
    discardCurrent,
    restoreRecoveryDraft,
    discardRecoveryDraft,
  };
}
