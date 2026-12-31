import { Circle, Play, Repeat, Square, Trash2, Volume2, VolumeX } from 'lucide-react';
import { DEGREE_HEX } from '@/features/ar/renderers/depthWaveform';
import type { LooperStep, MultiTrackLayerState } from '@/features/ar/utils/chordLooper';
import { cn } from '@/lib/utils';

export interface ChordLooperBarProps {
  visible: boolean;
  recording: boolean;
  playing: boolean;
  durationMs: number;
  progress: number;
  steps: LooperStep[];
  activeStepId: string | null;
  activeColor: string;
  layers?: MultiTrackLayerState[];
  activeLayerIdx?: number;
  onSelectLayer?: (idx: number) => void;
  onToggleLayerMute?: (idx: number) => void;
  onToggleRecord: () => void;
  onTogglePlay: () => void;
  onClear: () => void;
}

/**
 * Compact, reusable multi-track chord progression looper bar with optional
 * 4-layer selector & independent mute controls.
 */
export function ChordLooperBar({
  visible,
  recording,
  playing,
  durationMs,
  progress,
  steps,
  activeStepId,
  activeColor,
  layers,
  activeLayerIdx = 0,
  onSelectLayer,
  onToggleLayerMute,
  onToggleRecord,
  onTogglePlay,
  onClear,
}: ChordLooperBarProps) {
  if (!visible) return null;

  return (
    <div className="pointer-events-auto absolute left-1/2 top-14 z-30 flex w-[min(94vw,540px)] -translate-x-1/2 flex-col gap-2 rounded-2xl border border-white/15 bg-black/82 p-2.5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Repeat className={cn('size-3.5', playing ? 'text-emerald-400' : 'text-slate-400')} />
          <span className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-wider text-slate-200">
            Looper {durationMs > 0 ? `(${(durationMs / 1000).toFixed(1)}s)` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleRecord}
            className={cn(
              'flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border px-2 py-1 font-mono-tech text-[10px] font-semibold',
              recording
                ? 'border-rose-400 bg-rose-500/30 text-rose-100'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15',
            )}
          >
            {recording ? <Square className="size-2.5 fill-current" /> : <Circle className="size-2.5" />}
            {recording ? 'Parar' : 'Gravar'}
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={steps.length === 0}
            className={cn(
              'flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border px-2 py-1 font-mono-tech text-[10px] font-semibold disabled:cursor-not-allowed disabled:opacity-40',
              playing
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15',
            )}
          >
            {playing ? <Square className="size-2.5 fill-current" /> : <Play className="size-2.5" />}
            {playing ? 'Pausar' : 'Loop'}
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={steps.length === 0 && !recording}
            className="flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-md border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
            title="Limpar camada"
            aria-label="Limpar camada"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Optional 4-layer track selector */}
      {layers && onSelectLayer && onToggleLayerMute ? (
        <div className="grid grid-cols-4 gap-1">
          {layers.map((layer) => {
            const isSel = layer.id === activeLayerIdx;
            return (
              <div
                key={layer.id}
                className={cn(
                  'flex items-center justify-between gap-1 rounded-md border px-1.5 py-1 text-[10px]',
                  isSel ? 'bg-white/12 text-white' : 'bg-white/[0.03] text-slate-400',
                )}
                style={{ borderColor: isSel ? layer.color : 'rgba(255,255,255,0.12)' }}
              >
                <button
                  type="button"
                  onClick={() => onSelectLayer(layer.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 truncate font-medium"
                >
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: layer.color }} />
                  <span className="truncate">C{layer.id + 1}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLayerMute(layer.id)}
                  aria-label={layer.muted ? `Desmutar camada ${layer.id + 1}` : `Mutar camada ${layer.id + 1}`}
                  className="cursor-pointer rounded p-0.5 hover:bg-white/15"
                >
                  {layer.muted ? <VolumeX className="size-2.5 text-rose-300" /> : <Volume2 className="size-2.5" />}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {steps.length > 0 ? (
        <>
          <div className="flex flex-wrap gap-1">
            {steps.map((s) => {
              const col = DEGREE_HEX[Math.min(6, Math.max(0, s.degreeIndex))] ?? '#00e5ff';
              const isNow = activeStepId === s.id && playing;
              return (
                <span
                  key={s.id}
                  style={{
                    borderColor: isNow ? col : `${col}55`,
                    backgroundColor: isNow ? `${col}33` : `${col}14`,
                    color: isNow ? '#ffffff' : col,
                  }}
                  className="rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold"
                >
                  {s.chordParts.full}
                </span>
              );
            })}
          </div>
          {durationMs > 0 ? (
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${Math.round(progress * 100)}%`,
                  backgroundColor: activeColor,
                }}
              />
            </div>
          ) : null}
        </>
      ) : (
        <span className="text-[10.5px] text-slate-400">
          {recording
            ? 'Toque seus acordes agora (ex.: F → E → Am → Dm) e clique em Parar.'
            : 'Clique em Gravar para criar uma base contínua em até 4 camadas.'}
        </span>
      )}
    </div>
  );
}
