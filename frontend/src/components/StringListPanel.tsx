import { useState } from 'react';
import {
  SPECTRUM_BANDS,
  formatFrequency,
  frequencyToNeonHex,
  frequencyToNoteInfo,
} from '@sounde/shared';
import {
  ArrowDown,
  ArrowUp,
  Infinity as InfinityIcon,
  ListMusic,
  Music2,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { AutoAudioPanel } from './AutoAudioPanel';

export function StringListPanel({ mode = 'combined' }: { mode?: 'combined' | 'strings-only' }) {
  const [sidebarTab, setSidebarTab] = useState<'strings' | 'audio'>('strings');
  const strings = useStudioStore((s) => s.strings);
  const selectedId = useStudioStore((s) => s.selectedId);
  const autoPlaying = useStudioStore((s) => s.autoPlaying);
  const selectString = useStudioStore((s) => s.selectString);
  const addString = useStudioStore((s) => s.addString);
  const addBandPreset = useStudioStore((s) => s.addBandPreset);
  const updateString = useStudioStore((s) => s.updateString);
  const removeString = useStudioStore((s) => s.removeString);
  const reorderString = useStudioStore((s) => s.reorderString);
  const pluckString = useStudioStore((s) => s.pluckString);

  const showAudioTab = mode === 'combined' && sidebarTab === 'audio';

  return (
    <aside className="glass-panel flex h-full w-full shrink-0 flex-col border-y-0 border-l-0 lg:w-72">
      {mode === 'combined' ? (
        <div className="flex border-b border-white/10 p-1.5 gap-1">
          <button
            type="button"
            onClick={() => setSidebarTab('strings')}
            className={`flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
              sidebarTab === 'strings'
                ? 'bg-white/12 text-white'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" />
            Cordas ({strings.length})
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('audio')}
            className={`relative flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
              sidebarTab === 'audio'
                ? 'bg-white/12 text-white'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            <Music2 className="h-3.5 w-3.5" />
            Áudios
            {autoPlaying ? (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            ) : null}
          </button>
        </div>
      ) : null}

      {showAudioTab ? (
        <div className="min-h-0 flex-1">
          <AutoAudioPanel />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-3">
            <div>
              <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
                Cordas ({strings.length}/24)
              </h2>
              <p className="text-[10px] text-slate-400">20 Hz – 20 kHz espectro</p>
            </div>
            <button
              type="button"
              onClick={() => addString()}
              disabled={strings.length >= 24}
              aria-label="Adicionar nova corda"
              className="flex min-h-[36px] cursor-pointer items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-400/12 px-2.5 py-1 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova
            </button>
          </div>

          {/* Quick-add across spectrum bands */}
          <div className="border-b border-white/10 px-3 py-2.5">
            <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Adicionar por Banda
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SPECTRUM_BANDS.map((band) => (
                <button
                  type="button"
                  key={band.id}
                  onClick={() => addBandPreset(band.minHz, band.maxHz, band.label)}
                  disabled={strings.length >= 24}
                  title={`${band.label}: ${band.minHz}–${band.maxHz} Hz (${band.description})`}
                  className="flex min-h-[28px] cursor-pointer items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-300 transition hover:border-white/25 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:opacity-40"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: band.color, boxShadow: `0 0 6px ${band.color}` }}
                  />
                  {band.label}
                </button>
              ))}
            </div>
          </div>

          {/* String list */}
          <div className="studio-scroll flex-1 space-y-1.5 overflow-y-auto p-2.5">
            {strings.map((s, idx) => {
              const isSelected = s.id === selectedId;
              const color =
                s.colorMode === 'custom' ? s.customColor : frequencyToNeonHex(s.frequency);
              const note = frequencyToNoteInfo(s.frequency);

              return (
                <div
                  key={s.id}
                  onClick={() => selectString(s.id)}
                  className={`group cursor-pointer rounded-lg border p-2.5 transition ${
                    isSelected
                      ? 'border-white/25 bg-white/[0.09] shadow-[0_0_20px_rgba(0,0,0,0.35)]'
                      : 'border-white/[0.06] bg-white/[0.025] hover:border-white/15 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        pluckString(s.id, 0.85, 0.5);
                        selectString(s.id);
                      }}
                      aria-label={`Tocar corda ${s.label}`}
                      title="Tocar esta corda"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                      style={{
                        backgroundColor: `${color}22`,
                        border: `1px solid ${color}80`,
                        boxShadow: `0 0 10px ${color}40`,
                      }}
                    >
                      <Volume2 className="h-3.5 w-3.5" style={{ color }} />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-slate-100">{s.label}</div>
                      <div className="flex items-center gap-1.5 text-[10px] font-mono-tech">
                        <span style={{ color }}>{formatFrequency(s.frequency)}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-400">{note.label}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateString(s.id, { sustain: !s.sustain });
                        }}
                        aria-label={`Sustentar corda ${s.label}`}
                        title="Sustentar (Drone)"
                        className={`cursor-pointer rounded p-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                          s.sustain
                            ? 'bg-cyan-400/20 text-cyan-300'
                            : 'text-slate-500 hover:bg-white/10 hover:text-slate-200'
                        }`}
                      >
                        <InfinityIcon className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateString(s.id, { muted: !s.muted });
                        }}
                        aria-label={s.muted ? `Desmutar ${s.label}` : `Mutar ${s.label}`}
                        title={s.muted ? 'Desmutar' : 'Mutar'}
                        className={`cursor-pointer rounded p-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                          s.muted
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'text-slate-500 hover:bg-white/10 hover:text-slate-200'
                        }`}
                      >
                        <VolumeX className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Mini neon length bar + quick actions */}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.round(s.lengthRatio * 100)}%`,
                          backgroundColor: color,
                          boxShadow: `0 0 8px ${color}`,
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          reorderString(s.id, 'up');
                        }}
                        disabled={idx === 0}
                        aria-label="Mover para cima"
                        className="cursor-pointer rounded p-1 text-slate-500 hover:text-slate-200 disabled:opacity-25"
                        title="Mover para cima"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          reorderString(s.id, 'down');
                        }}
                        disabled={idx === strings.length - 1}
                        aria-label="Mover para baixo"
                        className="cursor-pointer rounded p-1 text-slate-500 hover:text-slate-200 disabled:opacity-25"
                        title="Mover para baixo"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeString(s.id);
                        }}
                        disabled={strings.length <= 1}
                        aria-label={`Remover corda ${s.label}`}
                        className="cursor-pointer rounded p-1 text-slate-500 hover:text-rose-400 disabled:opacity-25"
                        title="Remover corda"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
}
