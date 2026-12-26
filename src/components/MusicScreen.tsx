import { useRef, useState } from 'react';
import {
  FolderPlus,
  ListMusic,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  Music2,
} from 'lucide-react';
import { getStrings } from '../i18n/strings';
import { useAudioEngine } from '../services/audioEngine';
import { ASSET_PATHS, type AppSettings } from '../types/nova';
import { formatDuration } from '../utils/metrics';

export function MusicScreen({ settings }: { settings: AppSettings }) {
  const t = getStrings(settings.language);
  const audio = useAudioEngine();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [view, setView] = useState<'tracks' | 'playlists'>('tracks');
  const [newPlName, setNewPlName] = useState('');
  const [selectedPlId, setSelectedPlId] = useState<string | null>(null);
  const [assignTrackId, setAssignTrackId] = useState<string | null>(null);

  const selectedPlaylist = audio.playlists.find((p) => p.id === selectedPlId) ?? null;
  const cover =
    audio.currentTrack && audio.coverUrls[audio.currentTrack.id]
      ? audio.coverUrls[audio.currentTrack.id]
      : ASSET_PATHS.musicCover;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await audio.importFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const pl = await audio.createPlaylist(newPlName);
    setNewPlName('');
    setSelectedPlId(pl.id);
  };

  return (
    <div className="space-y-5">
      {/* Header + Local Importer */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-zinc-950 dark:text-white">
            {t.music.title}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{t.music.subtitle}</p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />
          <button
            type="button"
            disabled={audio.isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B8FF00] px-4 py-2 text-xs font-extrabold text-[#09090B] transition hover:bg-[#a9ec00] active:scale-95 disabled:opacity-60 whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" />
            {audio.isImporting ? '...' : t.music.importFiles}
          </button>
        </div>
      </div>

      {audio.importError && (
        <div className="rounded-2xl border border-red-500/30 bg-red-50 p-3 text-xs text-red-800 dark:bg-red-950/30 dark:text-red-200">
          {audio.importError}
        </div>
      )}

      {/* Main Split: Now Playing Card + Library/Playlists */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Now Playing Player Card */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216] lg:col-span-5">
          <div className="mx-auto aspect-square w-full max-w-[260px] overflow-hidden rounded-2xl bg-zinc-950">
            <img
              src={cover}
              alt={audio.currentTrack?.title ?? 'NOVA MUSIC'}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="mt-4 text-center">
            <p className="text-[11px] font-medium text-lime-700 dark:text-[#B8FF00]">
              {t.music.nowPlaying}
            </p>
            <h2 className="mt-1 truncate text-lg font-bold text-zinc-950 dark:text-white">
              {audio.currentTrack?.title ?? t.music.noTracks}
            </h2>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {audio.currentTrack
                ? audio.currentTrack.artist || t.music.unknownArtist
                : t.music.subtitle}
            </p>
          </div>

          {/* Seek Bar */}
          <div className="mt-4 space-y-1.5">
            <input
              type="range"
              className="nova-range w-full"
              min={0}
              max={audio.duration > 0 ? audio.duration : 100}
              step={0.5}
              value={audio.currentTime}
              disabled={!audio.currentTrack}
              onChange={(e) => audio.seek(Number(e.target.value))}
              aria-label="Seek audio position"
            />
            <div className="flex justify-between font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
              <span>{formatDuration(audio.currentTime)}</span>
              <span>{formatDuration(audio.duration)}</span>
            </div>
          </div>

          {/* Playback Controls */}
          <div className="mt-4 flex items-center justify-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={audio.toggleShuffle}
              aria-label={t.music.shuffle}
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
                audio.shuffle
                  ? 'bg-zinc-100 text-lime-700 dark:bg-zinc-800 dark:text-[#B8FF00]'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
              }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void audio.playPrev()}
              aria-label={t.music.prev}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-900 hover:bg-zinc-100 dark:text-white dark:hover:bg-zinc-800 transition active:scale-95"
            >
              <SkipBack className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => void audio.togglePlayPause()}
              aria-label={audio.isPlaying ? t.music.pause : t.music.play}
              disabled={audio.tracks.length === 0}
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#B8FF00] text-[#09090B] transition hover:bg-[#a9ec00] active:scale-95 disabled:opacity-40"
            >
              {audio.isPlaying ? (
                <Pause className="h-6 w-6 fill-current" />
              ) : (
                <Play className="h-6 w-6 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void audio.playNext()}
              aria-label={t.music.next}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-900 hover:bg-zinc-100 dark:text-white dark:hover:bg-zinc-800 transition active:scale-95"
            >
              <SkipForward className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={audio.cycleRepeat}
              aria-label={t.music.repeat}
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
                audio.repeatMode !== 'off'
                  ? 'bg-zinc-100 text-lime-700 dark:bg-zinc-800 dark:text-[#B8FF00]'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
              }`}
            >
              {audio.repeatMode === 'one' ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Volume Control */}
          <div className="mt-5 flex items-center gap-3">
            <Volume2 className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <input
              type="range"
              className="nova-range flex-1"
              min={0}
              max={1}
              step={0.02}
              value={audio.volume}
              onChange={(e) => audio.setVolume(Number(e.target.value))}
              aria-label={t.music.volume}
            />
            <span className="w-9 text-end font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
              {Math.round(audio.volume * 100)}%
            </span>
          </div>

          <p className="mt-4 border-t border-zinc-100 pt-3 text-[11px] leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            {t.music.mediaSessionNote}
          </p>
        </div>

        {/* Tracks & Local Playlists Panel */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#121216] lg:col-span-7">
          <div className="mb-4 flex items-center gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setView('tracks')}
              className={`flex-1 min-h-[40px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
                view === 'tracks'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-[#B8FF00]'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {t.music.queue} ({audio.tracks.length})
            </button>
            <button
              type="button"
              onClick={() => setView('playlists')}
              className={`flex-1 min-h-[40px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
                view === 'playlists'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-[#B8FF00]'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {t.music.playlists} ({audio.playlists.length})
            </button>
          </div>

          {view === 'tracks' ? (
            audio.tracks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400 dark:bg-zinc-900">
                  <Music2 className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-bold text-zinc-950 dark:text-white">
                  {t.music.noTracks}
                </p>
                <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {t.music.noTracksHint}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {audio.tracks.map((track) => {
                  const active = audio.currentTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      className="flex items-center gap-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void audio.playTrack(
                            track.id,
                            audio.tracks.map((tr) => tr.id)
                          )
                        }
                        className="flex min-w-0 flex-1 items-center gap-3 text-start"
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            active
                              ? 'bg-[#B8FF00] text-[#09090B]'
                              : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400'
                          }`}
                        >
                          {active && audio.isPlaying ? (
                            <Pause className="h-4 w-4 fill-current" />
                          ) : (
                            <Play className="h-4 w-4 fill-current" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-sm font-semibold ${
                              active
                                ? 'text-lime-700 dark:text-[#B8FF00]'
                                : 'text-zinc-950 dark:text-white'
                            }`}
                          >
                            {track.title}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {track.artist || t.music.unknownArtist} ·{' '}
                            {formatDuration(track.durationSec)}
                          </p>
                        </div>
                      </button>

                      {audio.playlists.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setAssignTrackId(assignTrackId === track.id ? null : track.id)
                          }
                          title={t.music.addToPlaylist}
                          aria-label={t.music.addToPlaylist}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <ListMusic className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void audio.removeTrack(track.id)}
                        title={t.music.delete}
                        aria-label={t.music.delete}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-4">
              <form onSubmit={(e) => void handleCreatePlaylist(e)} className="flex gap-2">
                <input
                  type="text"
                  value={newPlName}
                  onChange={(e) => setNewPlName(e.target.value)}
                  placeholder={t.music.playlistNamePlaceholder}
                  className="min-h-[44px] flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-950 outline-none focus:border-lime-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:focus:border-[#B8FF00]"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#B8FF00] px-4 text-xs font-extrabold text-[#09090B] transition active:scale-95 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  {t.music.createPlaylist}
                </button>
              </form>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {audio.playlists.map((pl) => {
                  const selected = selectedPlId === pl.id;
                  return (
                    <div
                      key={pl.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border p-3 transition ${
                        selected
                          ? 'border-lime-600 bg-lime-50 dark:border-[#B8FF00]/60 dark:bg-zinc-900'
                          : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedPlId(pl.id)}
                        className="min-w-0 flex-1 text-start"
                      >
                        <p className="truncate text-sm font-bold text-zinc-950 dark:text-white">
                          {pl.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {pl.trackIds.length} tracks
                        </p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {pl.trackIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void audio.playPlaylist(pl.id)}
                            aria-label={t.music.play}
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#B8FF00] text-[#09090B]"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedPlId === pl.id) setSelectedPlId(null);
                            void audio.deletePlaylist(pl.id);
                          }}
                          aria-label={t.music.delete}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:text-red-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedPlaylist && (
                <div className="border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <h4 className="mb-2 text-xs font-bold text-zinc-950 dark:text-white">
                    {selectedPlaylist.name}
                  </h4>
                  {selectedPlaylist.trackIds.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {t.music.emptyPlaylist}
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {selectedPlaylist.trackIds.map((tid) => {
                        const tr = audio.tracks.find((x) => x.id === tid);
                        if (!tr) return null;
                        return (
                          <div key={tid} className="flex items-center justify-between py-2">
                            <button
                              type="button"
                              onClick={() =>
                                void audio.playTrack(tid, selectedPlaylist.trackIds)
                              }
                              className="min-w-0 flex-1 text-start text-sm font-medium text-zinc-950 dark:text-white truncate"
                            >
                              {tr.title}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void audio.removeTrackFromPlaylist(selectedPlaylist.id, tid)
                              }
                              className="ms-2 text-xs font-semibold text-red-600 dark:text-red-400"
                            >
                              {t.music.removeFromPlaylist}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Add-to-Playlist Sheet */}
      {assignTrackId && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#141419]">
            <h3 className="text-base font-bold text-zinc-950 dark:text-white">
              {t.music.addToPlaylist}
            </h3>
            <div className="mt-3 space-y-2">
              {audio.playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={async () => {
                    await audio.addTrackToPlaylist(pl.id, assignTrackId);
                    setAssignTrackId(null);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-zinc-200 px-3 text-sm font-medium text-zinc-950 hover:border-lime-600 dark:border-zinc-800 dark:text-white dark:hover:border-[#B8FF00]"
                >
                  <span className="truncate">{pl.name}</span>
                  <Plus className="h-4 w-4 text-lime-700 dark:text-[#B8FF00]" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setAssignTrackId(null)}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-zinc-100 text-xs font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
