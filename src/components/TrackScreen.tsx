import { useState } from 'react';
import {
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
  Satellite,
  Footprints,
  SunMedium,
  AlertCircle,
} from 'lucide-react';
import { getStrings } from '../i18n/strings';
import type { ActivityMode, AppSettings } from '../types/nova';
import type { useWorkoutTracker } from '../hooks/useWorkoutTracker';
import { formatDuration, formatKm, formatPace, formatSpeed } from '../utils/metrics';
import { RouteMap } from './RouteMap';

interface TrackScreenProps {
  settings: AppSettings;
  tracker: ReturnType<typeof useWorkoutTracker>;
  onToggleVoiceCoach: () => void;
  onActivityFinished: () => void;
}

export function TrackScreen({
  settings,
  tracker,
  onToggleVoiceCoach,
  onActivityFinished,
}: TrackScreenProps) {
  const t = getStrings(settings.language);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isIdle = tracker.phase === 'idle';
  const isRunning = tracker.phase === 'running';
  const isPaused = tracker.phase === 'paused';

  const gpsColor =
    tracker.gpsStatus === 'good'
      ? 'text-lime-700 dark:text-[#B8FF00]'
      : tracker.gpsStatus === 'fair' || tracker.gpsStatus === 'searching'
      ? 'text-amber-600 dark:text-amber-400'
      : tracker.gpsStatus === 'denied' || tracker.gpsStatus === 'lost' || tracker.gpsStatus === 'unavailable'
      ? 'text-red-600 dark:text-red-400'
      : 'text-zinc-500 dark:text-zinc-400';

  const handleSave = async () => {
    setConfirmOpen(false);
    await tracker.finishAndSave();
    onActivityFinished();
  };

  const handleDiscard = async () => {
    setConfirmOpen(false);
    await tracker.discardCurrent();
  };

  const modeBtnClass = (m: ActivityMode) =>
    `flex-1 min-h-[44px] rounded-xl text-sm font-bold transition whitespace-nowrap ${
      tracker.mode === m
        ? 'bg-[#B8FF00] text-[#09090B]'
        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
    }`;

  return (
    <div className="space-y-4">
      {/* Top Mode Switcher + Status Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-2xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#121216] sm:w-64">
          <button
            type="button"
            disabled={!isIdle}
            onClick={() => tracker.setMode('walk')}
            className={`${modeBtnClass('walk')} ${!isIdle && tracker.mode !== 'walk' ? 'opacity-40 cursor-not-allowed' : ''}`}
          >
            {t.track.walk}
          </button>
          <button
            type="button"
            disabled={!isIdle}
            onClick={() => tracker.setMode('run')}
            className={`${modeBtnClass('run')} ${!isIdle && tracker.mode !== 'run' ? 'opacity-40 cursor-not-allowed' : ''}`}
          >
            {t.track.run}
          </button>
        </div>

        {/* Real Sensor Metadata Strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className={`inline-flex items-center gap-1.5 font-semibold ${gpsColor}`}>
            <Satellite className="h-4 w-4" />
            <span>
              {t.track.gpsStatus}: {t.track.signal[tracker.gpsStatus]}
              {tracker.gpsAccuracyM !== null ? ` (±${tracker.gpsAccuracyM}m)` : ''}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <Footprints className="h-4 w-4" />
            <span>
              {t.track.sensorStatus}: {t.track.stepState[tracker.stepStatus]}
            </span>
          </span>
          {tracker.wakeLockActive && (
            <span className="inline-flex items-center gap-1.5 text-lime-700 dark:text-[#B8FF00]">
              <SunMedium className="h-4 w-4" />
              <span>{t.track.wakeLockOn}</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Split: Live Map + Telemetry Panel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-3">
          <RouteMap
            route={tracker.route}
            theme={settings.theme}
            heightClass="h-[260px] sm:h-[340px] lg:h-[420px]"
            recenterLabel={t.track.recenter}
            offlineLabel={t.track.mapOfflineNotice}
            emptyLabel={isIdle ? t.track.permissionHint : undefined}
          />

          {(tracker.gpsStatus === 'denied' || tracker.gpsStatus === 'lost' || tracker.gpsStatus === 'unavailable') && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/30 bg-red-50 p-3 text-xs text-red-900 dark:bg-red-950/30 dark:text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">{t.track.signal[tracker.gpsStatus]}</p>
                <p className="mt-0.5 opacity-90">{tracker.lastGpsError || t.track.permissionHint}</p>
              </div>
            </div>
          )}
        </div>

        {/* High-Contrast Live Telemetry & Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216]">
            {/* Primary Hero Distance & Time */}
            <div className="grid grid-cols-2 gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {t.track.distance} ({t.track.km})
                </p>
                <p className="mt-1 font-display text-5xl font-extrabold leading-none tabular-nums text-zinc-950 dark:text-white">
                  {formatKm(tracker.distanceKm)}
                </p>
              </div>
              <div className="text-end">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {t.track.time}
                </p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-bold leading-tight tabular-nums text-lime-700 dark:text-[#B8FF00]">
                  {formatDuration(tracker.elapsedSec)}
                </p>
              </div>
            </div>

            {/* Secondary Telemetry Grid */}
            <div className="mt-4 grid grid-cols-2 gap-y-4 gap-x-4">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.track.pace}</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatPace(tracker.avgPaceSecPerKm)}
                </p>
              </div>
              <div className="text-end">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.track.speed}</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatSpeed(tracker.currentSpeedKmh)}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.track.steps}</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
                  {tracker.steps.toLocaleString()}
                </p>
              </div>
              <div className="text-end">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.track.calories}</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
                  {tracker.calories}
                </p>
              </div>
              {tracker.mode === 'run' && (
                <>
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.track.bestPace}</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-lime-700 dark:text-[#B8FF00]">
                      {formatPace(tracker.bestPaceSecPerKm)}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.track.avgSpeed}</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-zinc-950 dark:text-white">
                      {formatSpeed(tracker.avgSpeedKmh)} {t.common.kmh}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Voice Coach Toggle + Rejected Jumps Count */}
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              <button
                type="button"
                onClick={onToggleVoiceCoach}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  settings.voiceCoachEnabled
                    ? 'bg-zinc-100 text-zinc-950 dark:bg-zinc-800 dark:text-[#B8FF00]'
                    : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
                }`}
              >
                {settings.voiceCoachEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
                <span>{t.track.voiceAlerts}</span>
              </button>
            </div>

            {/* Primary Controls */}
            <div className="mt-5 flex items-center gap-3">
              {isIdle && (
                <button
                  type="button"
                  onClick={() => void tracker.startSession(tracker.mode)}
                  className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#B8FF00] px-6 text-base font-extrabold text-[#09090B] transition hover:bg-[#a9ec00] active:scale-[0.98]"
                >
                  <Play className="h-5 w-5 fill-current" />
                  {t.track.start} {tracker.mode === 'run' ? t.track.run : t.track.walk}
                </button>
              )}

              {isRunning && (
                <>
                  <button
                    type="button"
                    onClick={tracker.pauseSession}
                    className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-5 text-sm font-bold text-white dark:bg-white dark:text-zinc-950 transition active:scale-[0.98]"
                  >
                    <Pause className="h-5 w-5 fill-current" />
                    {t.track.pause}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      tracker.pauseSession();
                      setConfirmOpen(true);
                    }}
                    className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-red-500/40 bg-red-500/10 px-5 text-sm font-bold text-red-700 dark:text-red-300 transition active:scale-[0.98]"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    {t.track.finish}
                  </button>
                </>
              )}

              {isPaused && (
                <>
                  <button
                    type="button"
                    onClick={() => void tracker.resumeSession()}
                    className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#B8FF00] px-5 text-sm font-extrabold text-[#09090B] transition active:scale-[0.98]"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    {t.track.resume}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 text-sm font-bold text-white transition active:scale-[0.98]"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    {t.track.finish}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* KM Splits Panel */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
              {t.track.splitsTitle}
            </h3>
            {tracker.splits.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                {t.track.noSplitsYet}
              </p>
            ) : (
              <div className="mt-3">
                <div className="grid grid-cols-3 pb-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  <span>{t.track.km.toUpperCase()}</span>
                  <span className="text-center">{t.track.time}</span>
                  <span className="text-end">{t.track.avgSpeed}</span>
                </div>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {tracker.splits.map((sp) => (
                    <div key={sp.km} className="grid grid-cols-3 items-center py-2 text-xs">
                      <span className="font-bold text-zinc-950 dark:text-white tabular-nums">
                        KM {sp.km}
                      </span>
                      <span className="text-center font-mono font-semibold tabular-nums text-lime-700 dark:text-[#B8FF00]">
                        {formatDuration(sp.durationSec)}
                      </span>
                      <span className="text-end font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                        {formatSpeed(sp.avgSpeedKmh)} {t.common.kmh}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <p className="px-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            {t.track.webBgNotice}
          </p>
        </div>
      </div>

      {/* Finish Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#141419]">
            <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
              {t.track.confirmFinishTitle}
            </h3>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              {t.track.confirmFinishDesc}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-zinc-100 p-3 dark:bg-zinc-900">
              <div>
                <p className="text-[11px] text-zinc-500">{t.track.distance}</p>
                <p className="font-mono text-sm font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatKm(tracker.distanceKm)} km
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">{t.track.time}</p>
                <p className="font-mono text-sm font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatDuration(tracker.elapsedSec)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">{t.track.steps}</p>
                <p className="font-mono text-sm font-bold tabular-nums text-zinc-950 dark:text-white">
                  {tracker.steps}
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleSave()}
                className="min-h-[48px] w-full rounded-xl bg-[#B8FF00] text-sm font-extrabold text-[#09090B] transition hover:bg-[#a9ec00]"
              >
                {t.track.saveActivity}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  void tracker.resumeSession();
                }}
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"
              >
                {t.track.continueActivity}
              </button>
              <button
                type="button"
                onClick={() => void handleDiscard()}
                className="min-h-[40px] w-full rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                {t.track.discardActivity}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
