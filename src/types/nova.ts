export type ActivityMode = 'walk' | 'run';
export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light';
export type TabId = 'home' | 'track' | 'music' | 'activity' | 'more';

export interface GpsPoint {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
  speed?: number | null;
  altitude?: number | null;
}

export interface KmSplit {
  km: number;
  durationSec: number;
  paceSecPerKm: number;
  avgSpeedKmh: number;
  completedAt: number;
}

export type GpsSignalStatus =
  | 'idle'
  | 'searching'
  | 'good'
  | 'fair'
  | 'weak'
  | 'lost'
  | 'denied'
  | 'unavailable';

export type StepSensorStatus =
  | 'idle'
  | 'active'
  | 'permission_required'
  | 'denied'
  | 'unavailable';

export interface ActivityRecord {
  id: string;
  mode: ActivityMode;
  title: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  distanceKm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  avgPaceSecPerKm: number | null;
  bestPaceSecPerKm: number | null;
  steps: number;
  calories: number;
  route: GpsPoint[];
  splits: KmSplit[];
  stepSource: 'device_motion' | 'unavailable';
  gpsRejectedPoints: number;
  avgGpsAccuracyM: number | null;
}

export interface ActiveSessionDraft {
  id: string;
  mode: ActivityMode;
  status: 'running' | 'paused';
  startedAt: number;
  lastUpdatedAt: number;
  elapsedSec: number;
  distanceKm: number;
  maxSpeedKmh: number;
  steps: number;
  route: GpsPoint[];
  splits: KmSplit[];
  lastSplitKm: number;
  lastSplitElapsedSec: number;
  gpsRejectedPoints: number;
  accuracySum: number;
  accuracyCount: number;
}

export interface Challenge {
  id: string;
  titleAr: string;
  titleEn: string;
  targetKm: number;
  mode: 'all' | ActivityMode;
  isDefault: boolean;
  createdAt: number;
  completedAt?: number | null;
  scope: 'single' | 'cumulative';
}

export interface AudioTrackMeta {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  mimeType: string;
  sizeBytes: number;
  addedAt: number;
  hasCover: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
}

export interface UserProfile {
  name: string;
  avatarDataUrl: string | null;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
}

export interface AppSettings {
  language: Language;
  theme: ThemeMode;
  voiceCoachEnabled: boolean;
  voiceIntervalKm: number;
  gpsMaxAccuracyM: number;
  dailyStepGoal: number;
  dailyDistanceGoalKm: number;
  volume: number;
  notificationsEnabled: boolean;
  profile: UserProfile;
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'ar',
  theme: 'dark',
  voiceCoachEnabled: true,
  voiceIntervalKm: 1,
  gpsMaxAccuracyM: 35,
  dailyStepGoal: 8000,
  dailyDistanceGoalKm: 5,
  volume: 0.9,
  notificationsEnabled: false,
  profile: {
    name: '',
    avatarDataUrl: null,
    age: null,
    heightCm: null,
    weightKg: null,
  },
};

export const ASSET_PATHS = {
  icon: '/src/assets/images/nova_run_icon_1798175940766.jpg',
  hero: '/src/assets/images/nova_run_hero_1798175941802.jpg',
  musicCover: '/src/assets/images/nova_music_cover_1798175942336.jpg',
};
