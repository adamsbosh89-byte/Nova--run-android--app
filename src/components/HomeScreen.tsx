import { Footprints, Flame, Timer, Trophy, ChevronLeft, ChevronRight, RotateCcw, Trash2, MapPin } from 'lucide-react';
import { getStrings } from '../i18n/strings';
import {
  ASSET_PATHS,
  type ActiveSessionDraft,
  type ActivityMode,
  type ActivityRecord,
  type AppSettings,
} from '../types/nova';
import {
  computePersonalRecords,
  formatDateTime,
  formatDuration,
  formatKm,
  formatPace,
  isSameLocalDay,
} from '../utils/metrics';
import { StatRing } from './BrandLogo';

interface HomeScreenProps {
  settings: AppSettings;
  activities: ActivityRecord[];
  recoveryDraft: ActiveSessionDraft | null;
  onStartMode: (mode: ActivityMode) => void;
  onOpenActivity: (record: ActivityRecord) => void;
  onRestoreDraft: () => void;
  onDiscardDraft: () => void;
  onOpenRecords: () => void;
}

export function HomeScreen({
  settings,
  activities,
  recoveryDraft,
  onStartMode,
  onOpenActivity,
  onRestoreDraft,
  onDiscardDraft,
  onOpenRecords,
}: HomeScreenProps) {
  const t = getStrings(settings.language);
  const isRtl = settings.language === 'ar';
  const ArrowIcon = isRtl ? ChevronLeft : ChevronRight;
  const ringColor = settings.theme === 'dark' ? '#B8FF00' : '#4D7C0F';

  const now = Date.now();
  const todayActs = activities.filter((a) => isSameLocalDay(a.startedAt, now));
  const todaySteps = todayActs.reduce((s, a) => s + a.steps, 0);
  const todayKm = todayActs.reduce((s, a) => s + a.distanceKm, 0);
  const todayDuration = todayActs.reduce((s, a) => s + a.durationSec, 0);
  const todayCalories = todayActs.reduce((s, a) => s + a.calories, 0);

  const lastActivity = activities[0] ?? null;
  const records = computePersonalRecords(activities);
  const bestHeadline = records.longestRun ?? records.longestWalk;

  return (
    <div className="space-y-5">
      {/* Recovery Banner if interrupted session exists */}
      {recoveryDraft && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-50 p-4 dark:border-amber-400/30 dark:bg-amber-950/30">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                {t.home.recoveryTitle}
              </p>
              <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300/90">
                {t.home.recoveryDesc}
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-amber-900 dark:text-amber-100">
                {formatKm(recoveryDraft.distanceKm)} {t.common.km} · {formatDuration(recoveryDraft.elapsedSec)} · {recoveryDraft.steps} {t.common.steps}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRestoreDraft}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-700 active:scale-95 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                {t.home.resumeSession}
              </button>
              <button
                type="button"
                onClick={onDiscardDraft}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-500/40 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 transition hover:bg-amber-100 dark:hover:bg-amber-900/40 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-4 w-4" />
                {t.home.discardSession}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Visual Card + Primary WALK / RUN Launchers */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
        <div className="relative overflow-hidden rounded-3xl bg-zinc-950 lg:col-span-7 min-h-[210px] flex flex-col justify-end p-5 sm:p-6">
          <img
            src={ASSET_PATHS.hero}
            alt="NOVA RUN night athletic track"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/20" />
          <div className="relative z-10 max-w-lg">
            <p className="text-xs font-semibold text-[#B8FF00]">{t.home.heroEyebrow}</p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
              {settings.profile.name
                ? `${t.home.heroTitle}, ${settings.profile.name}`
                : t.home.heroTitle}
            </h1>
            <p className="mt-2 text-sm text-zinc-300 leading-relaxed">{t.home.heroSubtitle}</p>
          </div>
        </div>

        {/* WALK & RUN High-Contrast Launch Buttons */}
        <div className="grid grid-cols-2 gap-3 lg:col-span-5 lg:grid-cols-1">
          <button
            type="button"
            onClick={() => onStartMode('run')}
            className="group flex min-h-[112px] flex-col justify-between rounded-3xl bg-[#B8FF00] p-5 text-start text-[#09090B] transition hover:bg-[#a9ec00] active:scale-[0.98]"
          >
            <div className="flex w-full items-center justify-between">
              <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide">
                {t.home.startRun}
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#09090B] text-[#B8FF00] transition group-hover:scale-105">
                <ArrowIcon className="h-5 w-5" />
              </span>
            </div>
            <span className="text-xs font-bold text-[#09090B]/80">{t.home.runSub}</span>
          </button>

          <button
            type="button"
            onClick={() => onStartMode('walk')}
            className="group flex min-h-[112px] flex-col justify-between rounded-3xl border border-zinc-200 bg-white p-5 text-start text-zinc-950 transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#141419] dark:text-white dark:hover:border-zinc-600 active:scale-[0.98]"
          >
            <div className="flex w-full items-center justify-between">
              <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide">
                {t.home.startWalk}
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-[#B8FF00] transition group-hover:scale-105">
                <Footprints className="h-5 w-5" />
              </span>
            </div>
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              {t.home.walkSub}
            </span>
          </button>
        </div>
      </div>

      {/* Today Summary Grid */}
      <section aria-labelledby="today-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="today-heading" className="text-base font-bold text-zinc-950 dark:text-white">
            {t.home.todaySummary}
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {todayActs.length} {settings.language === 'ar' ? 'جلسات' : 'sessions'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {/* Distance KM */}
          <div className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.home.distanceKm}
              </span>
              <StatRing
                progress={settings.dailyDistanceGoalKm > 0 ? todayKm / settings.dailyDistanceGoalKm : 0}
                size={36}
                strokeWidth={3.5}
                color={ringColor}
              />
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
              {formatKm(todayKm)}
              <span className="ms-1 font-sans text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {t.common.km}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500 tabular-nums">
              {settings.language === 'ar'
                ? `الهدف ${settings.dailyDistanceGoalKm} كم`
                : `Goal ${settings.dailyDistanceGoalKm} km`}
            </p>
          </div>

          {/* Steps */}
          <div className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.home.steps}
              </span>
              <StatRing
                progress={settings.dailyStepGoal > 0 ? todaySteps / settings.dailyStepGoal : 0}
                size={36}
                strokeWidth={3.5}
                color={ringColor}
              />
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
              {todaySteps.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500 tabular-nums">
              {settings.language === 'ar'
                ? `الهدف ${settings.dailyStepGoal.toLocaleString()}`
                : `Goal ${settings.dailyStepGoal.toLocaleString()}`}
            </p>
          </div>

          {/* Duration */}
          <div className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.home.duration}
              </span>
              <Timer className="h-5 w-5 text-zinc-400 dark:text-zinc-500" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
              {formatDuration(todayDuration)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
              {settings.language === 'ar' ? 'الزمن الفعلي' : 'Active time'}
            </p>
          </div>

          {/* Estimated Calories */}
          <div className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.home.calories}
              </span>
              <Flame className="h-5 w-5 text-zinc-400 dark:text-zinc-500" />
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
              {todayCalories}
              <span className="ms-1 font-sans text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {t.common.kcal}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
              {settings.profile.weightKg
                ? `${settings.profile.weightKg} kg`
                : settings.language === 'ar'
                ? 'تقدير افتراضي 70 كجم'
                : 'Default 70 kg est.'}
            </p>
          </div>
        </div>
      </section>

      {/* Last Activity & Best Record */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Last Activity */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
              {t.home.lastActivity}
            </h3>
            {lastActivity && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {lastActivity.mode === 'run' ? t.track.run : t.track.walk}
              </span>
            )}
          </div>

          {lastActivity ? (
            <button
              type="button"
              onClick={() => onOpenActivity(lastActivity)}
              className="w-full text-start transition hover:opacity-90"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-zinc-950 dark:text-white">
                    {lastActivity.title}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {formatDateTime(lastActivity.startedAt, settings.language)}
                  </p>
                </div>
                <ArrowIcon className="h-5 w-5 shrink-0 text-zinc-400" />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-zinc-100 pt-3 dark:border-zinc-800/80">
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.track.distance}</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-zinc-950 dark:text-white">
                    {formatKm(lastActivity.distanceKm)} {t.common.km}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.track.time}</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-zinc-950 dark:text-white">
                    {formatDuration(lastActivity.durationSec)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.track.pace}</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-zinc-950 dark:text-white">
                    {formatPace(lastActivity.avgPaceSecPerKm)}
                  </p>
                </div>
              </div>
            </button>
          ) : (
            <div className="flex items-start gap-3 py-2 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-lime-700 dark:text-[#B8FF00]" />
              <p>{t.home.noActivitiesYet}</p>
            </div>
          )}
        </div>

        {/* Best Record */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
              {t.home.bestRecord}
            </h3>
            <button
              type="button"
              onClick={onOpenRecords}
              className="text-xs font-semibold text-lime-700 dark:text-[#B8FF00] hover:underline whitespace-nowrap shrink-0"
            >
              {t.activity.records}
            </button>
          </div>

          {bestHeadline ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 text-lime-700 dark:bg-zinc-800/80 dark:text-[#B8FF00]">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {records.longestRun ? t.activity.longestRun : t.activity.longestWalk}
                    </p>
                    <p className="font-display text-2xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
                      {formatKm(bestHeadline.distanceKm)} {t.common.km}
                    </p>
                  </div>
                </div>
                {records.fastestKm && (
                  <div className="text-end">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.activity.fastestKm}</p>
                    <p className="font-mono text-base font-bold tabular-nums text-lime-700 dark:text-[#B8FF00]">
                      {formatPace(records.fastestKm.paceSecPerKm)} /km
                    </p>
                  </div>
                )}
              </div>
              <p className="border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                {formatDateTime(bestHeadline.startedAt, settings.language)}
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-3 py-2 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
              <p>{t.activity.noRecordYet}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
