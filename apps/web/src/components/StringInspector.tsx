import {
  formatFrequency,
  frequencyToLogNorm,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  getSpectrumBand,
  logNormToFrequency,
  suggestedLengthForFrequency,
  suggestedThicknessForFrequency,
  type WaveformType,
} from '@sounde/shared';
import { Copy, Play, RotateCcw, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

const WAVEFORMS: Array<{ id: WaveformType; label: string }> = [
  { id: 'karplus', label: 'Karplus' },
  { id: 'harmonic', label: 'Harmônica' },
  { id: 'sine', label: 'Seno' },
  { id: 'triangle', label: 'Triâng.' },
  { id: 'sawtooth', label: 'Serra' },
  { id: 'square', label: 'Quadr.' },
];

const NEON_SWATCHES = [
  '#ff1f6d',
  '#ff6b00',
  '#ffea00',
  '#00f59b',
  '#00e5ff',
  '#4d7cff',
  '#b84dff',
  '#ff4df0',
];

export function StringInspector() {
  const strings = useStudioStore((s) => s.strings);
  const selectedId = useStudioStore((s) => s.selectedId);
  const updateString = useStudioStore((s) => s.updateString);
  const duplicateString = useStudioStore((s) => s.duplicateString);
  const removeString = useStudioStore((s) => s.removeString);
  const resetString = useStudioStore((s) => s.resetString);
  const pluckString = useStudioStore((s) => s.pluckString);
  const physicsCoupling = useStudioStore((s) => s.master.physicsCoupling);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  const selected = strings.find((s) => s.id === selectedId) ?? strings[0];
  if (!selected) return null;

  const color =
    selected.colorMode === 'custom' ? selected.customColor : frequencyToNeonHex(selected.frequency);
  const note = frequencyToNoteInfo(selected.frequency);
  const band = getSpectrumBand(selected.frequency);
  const freqNorm = frequencyToLogNorm(selected.frequency);

  return (
    <aside className="glass-panel flex h-full w-full shrink-0 flex-col border-y-0 border-r-0 lg:w-80">
      {/* Header */}
      <div className="border-b border-white/10 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={selected.label}
            maxLength={40}
            onChange={(e) => updateString(selected.id, { label: e.target.value })}
            className="font-display w-full rounded bg-transparent text-sm font-semibold text-white outline-none ring-0 focus:bg-white/5 focus:px-1.5"
          />
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => pluckString(selected.id, 0.9, 0.5)}
              title="Testar som"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border transition hover:scale-105"
              style={{
                borderColor: `${color}80`,
                backgroundColor: `${color}20`,
                color,
              }}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
            </button>
            <button
              onClick={() => duplicateString(selected.id)}
              title="Duplicar corda"
              aria-label="Duplicar corda"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => resetString(selected.id)}
              title="Resetar esta corda para o padrão"
              aria-label="Resetar esta corda"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/5 text-slate-300 transition hover:border-amber-400/40 hover:bg-amber-400/15 hover:text-amber-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => removeString(selected.id)}
              disabled={strings.length <= 1}
              title="Excluir corda"
              aria-label="Excluir corda"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/5 text-slate-300 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Live frequency badge */}
        <div className="mt-2.5 flex items-center justify-between rounded-lg border border-white/10 bg-black/35 px-3 py-2">
          <div>
            <div className="font-mono-tech text-lg font-semibold leading-none" style={{ color }}>
              {formatFrequency(selected.frequency)}
            </div>
            <div className="mt-1 text-[10px] text-slate-400">{band.label} · {band.description}</div>
          </div>
          <div className="text-right">
            <div className="font-mono-tech text-sm font-semibold text-white">{note.label}</div>
            <div className="font-mono-tech text-[10px] text-slate-400">
              {note.cents >= 0 ? `+${note.cents}` : note.cents} ct
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="studio-scroll flex-1 space-y-4 overflow-y-auto p-3.5">
        {/* Frequency (log scale) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium uppercase tracking-wider text-slate-300">
              Frequência (Log 20Hz–20kHz)
            </label>
            <input
              type="number"
              min={20}
              max={20000}
              step={1}
              value={Math.round(selected.frequency * 10) / 10}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 20 && v <= 20000) {
                  updateString(selected.id, { frequency: v }, false);
                }
              }}
              className="font-mono-tech w-20 rounded border border-white/10 bg-black/40 px-1.5 py-0.5 text-right text-[11px] text-slate-100 outline-none focus:border-cyan-400/50"
            />
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={freqNorm}
            style={{ '--slider-accent': color } as React.CSSProperties}
            onChange={(e) => {
              const freq = logNormToFrequency(Number(e.target.value));
              updateString(selected.id, { frequency: Number(freq.toFixed(freq < 100 ? 1 : 0)) }, true);
            }}
            className="studio-slider"
          />
          <div className="flex justify-between gap-1">
            <button
              onClick={() =>
                updateString(selected.id, { frequency: Math.max(20, selected.frequency / 2) })
              }
              className="flex-1 cursor-pointer rounded border border-white/10 bg-white/5 py-1 text-[10px] font-mono-tech text-slate-300 hover:bg-white/10"
            >
              ÷2 Oitava
            </button>
            <button
              onClick={() =>
                updateString(selected.id, { frequency: Math.min(20000, selected.frequency * 2) })
              }
              className="flex-1 cursor-pointer rounded border border-white/10 bg-white/5 py-1 text-[10px] font-mono-tech text-slate-300 hover:bg-white/10"
            >
              ×2 Oitava
            </button>
            <button
              onClick={() =>
                updateString(selected.id, {
                  lengthRatio: suggestedLengthForFrequency(selected.frequency),
                  thickness: suggestedThicknessForFrequency(selected.frequency),
                })
              }
              title="Ajustar tamanho e espessura fisicamente pela frequência"
              className="flex cursor-pointer items-center gap-1 rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200 hover:bg-cyan-400/20"
            >
              <Wand2 className="h-3 w-3" />
              Auto
            </button>
          </div>
        </section>

        {/* Geometry */}
        <section className="space-y-2.5 border-t border-white/10 pt-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Geometria & Neon
            </h3>
            <button
              type="button"
              onClick={() => updateMaster({ physicsCoupling: !physicsCoupling })}
              title="Lei de Mersenne: alterar tamanho ou espessura muda a frequência do som automaticamente"
              className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                physicsCoupling
                  ? 'border-emerald-400/50 bg-emerald-400/18 text-emerald-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              {physicsCoupling ? 'Física → Som: ON' : 'Física → Som: OFF'}
            </button>
          </div>
          <SliderRow
            label="Tamanho da Corda"
            value={`${Math.round(selected.lengthRatio * 100)}%`}
            min={0.25}
            max={1}
            step={0.01}
            num={selected.lengthRatio}
            accent={color}
            onChange={(v) => updateString(selected.id, { lengthRatio: v })}
          />
          <SliderRow
            label="Espessura"
            value={`${selected.thickness.toFixed(1)} px`}
            min={1}
            max={10}
            step={0.1}
            num={selected.thickness}
            accent={color}
            onChange={(v) => updateString(selected.id, { thickness: v })}
          />
          <SliderRow
            label="Brilho Neon"
            value={`${Math.round(selected.glowIntensity * 100)}%`}
            min={0.2}
            max={2.5}
            step={0.05}
            num={selected.glowIntensity}
            accent={color}
            onChange={(v) => updateString(selected.id, { glowIntensity: v })}
          />

          {/* Color mode */}
          <div className="space-y-1.5 pt-1">
            <div className="flex gap-1.5">
              <button
                onClick={() => updateString(selected.id, { colorMode: 'spectrum' })}
                className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border py-1 text-[10px] font-medium transition ${
                  selected.colorMode === 'spectrum'
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                Cor do Espectro
              </button>
              <button
                onClick={() => updateString(selected.id, { colorMode: 'custom' })}
                className={`flex-1 cursor-pointer rounded-md border py-1 text-[10px] font-medium transition ${
                  selected.colorMode === 'custom'
                    ? 'border-fuchsia-400/50 bg-fuchsia-400/15 text-fuchsia-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
                }`}
              >
                Neon Custom
              </button>
            </div>
            {selected.colorMode === 'custom' && (
              <div className="flex items-center justify-between gap-1.5 pt-1">
                {NEON_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    onClick={() => updateString(selected.id, { customColor: swatch })}
                    className={`h-5 w-5 cursor-pointer rounded-full border transition hover:scale-110 ${
                      selected.customColor.toLowerCase() === swatch
                        ? 'border-white scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: swatch, boxShadow: `0 0 8px ${swatch}aa` }}
                  />
                ))}
                <input
                  type="color"
                  value={selected.customColor}
                  onChange={(e) => updateString(selected.id, { customColor: e.target.value })}
                  className="h-5 w-6 cursor-pointer rounded bg-transparent"
                  title="Escolher cor personalizada"
                />
              </div>
            )}
          </div>
        </section>

        {/* Waveform & Synthesis */}
        <section className="space-y-2.5 border-t border-white/10 pt-3">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Timbre & Física
          </h3>
          <div className="grid grid-cols-3 gap-1.5">
            {WAVEFORMS.map((wf) => (
              <button
                key={wf.id}
                onClick={() => updateString(selected.id, { waveform: wf.id })}
                className={`cursor-pointer rounded-md border py-1.5 text-[10px] font-medium transition ${
                  selected.waveform === wf.id
                    ? 'border-white/35 bg-white/15 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10'
                }`}
                style={
                  selected.waveform === wf.id
                    ? { borderColor: `${color}aa`, boxShadow: `0 0 12px ${color}30` }
                    : undefined
                }
              >
                {wf.label}
              </button>
            ))}
          </div>

          <SliderRow
            label="Decaimento (Decay)"
            value={`${selected.decay.toFixed(1)} s`}
            min={0.2}
            max={10}
            step={0.1}
            num={selected.decay}
            accent={color}
            onChange={(v) => updateString(selected.id, { decay: v })}
          />
          <SliderRow
            label="Amortecimento (Damping)"
            value={`${Math.round(selected.damping * 100)}%`}
            min={0}
            max={0.95}
            step={0.01}
            num={selected.damping}
            accent={color}
            onChange={(v) => updateString(selected.id, { damping: v })}
          />
          <SliderRow
            label="Harmônicos / Brilho"
            value={`${Math.round(selected.harmonics * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            num={selected.harmonics}
            accent={color}
            onChange={(v) => updateString(selected.id, { harmonics: v })}
          />
        </section>

        {/* Mix */}
        <section className="space-y-2.5 border-t border-white/10 pt-3">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Mixagem da Corda
          </h3>
          <SliderRow
            label="Volume"
            value={`${Math.round(selected.volume * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            num={selected.volume}
            accent={color}
            onChange={(v) => updateString(selected.id, { volume: v })}
          />
          <SliderRow
            label="Panorama (Pan)"
            value={
              Math.abs(selected.pan) < 0.03
                ? 'C'
                : selected.pan < 0
                  ? `L${Math.round(Math.abs(selected.pan) * 100)}`
                  : `R${Math.round(selected.pan * 100)}`
            }
            min={-1}
            max={1}
            step={0.01}
            num={selected.pan}
            accent={color}
            onChange={(v) => updateString(selected.id, { pan: v })}
          />
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <ToggleChip
              label="Sustain"
              active={selected.sustain}
              activeClass="border-cyan-400/50 bg-cyan-400/18 text-cyan-200"
              onClick={() => updateString(selected.id, { sustain: !selected.sustain })}
            />
            <ToggleChip
              label="Solo"
              active={selected.solo}
              activeClass="border-amber-400/50 bg-amber-400/18 text-amber-200"
              onClick={() => updateString(selected.id, { solo: !selected.solo })}
            />
            <ToggleChip
              label="Mute"
              active={selected.muted}
              activeClass="border-rose-400/50 bg-rose-500/18 text-rose-200"
              onClick={() => updateString(selected.id, { muted: !selected.muted })}
            />
          </div>
        </section>
      </div>
    </aside>
  );
}

function SliderRow(props: {
  label: string;
  value: string;
  min: number;
  max: number;
  step: number;
  num: number;
  accent: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-300">{props.label}</span>
        <span className="font-mono-tech text-slate-400">{props.value}</span>
      </div>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.num}
        style={{ '--slider-accent': props.accent } as React.CSSProperties}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </div>
  );
}

function ToggleChip(props: {
  label: string;
  active: boolean;
  activeClass: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={props.onClick}
      className={`cursor-pointer rounded-md border py-1.5 text-[10px] font-semibold transition ${
        props.active
          ? props.activeClass
          : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
      }`}
    >
      {props.label}
    </button>
  );
}
