import { Pause, Play, SkipForward, Music2 } from 'lucide-react';
import { useAudioEngine } from '../services/audioEngine';
import { ASSET_PATHS } from '../types/nova';

export function MiniPlayer({ onOpenMusic }: { onOpenMusic: () => void }) {
  const { currentTrack, coverUrls, isPlaying, togglePlayPause, playNext, currentTime, duration } =
    useAudioEngine();

  if (!currentTrack) return null;

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const cover = coverUrls[currentTrack.id] ?? ASSET_PATHS.musicCover;

  return (
    <div className="mb-3 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141419]">
      <div className="h-[2px] w-full bg-zinc-200 dark:bg-zinc-800">
        <div
          className="h-full bg-lime-600 dark:bg-[#B8FF00] transition-all duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-center gap-3 px-3 py-2">
        <button
          type="button"
          onClick={onOpenMusic}
          className="flex min-w-0 flex-1 items-center gap-3 text-start"
        >
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-zinc-900">
            <img
              src={cover}
              alt={currentTrack.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            {!cover && <Music2 className="h-5 w-5 text-[#B8FF00]" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
              {currentTrack.title}
            </p>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {currentTrack.artist || 'NOVA MUSIC'}
            </p>
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#B8FF00] text-[#09090B] transition active:scale-95"
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => void playNext()}
            aria-label="Next track"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 transition active:scale-95"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
