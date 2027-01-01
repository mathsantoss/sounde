import { useMemo, useState } from 'react';
import { Music2, Pause, Play, Search, Sparkles } from 'lucide-react';
import { REAL_SONGS, type RealSongPreset } from '@sounde/shared';
import type { StringPresetLayout } from '@sounde/ar-engine';
import { loadCustomSongs } from '@/features/audio/customSongsStorage';
import { DraggablePanel } from '@/features/ar/components/DraggablePanel';
import { cn } from '@/lib/utils';

const LAYOUT_OPTIONS: Array<{ id: StringPresetLayout; label: string }> = [
  { id: 'columns', label: '2 Colunas' },
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'diagonal', label: 'Diagonal' },
];

export interface SongStringsDrawerProps {
  visible: boolean;
  activeSongId: string | null;
  layout: StringPresetLayout;
  guideEnabled: boolean;
  autoPlaying: boolean;
  onChangeLayout: (layout: StringPresetLayout) => void;
  onToggleGuide: () => void;
  onToggleAutoPlay: () => void;
  onLoadSong: (song: RealSongPreset, layout: StringPresetLayout) => void;
  onClose: () => void;
}

export function SongStringsDrawer({
  visible,
  activeSongId,
  layout,
  guideEnabled,
  autoPlaying,
  onChangeLayout,
  onToggleGuide,
  onToggleAutoPlay,
  onLoadSong,
  onClose,
}: SongStringsDrawerProps) {
  const [query, setQuery] = useState('');

  const allSongs = useMemo(() => {
    const custom = loadCustomSongs();
    const builtInIds = new Set(REAL_SONGS.map((s) => s.id));
    return [...custom.filter((s) => !builtInIds.has(s.id)), ...REAL_SONGS];
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allSongs;
    return allSongs.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.composer.toLowerCase().includes(q) ||
        s.keySignature.toLowerCase().includes(q) ||
        s.mood.toLowerCase().includes(q),
    );
  }, [allSongs, query]);

  if (!visible) return null;

  return (
    <DraggablePanel
      title="Cordas de Músicas"
      onClose={onClose}
      defaultClassName="left-3 top-14"
      className="w-80 max-w-[calc(100vw-16px)] max-h-[calc(100dvh-148px)]"
    >
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar música ou artista..."
          enterKeyHint="search"
          className="min-h-[40px] w-full rounded-lg border border-white/12 bg-black/50 pr-3 pl-8 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none sm:text-xs"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
          Disposição das cordas
        </span>
        <div className="grid grid-cols-2 gap-1">
          {LAYOUT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeLayout(opt.id)}
              className={cn(
                'min-h-[38px] cursor-pointer rounded-lg border text-[11px] font-medium transition-colors',
                layout === opt.id
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onToggleGuide}
          className={cn(
            'flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors',
            guideEnabled
              ? 'border-emerald-400/55 bg-emerald-500/18 text-emerald-100'
              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
          )}
        >
          <Sparkles className="size-3.5 text-emerald-300" />
          Guia: {guideEnabled ? 'ON' : 'OFF'}
        </button>

        <button
          type="button"
          onClick={onToggleAutoPlay}
          disabled={!activeSongId}
          className={cn(
            'flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-semibold transition-colors disabled:opacity-40',
            autoPlaying
              ? 'border-fuchsia-400/65 bg-fuchsia-500/22 text-fuchsia-100'
              : 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/10',
          )}
        >
          {autoPlaying ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current text-cyan-300" />}
          {autoPlaying ? 'Pausar' : 'Auto-Play'}
        </button>
      </div>

      <div className="flex flex-col gap-1.5 pt-0.5">
        {filtered.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            Nenhuma música encontrada.
          </p>
        ) : (
          filtered.map((song) => {
            const isActive = activeSongId === song.id;
            return (
              <button
                key={song.id}
                type="button"
                onClick={() => onLoadSong(song, layout)}
                className={cn(
                  'group flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-[background-color,border-color,transform] duration-100 active:scale-[0.98]',
                  isActive
                    ? 'border-cyan-400/65 bg-cyan-500/15'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.07]',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: song.color }}
                    />
                    <span className="truncate text-xs font-semibold text-white">
                      {song.name}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10.5px] text-slate-400">
                    {song.composer} · {song.keySignature} · {song.bpm} BPM
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono-tech text-[10px] text-cyan-200">
                    <Music2 className="size-2.5" />
                    {song.stringFrequencies.length}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </DraggablePanel>
  );
}
