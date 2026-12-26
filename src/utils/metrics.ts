import type { ActivityMode, ActivityRecord, GpsPoint, KmSplit, Language } from '../types/nova';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Calculates distance in meters between two GPS coordinates using Haversine formula.
 */
export function haversineMeters(a: Pick<GpsPoint, 'lat' | 'lng'>, b: Pick<GpsPoint, 'lat' | 'lng'>): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Filters GPS noise and impossible jumps.
 */
export function shouldAcceptGpsSegment(
  prev: GpsPoint | null,
  next: GpsPoint,
  mode: ActivityMode,
  maxAccuracyM: number
): { accepted: boolean; deltaMeters: number; speedMs: number; reason?: string } {
  if (!Number.isFinite(next.lat) || !Number.isFinite(next.lng)) {
    return { accepted: false, deltaMeters: 0, speedMs: 0, reason: 'invalid_coords' };
  }
  if (!Number.isFinite(next.accuracy) || next.accuracy <= 0 || next.accuracy > maxAccuracyM) {
    return { accepted: false, deltaMeters: 0, speedMs: 0, reason: 'low_accuracy' };
  }
  if (!prev) {
    return { accepted: true, deltaMeters: 0, speedMs: 0 };
  }

  const dtSec = (next.timestamp - prev.timestamp) / 1000;
  if (!Number.isFinite(dtSec) || dtSec <= 0.3) {
    return { accepted: false, deltaMeters: 0, speedMs: 0, reason: 'too_frequent' };
  }

  const deltaMeters = haversineMeters(prev, next);
  const minMoveMeters = Math.max(2.5, Math.min(8, next.accuracy * 0.25));
  if (deltaMeters < minMoveMeters) {
    return { accepted: false, deltaMeters: 0, speedMs: 0, reason: 'jitter' };
  }

  const speedMs = deltaMeters / dtSec;
  // Max plausible human speed limits to drop GPS teleportation jumps
  const maxSpeedMs = mode === 'walk' ? 4.8 : 12.5; // ~17.3 km/h walk, 45 km/h sprint ceiling
  if (speedMs > maxSpeedMs) {
    return { accepted: false, deltaMeters: 0, speedMs, reason: 'spike' };
  }

  return { accepted: true, deltaMeters, speedMs };
}

/**
 * Generates one KmSplit entry for every whole kilometer crossed between
 * lastSplitKm and Math.floor(newDistanceKm). Handles multi-KM jumps accurately
 * by distributing the elapsed duration evenly across crossed splits so the sum
 * matches the total elapsed delta for that jump.
 */
export function computeCrossedSplits(
  lastSplitKm: number,
  lastSplitElapsedSec: number,
  newDistanceKm: number,
  currentElapsedSec: number,
  completedAtMs: number
): KmSplit[] {
  if (!Number.isFinite(newDistanceKm) || newDistanceKm <= 0) return [];
  const safeLastKm = Number.isFinite(lastSplitKm) && lastSplitKm >= 0 ? Math.floor(lastSplitKm) : 0;
  const completedWholeKm = Math.floor(newDistanceKm);
  if (completedWholeKm <= safeLastKm) return [];

  const safeLastElapsed =
    Number.isFinite(lastSplitElapsedSec) && lastSplitElapsedSec >= 0 ? Math.floor(lastSplitElapsedSec) : 0;
  const safeCurrentElapsed =
    Number.isFinite(currentElapsedSec) && currentElapsedSec >= 0 ? Math.floor(currentElapsedSec) : 0;

  const count = completedWholeKm - safeLastKm;
  const totalSplitDur = Math.max(count, safeCurrentElapsed - safeLastElapsed);
  const basePerKm = Math.floor(totalSplitDur / count);
  const remainder = totalSplitDur % count;

  const splits: KmSplit[] = [];
  for (let step = 1; step <= count; step++) {
    const kmNumber = safeLastKm + step;
    const dur = Math.max(1, basePerKm + (step <= remainder ? 1 : 0));
    const speedKmh = 3600 / dur;
    splits.push({
      km: kmNumber,
      durationSec: dur,
      paceSecPerKm: dur,
      avgSpeedKmh: speedKmh,
      completedAt: completedAtMs,
    });
  }
  return splits;
}

/**
 * Estimates calories using METs and optional user weight.
 * Defaults to 70kg only for formula calculation when weight isn't set.
 */
export function estimateCalories(
  mode: ActivityMode,
  durationSec: number,
  distanceKm: number,
  weightKg: number | null
): number {
  const weight = weightKg && weightKg > 25 && weightKg < 250 ? weightKg : 70;
  const hours = durationSec / 3600;
  if (hours <= 0 && distanceKm <= 0) return 0;
  const avgSpeedKmh = hours > 0 ? distanceKm / hours : 0;

  let met = mode === 'walk' ? 3.5 : 8.3;
  if (mode === 'walk') {
    if (avgSpeedKmh > 6) met = 5.0;
    else if (avgSpeedKmh > 4.5) met = 3.8;
  } else {
    if (avgSpeedKmh > 12) met = 12.3;
    else if (avgSpeedKmh > 9.5) met = 9.8;
    else if (avgSpeedKmh > 7.5) met = 8.3;
    else met = 7.0;
  }

  const byTime = met * weight * hours;
  const byDistance = distanceKm * weight * (mode === 'run' ? 1.036 : 0.72);
  const blended = distanceKm > 0.05 ? byTime * 0.4 + byDistance * 0.6 : byTime;
  return Math.max(0, Math.round(blended));
}

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatPace(paceSecPerKm: number | null | undefined): string {
  if (!paceSecPerKm || !Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0 || paceSecPerKm > 3599) {
    return '--:--';
  }
  const mins = Math.floor(paceSecPerKm / 60);
  const secs = Math.floor(paceSecPerKm % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '0.00';
  return km.toFixed(2);
}

export function formatSpeed(kmh: number): string {
  if (!Number.isFinite(kmh) || kmh < 0) return '0.0';
  return kmh.toFixed(1);
}

export function formatDateTime(ts: number, lang: Language): string {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export function formatShortDate(ts: number, lang: Language): string {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(ts));
}

export function isSameLocalDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

export function getStartOfWeek(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0=Sun
  d.setDate(d.getDate() - day);
  return d.getTime();
}

export function getStartOfMonth(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(1);
  return d.getTime();
}

export function speakKmAnnouncement(
  km: number,
  splitPaceSec: number,
  lang: Language
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const mins = Math.floor(splitPaceSec / 60);
    const secs = Math.floor(splitPaceSec % 60);
    const text =
      lang === 'ar'
        ? `أكملت ${km} كيلومتر. الوتيرة ${mins} دقيقة و ${secs} ثانية لكل كيلومتر.`
        : `Completed ${km} kilometers. Pace ${mins} minutes and ${secs} seconds per kilometer.`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on unsupported browsers
  }
}

export function computePersonalRecords(activities: ActivityRecord[]) {
  const walks = activities.filter((a) => a.mode === 'walk');
  const runs = activities.filter((a) => a.mode === 'run');

  const longestWalk = walks.reduce<ActivityRecord | null>(
    (best, a) => (!best || a.distanceKm > best.distanceKm ? a : best),
    null
  );
  const longestRun = runs.reduce<ActivityRecord | null>(
    (best, a) => (!best || a.distanceKm > best.distanceKm ? a : best),
    null
  );
  const longestDuration = activities.reduce<ActivityRecord | null>(
    (best, a) => (!best || a.durationSec > best.durationSec ? a : best),
    null
  );

  // Fastest 1 KM split across all saved splits
  let fastestKm: { paceSecPerKm: number; activity: ActivityRecord; km: number } | null = null;
  for (const act of activities) {
    for (const sp of act.splits) {
      if (sp.paceSecPerKm > 0 && (!fastestKm || sp.paceSecPerKm < fastestKm.paceSecPerKm)) {
        fastestKm = { paceSecPerKm: sp.paceSecPerKm, activity: act, km: sp.km };
      }
    }
  }

  // Max steps in a single day
  const stepsByDay = new Map<string, { steps: number; timestamp: number }>();
  const kmByWeek = new Map<number, number>();
  const kmByMonth = new Map<number, number>();

  for (const act of activities) {
    const d = new Date(act.startedAt);
    const dayKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const prevDay = stepsByDay.get(dayKey);
    stepsByDay.set(dayKey, {
      steps: (prevDay?.steps ?? 0) + act.steps,
      timestamp: act.startedAt,
    });

    const wKey = getStartOfWeek(act.startedAt);
    kmByWeek.set(wKey, (kmByWeek.get(wKey) ?? 0) + act.distanceKm);

    const mKey = getStartOfMonth(act.startedAt);
    kmByMonth.set(mKey, (kmByMonth.get(mKey) ?? 0) + act.distanceKm);
  }

  let bestDaySteps: { steps: number; timestamp: number } | null = null;
  for (const entry of stepsByDay.values()) {
    if (!bestDaySteps || entry.steps > bestDaySteps.steps) {
      bestDaySteps = entry;
    }
  }

  let bestWeek: { startTs: number; distanceKm: number } | null = null;
  let prevWeekKm = 0;
  const sortedWeeks = Array.from(kmByWeek.entries()).sort((a, b) => b[1] - a[1]);
  if (sortedWeeks.length > 0) {
    bestWeek = { startTs: sortedWeeks[0][0], distanceKm: sortedWeeks[0][1] };
    prevWeekKm = sortedWeeks[1]?.[1] ?? 0;
  }

  let bestMonth: { startTs: number; distanceKm: number } | null = null;
  let prevMonthKm = 0;
  const sortedMonths = Array.from(kmByMonth.entries()).sort((a, b) => b[1] - a[1]);
  if (sortedMonths.length > 0) {
    bestMonth = { startTs: sortedMonths[0][0], distanceKm: sortedMonths[0][1] };
    prevMonthKm = sortedMonths[1]?.[1] ?? 0;
  }

  return {
    longestWalk,
    longestRun,
    longestDuration,
    fastestKm,
    bestDaySteps,
    bestWeek,
    prevWeekKm,
    bestMonth,
    prevMonthKm,
  };
}
