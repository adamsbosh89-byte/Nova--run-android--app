import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Globe,
  Home,
  Moon,
  Music,
  Navigation,
  Settings,
  Sun,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import {
  deleteActivity as dbDeleteActivity,
  deleteChallenge as dbDeleteChallenge,
  getAllActivities,
  getAllChallenges,
  saveChallenge as dbSaveChallenge,
} from './db/novaDb';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useWorkoutTracker } from './hooks/useWorkoutTracker';
import { getStrings } from './i18n/strings';
import { AudioEngineProvider } from './services/audioEngine';
import {
  DEFAULT_SETTINGS,
  type ActivityMode,
  type ActivityRecord,
  type AppSettings,
  type Challenge,
  type TabId,
} from './types/nova';
import { ActivityScreen } from './components/ActivityScreen';
import { BrandLogo } from './components/BrandLogo';
import { HomeScreen } from './components/HomeScreen';
import { MiniPlayer } from './components/MiniPlayer';
import { MoreScreen } from './components/MoreScreen';
import { MusicScreen } from './components/MusicScreen';
import { TrackScreen } from './components/TrackScreen';

const SETTINGS_STORAGE_KEY = 'nova_run_settings_v1';

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      profile: {
        ...DEFAULT_SETTINGS.profile,
        ...(parsed.profile ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        ...patch,
        profile: patch.profile ? { ...prev.profile, ...patch.profile } : prev.profile,
      };
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Sync HTML dir, lang, theme class, and theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.language;
    root.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#09090B' : '#F8FAFC');
    }
  }, [settings.language, settings.theme]);

  const handleVolumePersist = useCallback(
    (volume: number) => updateSettings({ volume }),
    [updateSettings]
  );

  return (
    <AudioEngineProvider
      initialVolume={settings.volume}
      onVolumePersist={handleVolumePersist}
    >
      <NovaRunShell settings={settings} onUpdateSettings={updateSettings} />
    </AudioEngineProvider>
  );
}

function NovaRunShell({
  settings,
  onUpdateSettings,
}: {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}) {
  const t = getStrings(settings.language);
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [activitySubTab, setActivitySubTab] = useState<'history' | 'records' | 'stats'>('history');
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<ActivityRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [acts, chs] = await Promise.all([getAllActivities(), getAllChallenges()]);
      setActivities(acts);
      setChallenges(chs);
    } catch {
      // IndexedDB unavailable
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const handleActivitySaved = useCallback(
    (record: ActivityRecord) => {
      setActivities((prev) => [record, ...prev.filter((a) => a.id !== record.id)]);
      showToast(t.track.activitySaved);
    },
    [showToast, t.track.activitySaved]
  );

  const tracker = useWorkoutTracker({
    settings,
    onActivitySaved: handleActivitySaved,
  });

  const handleStartFromHome = (mode: ActivityMode) => {
    tracker.setMode(mode);
    setActiveTab('track');
  };

  const handleOpenActivityFromHome = (record: ActivityRecord) => {
    setSelectedActivity(record);
    setActivitySubTab('history');
    setActiveTab('activity');
  };

  const handleDeleteActivity = async (id: string) => {
    await dbDeleteActivity(id);
    setActivities((prev) => prev.filter((a) => a.id !== id));
  };

  const handleCreateChallenge = async (
    title: string,
    targetKm: number,
    mode: 'all' | ActivityMode
  ) => {
    const ch: Challenge = {
      id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      titleAr: title,
      titleEn: title,
      targetKm,
      mode,
      isDefault: false,
      createdAt: Date.now(),
      scope: 'cumulative',
    };
    await dbSaveChallenge(ch);
    setChallenges((prev) => [...prev, ch]);
  };

  const handleDeleteChallenge = async (id: string) => {
    await dbDeleteChallenge(id);
    setChallenges((prev) => prev.filter((c) => c.id !== id));
  };

  const navItems: { id: TabId; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'track', label: t.nav.track, icon: Navigation },
    { id: 'music', label: t.nav.music, icon: Music },
    { id: 'activity', label: t.nav.activity, icon: BarChart3 },
    { id: 'more', label: t.nav.more, icon: Settings },
  ];

  const isSessionActive = tracker.phase !== 'idle';

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-50 lg:flex">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-e lg:border-zinc-200 lg:bg-white lg:dark:border-zinc-800/80 lg:dark:bg-[#0C0C0F] lg:sticky lg:top-0 lg:h-screen">
        <div className="flex h-16 items-center px-6 border-b border-zinc-100 dark:border-zinc-800/70">
          <BrandLogo />
        </div>
        <nav className="flex-1 space-y-1 p-4" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-4 text-sm font-bold transition whitespace-nowrap ${
                  active
                    ? 'bg-[#B8FF00] text-[#09090B]'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
                {item.id === 'track' && isSessionActive && (
                  <span
                    className={`ms-auto h-2 w-2 rounded-full ${
                      active ? 'bg-[#09090B]' : 'bg-[#B8FF00] animate-pulse'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>
        <div className="border-t border-zinc-100 p-4 dark:border-zinc-800/70 flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ language: settings.language === 'ar' ? 'en' : 'ar' })
            }
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-3 text-xs font-bold text-zinc-800 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Globe className="h-3.5 w-3.5" />
            {settings.language === 'ar' ? 'EN' : 'AR'}
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            aria-label="Toggle theme"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-zinc-100 text-zinc-800 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Bar (<= 52px) */}
        <header className="sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-zinc-200/80 bg-zinc-50/90 px-4 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#09090B]/90 lg:hidden">
          <BrandLogo compact />
          <div className="flex items-center gap-1">
            {isSessionActive && activeTab !== 'track' && (
              <button
                type="button"
                onClick={() => setActiveTab('track')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#B8FF00] px-2.5 text-[11px] font-extrabold text-[#09090B]"
              >
                <Activity className="h-3.5 w-3.5" />
                {t.nav.track}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ language: settings.language === 'ar' ? 'en' : 'ar' })
              }
              aria-label="Switch language"
              className="flex h-10 min-w-[40px] items-center justify-center rounded-lg px-2 text-xs font-bold text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {settings.language === 'ar' ? 'EN' : 'AR'}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label="Toggle theme"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-24 sm:px-6 lg:py-8 lg:pb-10">
          {!isOnline && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>{t.offlineBanner}</span>
            </div>
          )}

          {activeTab !== 'music' && (
            <MiniPlayer onOpenMusic={() => setActiveTab('music')} />
          )}

          {activeTab === 'home' && (
            <HomeScreen
              settings={settings}
              activities={activities}
              recoveryDraft={tracker.recoveryDraft}
              onStartMode={handleStartFromHome}
              onOpenActivity={handleOpenActivityFromHome}
              onRestoreDraft={async () => {
                await tracker.restoreRecoveryDraft();
                setActiveTab('track');
              }}
              onDiscardDraft={() => void tracker.discardRecoveryDraft()}
              onOpenRecords={() => {
                setActivitySubTab('records');
                setActiveTab('activity');
              }}
            />
          )}

          {activeTab === 'track' && (
            <TrackScreen
              settings={settings}
              tracker={tracker}
              onToggleVoiceCoach={() =>
                onUpdateSettings({ voiceCoachEnabled: !settings.voiceCoachEnabled })
              }
              onActivityFinished={() => {
                setActivitySubTab('history');
                setActiveTab('activity');
              }}
            />
          )}

          {activeTab === 'music' && <MusicScreen settings={settings} />}

          {activeTab === 'activity' && (
            <ActivityScreen
              key={activitySubTab}
              settings={settings}
              activities={activities}
              initialSubTab={activitySubTab}
              selectedActivity={selectedActivity}
              onSelectActivity={setSelectedActivity}
              onDeleteActivity={handleDeleteActivity}
            />
          )}

          {activeTab === 'more' && (
            <MoreScreen
              settings={settings}
              onUpdateSettings={onUpdateSettings}
              challenges={challenges}
              onCreateChallenge={handleCreateChallenge}
              onDeleteChallenge={handleDeleteChallenge}
              activities={activities}
              onImportedData={refreshData}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (<= 64px) */}
      <nav
        aria-label="Bottom navigation"
        className="fixed bottom-0 inset-x-0 z-40 grid h-[60px] grid-cols-5 items-center border-t border-zinc-200 bg-white/95 px-1 backdrop-blur-md pb-safe dark:border-zinc-800 dark:bg-[#09090B]/95 lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl transition ${
                active
                  ? 'text-lime-700 dark:text-[#B8FF00]'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.5 : 2} />
              <span className="text-[10px] font-bold leading-none truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Saved Activity Toast */}
      {toast && (
        <div className="fixed bottom-20 inset-x-4 z-50 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-2xl bg-[#B8FF00] px-4 py-3 text-xs font-extrabold text-[#09090B] shadow-xl lg:bottom-6">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
