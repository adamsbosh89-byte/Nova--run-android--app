import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronLeft,
  ChevronRight,
  Footprints,
  Trash2,
  Trophy,
  X,
  Clock,
  Zap,
} from 'lucide-react';
import { getStrings } from '../i18n/strings';
import type { ActivityRecord, AppSettings } from '../types/nova';
import {
  computePersonalRecords,
  formatDateTime,
  formatDuration,
  formatKm,
  formatPace,
  formatShortDate,
  formatSpeed,
  getStartOfWeek,
} from '../utils/metrics';
import { RouteMap } from './RouteMap';

type ActivitySubTab = 'history' | 'records' | 'stats';

export function ActivityScreen({
  settings,
  activities,
  initialSubTab = 'history',
  selectedActivity,
  onSelectActivity,
  onDeleteActivity,
}: {
  settings: AppSettings;
  activities: ActivityRecord[];
  initialSubTab?: ActivitySubTab;
  selectedActivity: ActivityRecord | null;
  onSelectActivity: (a: ActivityRecord | null) => void;
  onDeleteActivity: (id: string) => Promise<void>;
}) {
  const t = getStrings(settings.language);
  const isRtl = settings.language === 'ar';
  const ArrowIcon = isRtl ? ChevronLeft : ChevronRight;
  const accentHex = settings.theme === 'dark' ? '#B8FF00' : '#4D7C0F';

  const [subTab, setSubTab] = useState<ActivitySubTab>(initialSubTab);
  const [filterMode, setFilterMode] = useState<'all' | 'walk' | 'run'>('all');
  const [rangeMode, setRangeMode] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredActivities = useMemo(
    () =>
      filterMode === 'all'
        ? activities
        : activities.filter((a) => a.mode === filterMode),
    [activities, filterMode]
  );

  const records = useMemo(() => computePersonalRecords(activities), [activities]);

  // Real aggregated chart data (Daily last 7 days / Weekly last 6 weeks / Monthly last 6 months)
  const chartData = useMemo(() => {
    const now = new Date();
    if (rangeMode === 'daily') {
      const buckets: { label: string; walk: number; run: number; start: number; end: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - i);
        const start = d.getTime();
        const end = start + 86400000;
        buckets.push({
          label: formatShortDate(start, settings.language),
          walk: 0,
          run: 0,
          start,
          end,
        });
      }
      for (const a of activities) {
        const b = buckets.find((x) => a.startedAt >= x.start && a.startedAt < x.end);
        if (b) b[a.mode] += a.distanceKm;
      }
      return buckets.map((b) => ({
        name: b.label,
        walk: Number(b.walk.toFixed(2)),
        run: Number(b.run.toFixed(2)),
      }));
    }

    if (rangeMode === 'weekly') {
      const buckets: { label: string; walk: number; run: number; start: number; end: number }[] = [];
      const curWeekStart = getStartOfWeek(now.getTime());
      for (let i = 5; i >= 0; i--) {
        const start = curWeekStart - i * 7 * 86400000;
        const end = start + 7 * 86400000;
        buckets.push({
          label: formatShortDate(start, settings.language),
          walk: 0,
          run: 0,
          start,
          end,
        });
      }
      for (const a of activities) {
        const b = buckets.find((x) => a.startedAt >= x.start && a.startedAt < x.end);
        if (b) b[a.mode] += a.distanceKm;
      }
      return buckets.map((b) => ({
        name: b.label,
        walk: Number(b.walk.toFixed(2)),
        run: Number(b.run.toFixed(2)),
      }));
    }

    const buckets: { label: string; walk: number; run: number; start: number; end: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = d.getTime();
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
      buckets.push({
        label: new Intl.DateTimeFormat(settings.language === 'ar' ? 'ar-EG' : 'en-GB', {
          month: 'short',
        }).format(d),
        walk: 0,
        run: 0,
        start,
        end,
      });
    }
    for (const a of activities) {
      const b = buckets.find((x) => a.startedAt >= x.start && a.startedAt < x.end);
      if (b) b[a.mode] += a.distanceKm;
    }
    return buckets.map((b) => ({
      name: b.label,
      walk: Number(b.walk.toFixed(2)),
      run: Number(b.run.toFixed(2)),
    }));
  }, [activities, rangeMode, settings.language]);

  const totals = useMemo(() => {
    const totalKm = activities.reduce((s, a) => s + a.distanceKm, 0);
    const totalSteps = activities.reduce((s, a) => s + a.steps, 0);
    const totalSec = activities.reduce((s, a) => s + a.durationSec, 0);
    const walkKm = activities.filter((a) => a.mode === 'walk').reduce((s, a) => s + a.distanceKm, 0);
    const runKm = activities.filter((a) => a.mode === 'run').reduce((s, a) => s + a.distanceKm, 0);
    const avgSpeed = totalSec > 0 ? totalKm / (totalSec / 3600) : 0;
    return {
      totalKm,
      totalSteps,
      totalHours: totalSec / 3600,
      avgSpeed,
      walkKm,
      runKm,
    };
  }, [activities]);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    await onDeleteActivity(confirmDeleteId);
    if (selectedActivity?.id === confirmDeleteId) {
      onSelectActivity(null);
    }
    setConfirmDeleteId(null);
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation segmented tabs */}
      <div className="flex items-center gap-1 rounded-2xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#121216]">
        {(['history', 'records', 'stats'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSubTab(tab)}
            className={`min-h-[44px] flex-1 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap ${
              subTab === tab
                ? 'bg-[#B8FF00] text-[#09090B]'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            {t.activity[tab]}
          </button>
        ))}
      </div>

      {/* HISTORY */}
      {subTab === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {(['all', 'walk', 'run'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`min-h-[38px] rounded-xl px-4 text-xs font-bold transition whitespace-nowrap ${
                  filterMode === m
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t.activity[m]}
              </button>
            ))}
          </div>

          {filteredActivities.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-[#121216] dark:text-zinc-400">
              {t.activity.emptyHistory}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredActivities.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onSelectActivity(act)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 text-start transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#121216] dark:hover:border-zinc-600"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-bold text-lime-700 dark:text-[#B8FF00]">
                        {act.mode === 'run' ? t.track.run : t.track.walk}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(act.startedAt, settings.language)}</span>
                    </div>
                    <p className="mt-1 truncate text-base font-bold text-zinc-950 dark:text-white">
                      {act.title}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                      <span>
                        {formatKm(act.distanceKm)} {t.common.km}
                      </span>
                      <span>{formatDuration(act.durationSec)}</span>
                      <span>
                        {formatSpeed(act.avgSpeedKmh)} {t.common.kmh}
                      </span>
                      <span>
                        {act.steps.toLocaleString()} {t.common.steps}
                      </span>
                    </div>
                  </div>
                  <ArrowIcon className="h-5 w-5 shrink-0 text-zinc-400" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* RECORDS */}
      {subTab === 'records' && (
        <div className="space-y-4">
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">
            {t.activity.recordsTitle}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <RecordCard
              icon={<Trophy className="h-5 w-5" />}
              label={t.activity.longestRun}
              value={records.longestRun ? `${formatKm(records.longestRun.distanceKm)} ${t.common.km}` : t.activity.noRecordYet}
              sub={records.longestRun ? formatDateTime(records.longestRun.startedAt, settings.language) : undefined}
            />
            <RecordCard
              icon={<Footprints className="h-5 w-5" />}
              label={t.activity.longestWalk}
              value={records.longestWalk ? `${formatKm(records.longestWalk.distanceKm)} ${t.common.km}` : t.activity.noRecordYet}
              sub={records.longestWalk ? formatDateTime(records.longestWalk.startedAt, settings.language) : undefined}
            />
            <RecordCard
              icon={<Zap className="h-5 w-5" />}
              label={t.activity.fastestKm}
              value={records.fastestKm ? `${formatPace(records.fastestKm.paceSecPerKm)} /km` : t.activity.noRecordYet}
              sub={
                records.fastestKm
                  ? `KM ${records.fastestKm.km} · ${formatShortDate(records.fastestKm.activity.startedAt, settings.language)}`
                  : undefined
              }
            />
            <RecordCard
              icon={<Footprints className="h-5 w-5" />}
              label={t.activity.maxDailySteps}
              value={records.bestDaySteps ? records.bestDaySteps.steps.toLocaleString() : t.activity.noRecordYet}
              sub={records.bestDaySteps ? formatShortDate(records.bestDaySteps.timestamp, settings.language) : undefined}
            />
            <RecordCard
              icon={<Clock className="h-5 w-5" />}
              label={t.activity.longestDuration}
              value={records.longestDuration ? formatDuration(records.longestDuration.durationSec) : t.activity.noRecordYet}
              sub={records.longestDuration ? formatShortDate(records.longestDuration.startedAt, settings.language) : undefined}
            />
            <RecordCard
              icon={<Trophy className="h-5 w-5" />}
              label={t.activity.bestWeek}
              value={records.bestWeek ? `${formatKm(records.bestWeek.distanceKm)} ${t.common.km}` : t.activity.noRecordYet}
              sub={
                records.bestWeek && records.prevWeekKm > 0
                  ? `${t.activity.previousBest}: ${formatKm(records.prevWeekKm)} ${t.common.km}`
                  : records.bestWeek
                  ? formatShortDate(records.bestWeek.startTs, settings.language)
                  : undefined
              }
            />
            <RecordCard
              icon={<Trophy className="h-5 w-5" />}
              label={t.activity.bestMonth}
              value={records.bestMonth ? `${formatKm(records.bestMonth.distanceKm)} ${t.common.km}` : t.activity.noRecordYet}
              sub={
                records.bestMonth && records.prevMonthKm > 0
                  ? `${t.activity.previousBest}: ${formatKm(records.prevMonthKm)} ${t.common.km}`
                  : records.bestMonth
                  ? formatShortDate(records.bestMonth.startTs, settings.language)
                  : undefined
              }
            />
          </div>
        </div>
      )}

      {/* STATISTICS */}
      {subTab === 'stats' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.activity.totalKm}</p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
                {formatKm(totals.totalKm)}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.activity.totalSteps}</p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
                {totals.totalSteps.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.activity.totalHours}</p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
                {totals.totalHours.toFixed(1)}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.activity.avgSpeed}</p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
                {formatSpeed(totals.avgSpeed)}
                <span className="ms-1 font-sans text-xs font-medium text-zinc-500">
                  {t.common.kmh}
                </span>
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                {t.activity.walkVsRun} ({t.common.km})
              </h3>
              <div className="flex items-center gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
                {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRangeMode(r)}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition whitespace-nowrap ${
                      rangeMode === r
                        ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-[#B8FF00]'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {t.activity[r]}
                  </button>
                ))}
              </div>
            </div>

            {activities.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                {t.activity.noStatsYet}
              </p>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={settings.theme === 'dark' ? '#27272A' : '#E4E4E7'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{
                        fill: settings.theme === 'dark' ? '#A1A1AA' : '#52525B',
                        fontSize: 11,
                      }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{
                        fill: settings.theme === 'dark' ? '#A1A1AA' : '#52525B',
                        fontSize: 11,
                      }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: settings.theme === 'dark' ? '#18181B' : '#FFFFFF',
                        border: `1px solid ${settings.theme === 'dark' ? '#27272A' : '#E4E4E7'}`,
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: settings.theme === 'dark' ? '#FAFAFA' : '#09090B',
                      }}
                    />
                    <Bar
                      dataKey="run"
                      name={t.activity.run}
                      fill={accentHex}
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="walk"
                      name={t.activity.walk}
                      fill={settings.theme === 'dark' ? '#FAFAFA' : '#27272A'}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400 tabular-nums">
              <span>
                {t.activity.run}: <strong className="text-zinc-950 dark:text-white">{formatKm(totals.runKm)} {t.common.km}</strong>
              </span>
              <span>
                {t.activity.walk}: <strong className="text-zinc-950 dark:text-white">{formatKm(totals.walkKm)} {t.common.km}</strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Activity Details & Saved Map Modal */}
      {selectedActivity && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#141419]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-lime-700 dark:text-[#B8FF00]">
                  {selectedActivity.mode === 'run' ? t.track.run : t.track.walk} ·{' '}
                  {formatDateTime(selectedActivity.startedAt, settings.language)}
                </p>
                <h3 className="mt-0.5 truncate text-xl font-bold text-zinc-950 dark:text-white">
                  {selectedActivity.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSelectActivity(null)}
                aria-label={t.common.close}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              {selectedActivity.route.length >= 1 ? (
                <RouteMap
                  route={selectedActivity.route}
                  theme={settings.theme}
                  heightClass="h-56 sm:h-72"
                  showEndMarker
                  recenterLabel={t.track.recenter}
                />
              ) : (
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                  {t.activity.noGpsPoints}
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-zinc-100 p-3 dark:bg-zinc-900">
                <p className="text-[11px] text-zinc-500">{t.track.distance}</p>
                <p className="font-mono text-base font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatKm(selectedActivity.distanceKm)} {t.common.km}
                </p>
              </div>
              <div className="rounded-xl bg-zinc-100 p-3 dark:bg-zinc-900">
                <p className="text-[11px] text-zinc-500">{t.track.time}</p>
                <p className="font-mono text-base font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatDuration(selectedActivity.durationSec)}
                </p>
              </div>
              <div className="rounded-xl bg-zinc-100 p-3 dark:bg-zinc-900">
                <p className="text-[11px] text-zinc-500">{t.track.pace}</p>
                <p className="font-mono text-base font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatPace(selectedActivity.avgPaceSecPerKm)}
                </p>
              </div>
              <div className="rounded-xl bg-zinc-100 p-3 dark:bg-zinc-900">
                <p className="text-[11px] text-zinc-500">{t.track.steps}</p>
                <p className="font-mono text-base font-bold tabular-nums text-zinc-950 dark:text-white">
                  {selectedActivity.steps.toLocaleString()}
                </p>
              </div>
            </div>

            {selectedActivity.avgGpsAccuracyM !== null && (
              <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                {t.activity.gpsSummary}: ±{selectedActivity.avgGpsAccuracyM}m · {t.track.calories}:{' '}
                {selectedActivity.calories} {t.common.kcal}
              </p>
            )}

            <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              <h4 className="mb-2 text-xs font-bold text-zinc-950 dark:text-white">
                {t.track.splitsTitle}
              </h4>
              {selectedActivity.splits.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t.track.noSplitsYet}
                </p>
              ) : (
                <div>
                  <div className="grid grid-cols-3 pb-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    <span>{t.track.km.toUpperCase()}</span>
                    <span className="text-center">{t.track.time}</span>
                    <span className="text-end">{t.track.avgSpeed}</span>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {selectedActivity.splits.map((s) => (
                      <div key={s.km} className="grid grid-cols-3 items-center py-1.5 font-mono text-xs tabular-nums">
                        <span className="font-bold text-zinc-950 dark:text-white">KM {s.km}</span>
                        <span className="text-center font-semibold text-lime-700 dark:text-[#B8FF00]">
                          {formatDuration(s.durationSec)}
                        </span>
                        <span className="text-end text-zinc-600 dark:text-zinc-300">
                          {formatSpeed(s.avgSpeedKmh)} {t.common.kmh}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(selectedActivity.id)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-500/40 px-4 text-xs font-bold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" />
                {t.activity.deleteActivity}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#141419]">
            <h3 className="text-base font-bold text-zinc-950 dark:text-white">
              {t.activity.confirmDeleteTitle}
            </h3>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
              {t.activity.confirmDeleteDesc}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-zinc-200 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"
              >
                {t.activity.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] flex-1 rounded-xl bg-red-600 text-xs font-bold text-white"
              >
                {t.activity.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RecordCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]">
      <div className="flex items-center justify-between gap-2 text-zinc-500 dark:text-zinc-400">
        <span className="text-xs font-medium">{label}</span>
        <span className="text-lime-700 dark:text-[#B8FF00]">{icon}</span>
      </div>
      <p className="mt-3 font-display text-2xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
        {value}
      </p>
      {sub && <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{sub}</p>}
    </div>
  );
}
