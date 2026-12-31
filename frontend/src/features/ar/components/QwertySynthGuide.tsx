import { ROMAN_DEGREES, type ChordStyle, type ScaleQuality } from '@sounde/ar-engine';
import { DEGREE_HEX } from '@/features/ar/renderers/depthWaveform';
import { cn } from '@/lib/utils';

export interface QwertySynthGuideProps {
  activeDegree: number | null;
  quality: ScaleQuality;
  chordStyle: ChordStyle;
  shiftDown: boolean;
  holdLatch?: boolean;
  onToggleHold?: () => void;
  onPressDegree: (deg: number) => void;
  onReleaseDegree: () => void;
  onSetQuality: (q: ScaleQuality) => void;
  onSetChordStyle: (style: ChordStyle) => void;
  onStop: () => void;
}

const STYLE_KEYS: Array<{ key: string; style: ChordStyle; label: string }> = [
  { key: '8', style: 'triad', label: 'Triad' },
  { key: '9', style: 'power', label: 'Power' },
  { key: '0', style: 'maj7', label: 'Maj7' },
  { key: '-', style: 'dom7', label: 'Dom7' },
];

export function QwertySynthGuide({
  activeDegree,
  quality,
  chordStyle,
  shiftDown,
  holdLatch = false,
  onToggleHold,
  onPressDegree,
  onReleaseDegree,
  onSetQuality,
  onSetChordStyle,
  onStop,
}: QwertySynthGuideProps) {
  return (
    <div className="flex w-full max-w-3xl flex-col gap-3 rounded-2xl border border-white/15 bg-[#090d1c]/92 p-4 shadow-2xl backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-white">Modo Teclado (sem câmera)</h2>
          <p className="text-[11px] text-slate-400">
            Segure <kbd className="rounded bg-white/10 px-1 font-mono-tech">1–7</kbd> para tocar ·{' '}
            <kbd className="rounded bg-white/10 px-1 font-mono-tech">[ ]</kbd> menor/maior ·{' '}
            <kbd className="rounded bg-white/10 px-1 font-mono-tech">↑↓</kbd> volume ·{' '}
            <kbd className="rounded bg-white/10 px-1 font-mono-tech">←→</kbd> filtro
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {onToggleHold ? (
            <button
              type="button"
              onClick={onToggleHold}
              className={cn(
                'cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono-tech text-[11px] font-semibold transition-colors',
                holdLatch
                  ? 'border-cyan-400/60 bg-cyan-500/25 text-cyan-100'
                  : 'border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10',
              )}
            >
              HOLD {holdLatch ? 'ON' : 'OFF'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onStop}
            className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 font-mono-tech text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
          >
            SPACE · Parar
          </button>
        </div>
      </div>

      {/* Degree keys 1-7 + Chord style keys 8/9/0/- */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {ROMAN_DEGREES.map((roman, idx) => {
          const isActive = activeDegree === idx;
          const color = DEGREE_HEX[idx] ?? '#00e5ff';
          return (
            <button
              key={roman}
              type="button"
              onPointerDown={() => onPressDegree(idx)}
              onPointerUp={onReleaseDegree}
              onPointerLeave={onReleaseDegree}
              style={
                isActive
                  ? {
                      borderColor: color,
                      backgroundColor: `${color}30`,
                      boxShadow: `0 0 22px ${color}66`,
                    }
                  : { borderColor: `${color}33` }
              }
              className={cn(
                'flex min-h-[64px] cursor-pointer flex-col items-center justify-center rounded-xl border transition-[background-color,border-color,transform] duration-75 active:scale-95',
                isActive
                  ? 'text-white'
                  : 'bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]',
              )}
            >
              <span className="font-mono-tech text-xs" style={{ color }}>
                {idx + 1}
              </span>
              <span className="font-display text-base font-bold">{roman}</span>
            </button>
          );
        })}
      </div>

      {/* Secondary control row: Chord styles + Quality + Octave */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
        {STYLE_KEYS.map((item) => {
          const active = chordStyle === item.style;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSetChordStyle(item.style)}
              className={cn(
                'flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors',
                active
                  ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
              )}
            >
              <kbd className="font-mono-tech text-[10px] text-fuchsia-300">{item.key}</kbd>
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onSetQuality(quality === 'minor' ? 'major' : 'minor')}
          className={cn(
            'flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors',
            quality === 'minor'
              ? 'border-amber-400/55 bg-amber-400/20 text-amber-100'
              : 'border-emerald-400/55 bg-emerald-400/20 text-emerald-100',
          )}
        >
          <kbd className="font-mono-tech text-[10px]">{quality === 'minor' ? '[' : ']'}</kbd>
          <span>{quality === 'minor' ? 'Menor' : 'Maior'}</span>
        </button>

        <div
          className={cn(
            'flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium',
            shiftDown
              ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-100'
              : 'border-white/10 bg-white/[0.03] text-slate-400',
          )}
        >
          <kbd className="font-mono-tech text-[10px]">Shift</kbd>
          <span>{shiftDown ? '-1 Oct' : 'Oct 0'}</span>
        </div>
      </div>
    </div>
  );
}
