import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  ActiveSessionDraft,
  ActivityRecord,
  AudioTrackMeta,
  Challenge,
  Playlist,
} from '../types/nova';

interface NovaRunDBSchema extends DBSchema {
  activities: {
    key: string;
    value: ActivityRecord;
    indexes: { 'by-startedAt': number; 'by-mode': string };
  };
  session: {
    key: string;
    value: ActiveSessionDraft;
  };
  challenges: {
    key: string;
    value: Challenge;
  };
  tracks: {
    key: string;
    value: AudioTrackMeta;
  };
  trackBlobs: {
    key: string;
    value: Blob;
  };
  trackCovers: {
    key: string;
    value: Blob;
  };
  playlists: {
    key: string;
    value: Playlist;
  };
}

const DB_NAME = 'nova-run-db';
const DB_VERSION = 1;
const ACTIVE_SESSION_KEY = 'current';

let dbPromise: Promise<IDBPDatabase<NovaRunDBSchema>> | null = null;

export function getDb(): Promise<IDBPDatabase<NovaRunDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<NovaRunDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('activities')) {
          const store = db.createObjectStore('activities', { keyPath: 'id' });
          store.createIndex('by-startedAt', 'startedAt');
          store.createIndex('by-mode', 'mode');
        }
        if (!db.objectStoreNames.contains('session')) {
          db.createObjectStore('session');
        }
        if (!db.objectStoreNames.contains('challenges')) {
          db.createObjectStore('challenges', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('trackBlobs')) {
          db.createObjectStore('trackBlobs');
        }
        if (!db.objectStoreNames.contains('trackCovers')) {
          db.createObjectStore('trackCovers');
        }
        if (!db.objectStoreNames.contains('playlists')) {
          db.createObjectStore('playlists', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

const DEFAULT_CHALLENGES: Challenge[] = [
  {
    id: 'default-5km',
    titleAr: 'تحدي 5 كيلومتر',
    titleEn: '5 KM Challenge',
    targetKm: 5,
    mode: 'all',
    isDefault: true,
    createdAt: 1,
    scope: 'cumulative',
  },
  {
    id: 'default-10km',
    titleAr: 'تحدي 10 كيلومتر',
    titleEn: '10 KM Challenge',
    targetKm: 10,
    mode: 'all',
    isDefault: true,
    createdAt: 2,
    scope: 'cumulative',
  },
  {
    id: 'default-21km',
    titleAr: 'تحدي نصف الماراثون 21 KM',
    titleEn: '21 KM Half Marathon',
    targetKm: 21,
    mode: 'all',
    isDefault: true,
    createdAt: 3,
    scope: 'cumulative',
  },
  {
    id: 'default-42km',
    titleAr: 'تحدي الماراثون 42 KM',
    titleEn: '42 KM Marathon',
    targetKm: 42,
    mode: 'all',
    isDefault: true,
    createdAt: 4,
    scope: 'cumulative',
  },
];

// Activities
export async function getAllActivities(): Promise<ActivityRecord[]> {
  const db = await getDb();
  const list = await db.getAll('activities');
  return list.sort((a, b) => b.startedAt - a.startedAt);
}

export async function saveActivity(record: ActivityRecord): Promise<void> {
  const db = await getDb();
  await db.put('activities', record);
}

export async function deleteActivity(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('activities', id);
}

// Active session crash recovery
export async function saveActiveSession(draft: ActiveSessionDraft): Promise<void> {
  const db = await getDb();
  await db.put('session', draft, ACTIVE_SESSION_KEY);
}

export async function getActiveSession(): Promise<ActiveSessionDraft | undefined> {
  const db = await getDb();
  return db.get('session', ACTIVE_SESSION_KEY);
}

export async function clearActiveSession(): Promise<void> {
  const db = await getDb();
  await db.delete('session', ACTIVE_SESSION_KEY);
}

// Challenges
export async function getAllChallenges(): Promise<Challenge[]> {
  const db = await getDb();
  let list = await db.getAll('challenges');
  if (list.length === 0) {
    const tx = db.transaction('challenges', 'readwrite');
    for (const c of DEFAULT_CHALLENGES) {
      await tx.store.put(c);
    }
    await tx.done;
    list = DEFAULT_CHALLENGES;
  }
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveChallenge(challenge: Challenge): Promise<void> {
  const db = await getDb();
  await db.put('challenges', challenge);
}

export async function deleteChallenge(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('challenges', id);
}

// Local Audio Tracks
export async function getAllTracks(): Promise<AudioTrackMeta[]> {
  const db = await getDb();
  const list = await db.getAll('tracks');
  return list.sort((a, b) => b.addedAt - a.addedAt);
}

export async function saveTrack(
  meta: AudioTrackMeta,
  audioBlob: Blob,
  coverBlob?: Blob | null
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['tracks', 'trackBlobs', 'trackCovers'], 'readwrite');
  await tx.objectStore('tracks').put(meta);
  await tx.objectStore('trackBlobs').put(audioBlob, meta.id);
  if (coverBlob) {
    await tx.objectStore('trackCovers').put(coverBlob, meta.id);
  }
  await tx.done;
}

export async function getTrackBlob(id: string): Promise<Blob | undefined> {
  const db = await getDb();
  return db.get('trackBlobs', id);
}

export async function getTrackCoverBlob(id: string): Promise<Blob | undefined> {
  const db = await getDb();
  return db.get('trackCovers', id);
}

export async function deleteTrack(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['tracks', 'trackBlobs', 'trackCovers', 'playlists'], 'readwrite');
  await tx.objectStore('tracks').delete(id);
  await tx.objectStore('trackBlobs').delete(id);
  await tx.objectStore('trackCovers').delete(id);
  const playlists = await tx.objectStore('playlists').getAll();
  for (const pl of playlists) {
    if (pl.trackIds.includes(id)) {
      await tx.objectStore('playlists').put({
        ...pl,
        trackIds: pl.trackIds.filter((t) => t !== id),
      });
    }
  }
  await tx.done;
}

// Playlists
export async function getAllPlaylists(): Promise<Playlist[]> {
  const db = await getDb();
  const list = await db.getAll('playlists');
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function savePlaylist(playlist: Playlist): Promise<void> {
  const db = await getDb();
  await db.put('playlists', playlist);
}

export async function deletePlaylist(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('playlists', id);
}

// Export / Import backup (excludes large audio blobs)
export async function exportActivitiesBackup(): Promise<string> {
  const [activities, challenges, playlists] = await Promise.all([
    getAllActivities(),
    getAllChallenges(),
    getAllPlaylists(),
  ]);
  return JSON.stringify(
    {
      app: 'NOVA RUN',
      version: 1,
      exportedAt: Date.now(),
      activities,
      challenges,
      playlists,
    },
    null,
    2
  );
}

export async function importActivitiesBackup(json: string): Promise<number> {
  const parsed = JSON.parse(json) as {
    activities?: ActivityRecord[];
    challenges?: Challenge[];
  };
  const db = await getDb();
  let count = 0;
  if (Array.isArray(parsed.activities)) {
    const tx = db.transaction('activities', 'readwrite');
    for (const act of parsed.activities) {
      if (act && typeof act.id === 'string' && typeof act.distanceKm === 'number') {
        await tx.store.put(act);
        count += 1;
      }
    }
    await tx.done;
  }
  if (Array.isArray(parsed.challenges)) {
    const tx = db.transaction('challenges', 'readwrite');
    for (const ch of parsed.challenges) {
      if (ch && typeof ch.id === 'string' && typeof ch.targetKm === 'number') {
        await tx.store.put(ch);
      }
    }
    await tx.done;
  }
  return count;
}
