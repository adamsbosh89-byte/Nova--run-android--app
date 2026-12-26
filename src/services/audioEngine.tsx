import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  deletePlaylist as dbDeletePlaylist,
  deleteTrack as dbDeleteTrack,
  getAllPlaylists,
  getAllTracks,
  getTrackBlob,
  getTrackCoverBlob,
  savePlaylist as dbSavePlaylist,
  saveTrack as dbSaveTrack,
} from '../db/novaDb';
import { ASSET_PATHS, type AudioTrackMeta, type Playlist } from '../types/nova';

interface AudioContextValue {
  tracks: AudioTrackMeta[];
  playlists: Playlist[];
  coverUrls: Record<string, string>;
  currentTrack: AudioTrackMeta | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  activeQueueIds: string[];
  importError: string | null;
  isImporting: boolean;
  importFiles: (files: FileList | File[]) => Promise<number>;
  playTrack: (trackId: string, queueIds?: string[]) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  pause: () => void;
  playNext: () => Promise<void>;
  playPrev: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  removeTrack: (id: string) => Promise<void>;
  createPlaylist: (name: string) => Promise<Playlist>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  playPlaylist: (playlistId: string) => Promise<void>;
}

const AudioEngineContext = createContext<AudioContextValue | null>(null);

function parseFilenameMetadata(filename: string): { title: string; artist: string } {
  const cleaned = filename.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < cleaned.length - 3) {
    return {
      artist: cleaned.slice(0, dashIdx).trim(),
      title: cleaned.slice(dashIdx + 3).trim(),
    };
  }
  return {
    title: cleaned || 'Local Track',
    artist: '',
  };
}

function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    const cleanup = () => {
      audio.src = '';
      URL.revokeObjectURL(url);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(0);
    }, 4000);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}

export function AudioEngineProvider({
  children,
  initialVolume,
  onVolumePersist,
}: {
  children: ReactNode;
  initialVolume: number;
  onVolumePersist: (vol: number) => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentObjectUrlRef = useRef<string | null>(null);

  const [tracks, setTracks] = useState<AudioTrackMeta[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [activeQueueIds, setActiveQueueIds] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(initialVolume);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? null,
    [tracks, currentTrackId]
  );

  // Load saved library & covers on mount
  useEffect(() => {
    let mounted = true;
    const createdUrls: string[] = [];

    (async () => {
      try {
        const [loadedTracks, loadedPlaylists] = await Promise.all([
          getAllTracks(),
          getAllPlaylists(),
        ]);
        if (!mounted) return;
        setTracks(loadedTracks);
        setPlaylists(loadedPlaylists);
        setActiveQueueIds(loadedTracks.map((t) => t.id));

        const covers: Record<string, string> = {};
        for (const t of loadedTracks) {
          if (t.hasCover) {
            const blob = await getTrackCoverBlob(t.id);
            if (blob && mounted) {
              const u = URL.createObjectURL(blob);
              createdUrls.push(u);
              covers[t.id] = u;
            }
          }
        }
        if (mounted) setCoverUrls(covers);
      } catch {
        // IndexedDB unavailable
      }
    })();

    return () => {
      mounted = false;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Create persistent audio element once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = volume;
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
      if (currentObjectUrlRef.current) {
        URL.revokeObjectURL(currentObjectUrlRef.current);
        currentObjectUrlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playTrack = useCallback(
    async (trackId: string, queueIds?: string[]) => {
      const audio = audioRef.current;
      if (!audio) return;

      const blob = await getTrackBlob(trackId);
      if (!blob) return;

      if (queueIds && queueIds.length > 0) {
        setActiveQueueIds(queueIds);
      }

      if (currentObjectUrlRef.current) {
        URL.revokeObjectURL(currentObjectUrlRef.current);
      }
      const objectUrl = URL.createObjectURL(blob);
      currentObjectUrlRef.current = objectUrl;

      audio.src = objectUrl;
      audio.load();
      setCurrentTrackId(trackId);
      setCurrentTime(0);

      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    },
    []
  );

  const playNext = useCallback(async () => {
    const queue = activeQueueIds.length > 0 ? activeQueueIds : tracks.map((t) => t.id);
    if (queue.length === 0) return;

    if (shuffle && queue.length > 1) {
      const candidates = queue.filter((id) => id !== currentTrackId);
      const nextId = candidates[Math.floor(Math.random() * candidates.length)];
      await playTrack(nextId, queue);
      return;
    }

    const idx = currentTrackId ? queue.indexOf(currentTrackId) : -1;
    if (idx === -1) {
      await playTrack(queue[0], queue);
      return;
    }
    if (idx + 1 < queue.length) {
      await playTrack(queue[idx + 1], queue);
    } else if (repeatMode === 'all') {
      await playTrack(queue[0], queue);
    } else {
      audioRef.current?.pause();
      setIsPlaying(false);
    }
  }, [activeQueueIds, tracks, shuffle, currentTrackId, repeatMode, playTrack]);

  const playPrev = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const queue = activeQueueIds.length > 0 ? activeQueueIds : tracks.map((t) => t.id);
    if (queue.length === 0) return;
    const idx = currentTrackId ? queue.indexOf(currentTrackId) : 0;
    const prevIdx = (idx - 1 + queue.length) % queue.length;
    await playTrack(queue[prevIdx], queue);
  }, [activeQueueIds, tracks, currentTrackId, playTrack]);

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrackId) {
      if (tracks.length > 0) {
        await playTrack(tracks[0].id, tracks.map((t) => t.id));
      }
      return;
    }

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [currentTrackId, tracks, playTrack]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    const clamped = Math.max(0, Math.min(seconds, audio.duration || seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      setVolumeState(clamped);
      if (audioRef.current) audioRef.current.volume = clamped;
      onVolumePersist(clamped);
    },
    [onVolumePersist]
  );

  // Bind audio element events
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onDur = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (repeatMode === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        void playNext();
      }
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onDur);
    audio.addEventListener('durationchange', onDur);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onDur);
      audio.removeEventListener('durationchange', onDur);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [playNext, repeatMode]);

  // Wire MediaSession API for Android lock-screen & notification shade controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!currentTrack) {
      navigator.mediaSession.metadata = null;
      return;
    }

    const artworkSrc = coverUrls[currentTrack.id] ?? ASSET_PATHS.musicCover;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || 'NOVA MUSIC',
        album: currentTrack.album || 'Local Library',
        artwork: [
          { src: artworkSrc, sizes: '512x512', type: artworkSrc.startsWith('blob:') ? 'image/*' : 'image/jpeg' },
        ],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      navigator.mediaSession.setActionHandler('play', () => {
        audioRef.current?.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        void playPrev();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        void playNext();
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          seek(details.seekTime);
        }
      });
    } catch {
      // Ignore browsers with partial MediaSession support
    }
  }, [currentTrack, coverUrls, isPlaying, playNext, playPrev, seek]);

  const importFiles = useCallback(async (files: FileList | File[]) => {
    setIsImporting(true);
    setImportError(null);
    const list = Array.from(files);
    const added: AudioTrackMeta[] = [];

    try {
      for (const file of list) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(file.name)) {
          continue;
        }
        const id = `trk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const { title, artist } = parseFilenameMetadata(file.name);
        const dur = await readAudioDuration(file);
        const meta: AudioTrackMeta = {
          id,
          title,
          artist,
          album: 'Local Device',
          durationSec: dur,
          mimeType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
          addedAt: Date.now(),
          hasCover: false,
        };
        await dbSaveTrack(meta, file);
        added.push(meta);
      }

      if (added.length > 0) {
        const refreshed = await getAllTracks();
        setTracks(refreshed);
        setActiveQueueIds((prev) => [...added.map((a) => a.id), ...prev]);
      }
      return added.length;
    } catch {
      setImportError('Failed to save one or more audio files in local browser storage.');
      return added.length;
    } finally {
      setIsImporting(false);
    }
  }, []);

  const removeTrack = useCallback(
    async (id: string) => {
      if (currentTrackId === id) {
        audioRef.current?.pause();
        setCurrentTrackId(null);
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
      }
      await dbDeleteTrack(id);
      setTracks((prev) => prev.filter((t) => t.id !== id));
      setActiveQueueIds((prev) => prev.filter((tId) => tId !== id));
      setPlaylists((prev) =>
        prev.map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((tId) => tId !== id) }))
      );
      setCoverUrls((prev) => {
        if (!prev[id]) return prev;
        URL.revokeObjectURL(prev[id]);
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    [currentTrackId]
  );

  const createPlaylist = useCallback(async (name: string) => {
    const pl: Playlist = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      trackIds: [],
      createdAt: Date.now(),
    };
    await dbSavePlaylist(pl);
    setPlaylists((prev) => [pl, ...prev]);
    return pl;
  }, []);

  const deletePlaylist = useCallback(async (id: string) => {
    await dbDeletePlaylist(id);
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target || target.trackIds.includes(trackId)) return;
      const updated = { ...target, trackIds: [...target.trackIds, trackId] };
      await dbSavePlaylist(updated);
      setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
    },
    [playlists]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      const updated = { ...target, trackIds: target.trackIds.filter((id) => id !== trackId) };
      await dbSavePlaylist(updated);
      setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
    },
    [playlists]
  );

  const playPlaylist = useCallback(
    async (playlistId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target || target.trackIds.length === 0) return;
      await playTrack(target.trackIds[0], target.trackIds);
    },
    [playlists, playTrack]
  );

  const value = useMemo<AudioContextValue>(
    () => ({
      tracks,
      playlists,
      coverUrls,
      currentTrack,
      currentTrackId,
      isPlaying,
      currentTime,
      duration,
      volume,
      shuffle,
      repeatMode,
      activeQueueIds,
      importError,
      isImporting,
      importFiles,
      playTrack,
      togglePlayPause,
      pause,
      playNext,
      playPrev,
      seek,
      setVolume,
      toggleShuffle: () => setShuffle((s) => !s),
      cycleRepeat: () =>
        setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off')),
      removeTrack,
      createPlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      playPlaylist,
    }),
    [
      tracks,
      playlists,
      coverUrls,
      currentTrack,
      currentTrackId,
      isPlaying,
      currentTime,
      duration,
      volume,
      shuffle,
      repeatMode,
      activeQueueIds,
      importError,
      isImporting,
      importFiles,
      playTrack,
      togglePlayPause,
      pause,
      playNext,
      playPrev,
      seek,
      setVolume,
      removeTrack,
      createPlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      playPlaylist,
    ]
  );

  return <AudioEngineContext.Provider value={value}>{children}</AudioEngineContext.Provider>;
}

export function useAudioEngine() {
  const ctx = useContext(AudioEngineContext);
  if (!ctx) throw new Error('useAudioEngine must be used inside AudioEngineProvider');
  return ctx;
}
