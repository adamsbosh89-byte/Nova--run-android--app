import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  User,
  Lock,
} from 'lucide-react';
import { exportActivitiesBackup, importActivitiesBackup } from '../db/novaDb';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getStrings } from '../i18n/strings';
import { StepTracker } from '../services/stepTracker';
import type { ActivityMode, ActivityRecord, AppSettings, Challenge } from '../types/nova';
import { formatDateTime, formatKm } from '../utils/metrics';

export function MoreScreen({
  settings,
  onUpdateSettings,
  challenges,
  onCreateChallenge,
  onDeleteChallenge,
  activities,
  onImportedData,
}: {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  challenges: Challenge[];
  onCreateChallenge: (title: string, targetKm: number, mode: 'all' | ActivityMode) => Promise<void>;
  onDeleteChallenge: (id: string) => Promise<void>;
  activities: ActivityRecord[];
  onImportedData: () => Promise<void>;
}) {
  const t = getStrings(settings.language);
  const pwa = usePWAInstall();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const [subTab, setSubTab] = useState<'challenges' | 'profile'>('challenges');
  const [chTitle, setChTitle] = useState('');
  const [chTarget, setChTarget] = useState('15');
  const [chMode, setChMode] = useState<'all' | ActivityMode>('all');
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [devTapCount, setDevTapCount] = useState(0);
  const [showDevPinModal, setShowDevPinModal] = useState(false);
  const [devPinInput, setDevPinInput] = useState('');
  const [devPinError, setDevPinError] = useState(false);
  const [devUnlocked, setDevUnlocked] = useState(false);

  // Real device permissions status
  const [locPerm, setLocPerm] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('prompt');
  const [notifPerm, setNotifPerm] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('prompt');
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [motionSupported, setMotionSupported] = useState(true);

  useEffect(() => {
    setMotionSupported(StepTracker.isSupported());
    if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((res) => setLocPerm(res.state as 'granted' | 'denied' | 'prompt'))
        .catch(() => {});
    } else if (!('geolocation' in navigator)) {
      setLocPerm('unsupported');
    }

    if (typeof Notification !== 'undefined') {
      setNotifPerm(
        Notification.permission === 'default'
          ? 'prompt'
          : (Notification.permission as 'granted' | 'denied')
      );
    } else {
      setNotifPerm('unsupported');
    }

    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      navigator.storage
        .persisted()
        .then((ok) => setStoragePersisted(ok))
        .catch(() => {});
    }
  }, []);

  const handleRequestLocation = () => {
    if (!('geolocation' in navigator)) {
      setLocPerm('unsupported');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => setLocPerm('granted'),
      (err) => setLocPerm(err.code === err.PERMISSION_DENIED ? 'denied' : 'prompt'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleRequestNotif = async () => {
    if (typeof Notification === 'undefined') {
      setNotifPerm('unsupported');
      return;
    }
    const res = await Notification.requestPermission();
    setNotifPerm(res === 'default' ? 'prompt' : res);
    onUpdateSettings({ notificationsEnabled: res === 'granted' });
  };

  const handleRequestPersistentStorage = async () => {
    if (navigator.storage?.persist) {
      const ok = await navigator.storage.persist();
      setStoragePersisted(ok);
    }
  };

  const handleAddChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(chTarget);
    if (!chTitle.trim() || !Number.isFinite(target) || target <= 0) return;
    await onCreateChallenge(chTitle.trim(), target, chMode);
    setChTitle('');
    setChTarget('15');
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateSettings({
          profile: { ...settings.profile, avatarDataUrl: reader.result },
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExport = async () => {
    const json = await exportActivitiesBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nova-run-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importActivitiesBackup(text);
      await onImportedData();
      setBackupNotice(`${t.more.importSuccess} ${count}`);
    } catch {
      setBackupNotice(t.more.importError);
    }
    e.target.value = '';
  };

  const getPermLabel = (state: 'granted' | 'denied' | 'prompt' | 'unsupported') => {
    if (state === 'granted') return t.more.granted;
    if (state === 'denied') return t.more.denied;
    if (state === 'unsupported') return t.more.unsupported;
    return t.more.prompt;
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1 rounded-2xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#121216]">
        <button
          type="button"
          onClick={() => setSubTab('challenges')}
          className={`min-h-[44px] flex-1 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap ${
            subTab === 'challenges'
              ? 'bg-[#B8FF00] text-[#09090B]'
              : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          {t.more.challenges}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('profile')}
          className={`min-h-[44px] flex-1 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap ${
            subTab === 'profile'
              ? 'bg-[#B8FF00] text-[#09090B]'
              : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          {t.more.profile}
        </button>
      </div>

      {/* CHALLENGES */}
      {subTab === 'challenges' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {challenges.map((ch) => {
              const matchingActs = activities.filter(
                (a) =>
                  a.startedAt >= (ch.isDefault ? 0 : ch.createdAt - 1000) &&
                  (ch.mode === 'all' || a.mode === ch.mode)
              );
              const totalDone = matchingActs.reduce((s, a) => s + a.distanceKm, 0);
              const pct = Math.min(100, Math.round((totalDone / ch.targetKm) * 100));
              const done = totalDone >= ch.targetKm;
              const title =
                settings.language === 'ar' ? ch.titleAr : ch.titleEn;

              // Find completion date if reached
              let cumulative = 0;
              let completedAt: number | null = null;
              if (done) {
                const chron = [...matchingActs].sort((a, b) => a.startedAt - b.startedAt);
                for (const act of chron) {
                  cumulative += act.distanceKm;
                  if (cumulative >= ch.targetKm) {
                    completedAt = act.endedAt;
                    break;
                  }
                }
              }

              return (
                <div
                  key={ch.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121216]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {ch.mode === 'all'
                          ? t.more.modeAll
                          : ch.mode === 'run'
                          ? t.more.modeRun
                          : t.more.modeWalk}
                        {' · '}
                        {done ? t.more.completed : t.more.inProgress}
                      </p>
                      <h3 className="mt-0.5 truncate text-base font-bold text-zinc-950 dark:text-white">
                        {title}
                      </h3>
                    </div>
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-lime-700 dark:text-[#B8FF00]" />
                    ) : !ch.isDefault ? (
                      <button
                        type="button"
                        onClick={() => void onDeleteChallenge(ch.id)}
                        aria-label={t.music.delete}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between font-mono text-xs tabular-nums">
                      <span className="font-bold text-zinc-950 dark:text-white">
                        {formatKm(Math.min(totalDone, ch.targetKm))} / {ch.targetKm} {t.common.km}
                      </span>
                      <span className="text-lime-700 dark:text-[#B8FF00]">{pct}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-lime-600 dark:bg-[#B8FF00] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {completedAt && (
                    <p className="mt-2.5 text-[11px] text-lime-700 dark:text-[#B8FF00]">
                      {t.more.achievedOn}: {formatDateTime(completedAt, settings.language)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Custom Challenge Creator */}
          <form
            onSubmit={(e) => void handleAddChallenge(e)}
            className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216] space-y-3"
          >
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
              {t.more.createChallenge}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={chTitle}
                onChange={(e) => setChTitle(e.target.value)}
                placeholder={t.more.challengeName}
                className="min-h-[44px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 outline-none focus:border-lime-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:focus:border-[#B8FF00]"
              />
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={chTarget}
                onChange={(e) => setChTarget(e.target.value)}
                placeholder={t.more.targetKm}
                className="min-h-[44px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm font-mono tabular-nums text-zinc-950 outline-none focus:border-lime-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:focus:border-[#B8FF00]"
              />
              <select
                value={chMode}
                onChange={(e) => setChMode(e.target.value as 'all' | ActivityMode)}
                className="min-h-[44px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              >
                <option value="all">{t.more.modeAll}</option>
                <option value="walk">{t.more.modeWalk}</option>
                <option value="run">{t.more.modeRun}</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B8FF00] px-5 text-xs font-extrabold text-[#09090B] transition active:scale-95"
            >
              <Plus className="h-4 w-4" />
              {t.more.createChallenge}
            </button>
          </form>
        </div>
      )}

      {/* PROFILE & SETTINGS */}
      {subTab === 'profile' && (
        <div className="space-y-4">
          {/* PWA Install CTA */}
          {!pwa.isInstalled && (pwa.isInstallable || pwa.isIOS) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#B8FF00] p-4 text-[#09090B]">
              <p className="text-sm font-extrabold">{t.more.installApp}</p>
              <button
                type="button"
                onClick={() => {
                  if (pwa.isInstallable) void pwa.install();
                  else setShowIOSGuide(true);
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#09090B] px-4 text-xs font-bold text-[#B8FF00]"
              >
                <Download className="h-4 w-4" />
                {t.more.installApp}
              </button>
            </div>
          )}

          {/* Profile */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216] space-y-4">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
              {t.more.profileSection}
            </h3>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-zinc-100 dark:bg-zinc-800">
                {settings.profile.avatarDataUrl ? (
                  <img
                    src={settings.profile.avatarDataUrl}
                    alt={settings.profile.name || 'User avatar'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-7 w-7 text-zinc-400" />
                )}
              </div>
              <div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="min-h-[40px] rounded-xl border border-zinc-200 px-3 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"
                >
                  {t.more.uploadPhoto}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">{t.more.name}</span>
                <input
                  type="text"
                  value={settings.profile.name}
                  placeholder={t.more.namePlaceholder}
                  onChange={(e) =>
                    onUpdateSettings({
                      profile: { ...settings.profile, name: e.target.value },
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">{t.more.age}</span>
                <input
                  type="number"
                  min={8}
                  max={110}
                  value={settings.profile.age ?? ''}
                  onChange={(e) =>
                    onUpdateSettings({
                      profile: {
                        ...settings.profile,
                        age: e.target.value ? Number(e.target.value) : null,
                      },
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm font-mono tabular-nums text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">{t.more.height}</span>
                <input
                  type="number"
                  min={100}
                  max={240}
                  value={settings.profile.heightCm ?? ''}
                  onChange={(e) =>
                    onUpdateSettings({
                      profile: {
                        ...settings.profile,
                        heightCm: e.target.value ? Number(e.target.value) : null,
                      },
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm font-mono tabular-nums text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">{t.more.weight}</span>
                <input
                  type="number"
                  min={25}
                  max={250}
                  value={settings.profile.weightKg ?? ''}
                  onChange={(e) =>
                    onUpdateSettings({
                      profile: {
                        ...settings.profile,
                        weightKg: e.target.value ? Number(e.target.value) : null,
                      },
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm font-mono tabular-nums text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </label>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{t.more.calorieNote}</p>
          </div>

          {/* Language, Theme, Goals, GPS */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216] space-y-4">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
              {t.more.preferences}
            </h3>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-zinc-700 dark:text-zinc-300">{t.more.language}</span>
              <div className="flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ language: 'ar' })}
                  className={`min-h-[38px] rounded-lg px-4 text-xs font-bold ${
                    settings.language === 'ar'
                      ? 'bg-white text-zinc-950 dark:bg-zinc-800 dark:text-[#B8FF00]'
                      : 'text-zinc-500'
                  }`}
                >
                  العربية (RTL)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ language: 'en' })}
                  className={`min-h-[38px] rounded-lg px-4 text-xs font-bold ${
                    settings.language === 'en'
                      ? 'bg-white text-zinc-950 dark:bg-zinc-800 dark:text-[#B8FF00]'
                      : 'text-zinc-500'
                  }`}
                >
                  English (LTR)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-zinc-700 dark:text-zinc-300">{t.more.theme}</span>
              <div className="flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 text-xs font-bold ${
                    settings.theme === 'dark'
                      ? 'bg-zinc-800 text-[#B8FF00]'
                      : 'text-zinc-500'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  {t.more.dark}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 text-xs font-bold ${
                    settings.theme === 'light'
                      ? 'bg-white text-zinc-950 shadow-sm'
                      : 'text-zinc-500'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  {t.more.light}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-zinc-700 dark:text-zinc-300">{t.more.voiceAlerts}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ voiceCoachEnabled: !settings.voiceCoachEnabled })
                }
                className={`min-h-[38px] rounded-xl px-4 text-xs font-bold transition ${
                  settings.voiceCoachEnabled
                    ? 'bg-[#B8FF00] text-[#09090B]'
                    : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400'
                }`}
              >
                {settings.voiceCoachEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-zinc-100 pt-3 dark:border-zinc-800 sm:grid-cols-3">
              <label className="space-y-1 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">{t.more.dailyStepGoal}</span>
                <input
                  type="number"
                  min={1000}
                  step={500}
                  value={settings.dailyStepGoal}
                  onChange={(e) =>
                    onUpdateSettings({ dailyStepGoal: Math.max(500, Number(e.target.value) || 8000) })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm tabular-nums text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">{t.more.dailyDistanceGoal}</span>
                <input
                  type="number"
                  min={1}
                  step={0.5}
                  value={settings.dailyDistanceGoalKm}
                  onChange={(e) =>
                    onUpdateSettings({
                      dailyDistanceGoalKm: Math.max(0.5, Number(e.target.value) || 5),
                    })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm tabular-nums text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">{t.more.maxAccuracyLabel}</span>
                <input
                  type="number"
                  min={10}
                  max={100}
                  step={5}
                  value={settings.gpsMaxAccuracyM}
                  onChange={(e) =>
                    onUpdateSettings({
                      gpsMaxAccuracyM: Math.min(100, Math.max(10, Number(e.target.value) || 35)),
                    })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm tabular-nums text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </label>
            </div>
          </div>

          {/* Permissions & Privacy (transparent explanations, zero dev diagnostics) */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216] space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-lime-700 dark:text-[#B8FF00]" />
              <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                {t.more.permissionsTitle}
              </h3>
            </div>
            <div className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
              <div className="py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{t.more.locationPerm}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      {getPermLabel(locPerm)}
                    </span>
                    <button
                      type="button"
                      onClick={handleRequestLocation}
                      className="rounded-lg bg-zinc-100 px-3 py-1.5 font-bold text-zinc-900 dark:bg-zinc-800 dark:text-[#B8FF00]"
                    >
                      {t.more.request}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {t.more.locationReason}
                </p>
              </div>
              <div className="py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{t.more.motionPerm}</span>
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                    {motionSupported ? t.more.supported : t.more.unsupported}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {t.more.motionReason}
                </p>
              </div>
              <div className="py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{t.more.notifPerm}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      {getPermLabel(notifPerm)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRequestNotif()}
                      className="rounded-lg bg-zinc-100 px-3 py-1.5 font-bold text-zinc-900 dark:bg-zinc-800 dark:text-[#B8FF00]"
                    >
                      {t.more.request}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {t.more.notifReason}
                </p>
              </div>
            </div>
          </div>

          {/* Local Backup Export/Import */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216] space-y-3">
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
              {t.more.backupTitle}
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleExport()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-200 px-4 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:text-white"
              >
                <Download className="h-4 w-4" />
                {t.more.exportData}
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => void handleImport(e)}
              />
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-200 px-4 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:text-white"
              >
                <Upload className="h-4 w-4" />
                {t.more.importData}
              </button>
            </div>
            {backupNotice && (
              <p className="text-xs font-medium text-lime-700 dark:text-[#B8FF00]">
                {backupNotice}
              </p>
            )}
          </div>

          {/* Discreet version footer (7 taps opens protected Developer Mode) */}
          <button
            type="button"
            onClick={() => {
              const next = devTapCount + 1;
              if (next >= 7) {
                setDevTapCount(0);
                if (!devUnlocked) setShowDevPinModal(true);
              } else {
                setDevTapCount(next);
              }
            }}
            className="w-full py-2 text-center text-[11px] font-medium text-zinc-400 dark:text-zinc-600 select-none"
          >
            NOVA RUN 1.0.0
          </button>

          {/* Protected Developer Mode Diagnostics (invisible to regular users) */}
          {devUnlocked && (
            <div className="rounded-2xl border border-amber-500/40 bg-zinc-100 p-4 dark:bg-[#141419] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-400">
                  <Lock className="h-3.5 w-3.5" />
                  Developer Diagnostics
                </span>
                <button
                  type="button"
                  onClick={() => setDevUnlocked(false)}
                  className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                >
                  {t.common.close}
                </button>
              </div>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                <div className="flex justify-between py-1.5">
                  <span>Location API</span>
                  <span className="font-mono">{locPerm}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Motion Sensor</span>
                  <span className="font-mono">{String(motionSupported)}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Notifications</span>
                  <span className="font-mono">{notifPerm}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>WakeLock API</span>
                  <span className="font-mono">{String('wakeLock' in navigator)}</span>
                </div>
                <div className="flex justify-between py-1.5 items-center">
                  <span>Persistent Storage</span>
                  <button
                    type="button"
                    onClick={() => void handleRequestPersistentStorage()}
                    className="font-mono underline"
                  >
                    {String(storagePersisted)}
                  </button>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Saved Activities</span>
                  <span className="font-mono">{activities.length}</span>
                </div>
              </div>
              <div className="pt-2">
                <a
                  href="/nova-run-android.zip"
                  download="nova-run-android.zip"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-[11px] font-bold text-[#B8FF00] dark:bg-[#B8FF00] dark:text-[#09090B]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Android Studio Source (ZIP)
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {showDevPinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-xs rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#141419] space-y-3">
            <h4 className="text-sm font-bold text-zinc-950 dark:text-white">Developer Access</h4>
            <input
              type="password"
              inputMode="numeric"
              value={devPinInput}
              onChange={(e) => {
                setDevPinInput(e.target.value);
                setDevPinError(false);
              }}
              placeholder="PIN"
              className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
            {devPinError && <p className="text-xs text-red-500">Incorrect PIN</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (devPinInput === '1000') {
                    setDevUnlocked(true);
                    setShowDevPinModal(false);
                    setDevPinInput('');
                    setDevPinError(false);
                  } else {
                    setDevPinError(true);
                  }
                }}
                className="min-h-[40px] flex-1 rounded-xl bg-[#B8FF00] text-xs font-extrabold text-[#09090B]"
              >
                Unlock
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDevPinModal(false);
                  setDevPinInput('');
                  setDevPinError(false);
                }}
                className="min-h-[40px] flex-1 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#141419]">
            <p className="text-sm font-medium text-zinc-950 dark:text-white">
              {t.more.iosInstallHint}
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-[#B8FF00] text-xs font-extrabold text-[#09090B]"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
