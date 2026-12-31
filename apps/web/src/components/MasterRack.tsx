import { formatFrequency, type MasterSettings } from '@sounde/shared';
import { AudioLines, Eye, SlidersHorizontal, Sparkles, Waves } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

const SNAP_OPTIONS: Array<{ id: MasterSettings['snapScale']; label: string }> = [
  { id: 'free', label: 'Livre' },
  { id: 'chromatic', label: 'Cromática' },
  { id: 'pentatonic', label: 'Pentatônica' },
  { id: 'major', label: 'Maior' },
  { id: 'minor', label: 'Menor' },
  { id: 'harmonic', label: 'Harmônica' },
];

const PITCH_PRESETS = [415, 432, 440, 444];

export function MasterRack({ layout = 'bar' }: { layout?: 'bar' | 'panel' }) {
  const master = useStudioStore((s) => s.master);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  if (layout === 'panel') {
    return (
      <div className="glass-panel studio-scroll flex h-full w-full flex-col gap-5 overflow-y-auto border-0 p-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-white">Efeitos & Afinação Global</h2>
          <p className="text-[11px] text-slate-400">
            Ajustes aplicados em tempo real às cordas e trilhas automáticas
          </p>
        </div>

        <div className="space-y-4">
          <RackSlider
            fullWidth
            label="Master Volume"
            value={`${Math.round(master.volume * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            num={master.volume}
            accent="#00e5ff"
            onChange={(v) => updateMaster({ volume: v })}
          />
          <RackSlider
            fullWidth
            label="Reverb Espacial"
            value={`${Math.round(master.reverbMix * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            num={master.reverbMix}
            accent="#b84dff"
            onChange={(v) => updateMaster({ reverbMix: v })}
          />
          <RackSlider
            fullWidth
            label="Delay Mix"
            value={`${Math.round(master.delayMix * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            num={master.delayMix}
            accent="#00f59b"
            onChange={(v) => updateMaster({ delayMix: v })}
          />
          <RackSlider
            fullWidth
            label="Delay Time"
            value={`${Math.round(master.delayTime * 1000)} ms`}
            min={0.05}
            max={1}
            step={0.01}
            num={master.delayTime}
            accent="#00f59b"
            onChange={(v) => updateMaster({ delayTime: v })}
          />
          <RackSlider
            fullWidth
            label="Delay Feedback"
            value={`${Math.round((master.delayFeedback ?? 0.38) * 100)}%`}
            min={0}
            max={0.85}
            step={0.01}
            num={master.delayFeedback ?? 0.38}
            accent="#00f59b"
            onChange={(v) => updateMaster({ delayFeedback: v })}
          />
          <RackSlider
            fullWidth
            label="Filtro Low-Pass"
            value={formatFrequency(master.lowpassCutoff)}
            min={200}
            max={20000}
            step={50}
            num={master.lowpassCutoff}
            accent="#ffbe0b"
            onChange={(v) => updateMaster({ lowpassCutoff: v })}
          />
          <RackSlider
            fullWidth
            label="Drive / Calor Harmônico"
            value={`${Math.round((master.drive ?? 0.08) * 100)}%`}
            min={0}
            max={1}
            step={0.01}
            num={master.drive ?? 0.08}
            accent="#ff2b6b"
            onChange={(v) => updateMaster({ drive: v })}
          />
        </div>

        <div className="space-y-2 border-t border-white/10 pt-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Referência A4 ({master.referencePitch} Hz)
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {PITCH_PRESETS.map((hz) => (
              <button
                type="button"
                key={hz}
                onClick={() => updateMaster({ referencePitch: hz })}
                className={`min-h-[38px] cursor-pointer rounded-md border text-xs font-mono-tech font-medium transition ${
                  master.referencePitch === hz
                    ? 'border-cyan-400/55 bg-cyan-400/18 text-cyan-200'
                    : 'border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                {hz}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Escala</p>
          <select
            value={master.snapScale}
            onChange={(e) =>
              updateMaster({ snapScale: e.target.value as MasterSettings['snapScale'] })
            }
            className="min-h-[40px] w-full rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-slate-200 outline-none"
          >
            {SNAP_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-[#0c1020]">
                Afinação: {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-4">
          <RackToggle
            active={master.showSpectrum}
            label="Espectro FFT"
            icon={<AudioLines className="h-3.5 w-3.5" />}
            onClick={() => updateMaster({ showSpectrum: !master.showSpectrum })}
          />
          <RackToggle
            active={master.showWaveform}
            label="Osciloscópio"
            icon={<Waves className="h-3.5 w-3.5" />}
            onClick={() => updateMaster({ showWaveform: !master.showWaveform })}
          />
          <RackToggle
            active={master.showNodes}
            label="Nós Harm."
            icon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={() => updateMaster({ showNodes: !master.showNodes })}
          />
          <RackToggle
            active={master.showLabels}
            label="Rótulos"
            icon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => updateMaster({ showLabels: !master.showLabels })}
          />
        </div>
      </div>
    );
  }

  return (
    <footer className="glass-panel hidden shrink-0 flex-wrap items-center justify-between gap-4 border-x-0 border-b-0 px-4 py-2.5 lg:flex">
      {/* Master FX sliders */}
      <div className="flex flex-1 flex-wrap items-center gap-4 min-w-[280px]">
        <RackSlider
          label="Master"
          value={`${Math.round(master.volume * 100)}%`}
          min={0}
          max={1}
          step={0.01}
          num={master.volume}
          accent="#00e5ff"
          onChange={(v) => updateMaster({ volume: v })}
        />
        <RackSlider
          label="Reverb"
          value={`${Math.round(master.reverbMix * 100)}%`}
          min={0}
          max={1}
          step={0.01}
          num={master.reverbMix}
          accent="#b84dff"
          onChange={(v) => updateMaster({ reverbMix: v })}
        />
        <RackSlider
          label="Delay"
          value={`${Math.round(master.delayMix * 100)}%`}
          min={0}
          max={1}
          step={0.01}
          num={master.delayMix}
          accent="#00f59b"
          onChange={(v) => updateMaster({ delayMix: v })}
        />
        <RackSlider
          label="Feedback"
          value={`${Math.round((master.delayFeedback ?? 0.38) * 100)}%`}
          min={0}
          max={0.85}
          step={0.01}
          num={master.delayFeedback ?? 0.38}
          accent="#00f59b"
          onChange={(v) => updateMaster({ delayFeedback: v })}
        />
        <RackSlider
          label="Filtro LP"
          value={formatFrequency(master.lowpassCutoff)}
          min={200}
          max={20000}
          step={50}
          num={master.lowpassCutoff}
          accent="#ffbe0b"
          onChange={(v) => updateMaster({ lowpassCutoff: v })}
        />
        <RackSlider
          label="Drive"
          value={`${Math.round((master.drive ?? 0.08) * 100)}%`}
          min={0}
          max={1}
          step={0.01}
          num={master.drive ?? 0.08}
          accent="#ff2b6b"
          onChange={(v) => updateMaster({ drive: v })}
        />
      </div>

      {/* Reference pitch + Scale snap + Visual toggles */}
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          value={master.referencePitch}
          onChange={(e) => updateMaster({ referencePitch: Number(e.target.value) })}
          aria-label="Afinação de referência A4"
          className="cursor-pointer rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[11px] font-mono-tech text-slate-200 outline-none"
        >
          {PITCH_PRESETS.map((hz) => (
            <option key={hz} value={hz} className="bg-[#0c1020]">
              A4={hz}Hz
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 rounded-md border border-white/10 bg-black/30 px-2 py-1">
          <SlidersHorizontal className="h-3 w-3 text-slate-400" />
          <select
            value={master.snapScale}
            onChange={(e) =>
              updateMaster({ snapScale: e.target.value as MasterSettings['snapScale'] })
            }
            aria-label="Escala musical"
            className="cursor-pointer bg-transparent text-[11px] font-medium text-slate-200 outline-none"
          >
            {SNAP_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-[#0c1020] text-slate-200">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <RackToggle
          active={master.showSpectrum}
          label="FFT"
          icon={<AudioLines className="h-3 w-3" />}
          onClick={() => updateMaster({ showSpectrum: !master.showSpectrum })}
        />
        <RackToggle
          active={master.showWaveform}
          label="Onda"
          icon={<Waves className="h-3 w-3" />}
          onClick={() => updateMaster({ showWaveform: !master.showWaveform })}
        />
        <RackToggle
          active={master.showNodes}
          label="Nós"
          icon={<Sparkles className="h-3 w-3" />}
          onClick={() => updateMaster({ showNodes: !master.showNodes })}
        />
        <RackToggle
          active={master.showLabels}
          label="Labels"
          icon={<Eye className="h-3 w-3" />}
          onClick={() => updateMaster({ showLabels: !master.showLabels })}
        />
      </div>
    </footer>
  );
}

function RackSlider(props: {
  label: string;
  value: string;
  min: number;
  max: number;
  step: number;
  num: number;
  accent: string;
  fullWidth?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div className={`flex flex-col gap-1 ${props.fullWidth ? 'w-full' : 'w-28'}`}>
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-medium uppercase tracking-wider text-slate-400">{props.label}</span>
        <span className="font-mono-tech text-slate-200">{props.value}</span>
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

function RackToggle(props: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`flex min-h-[30px] cursor-pointer items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
        props.active
          ? 'border-cyan-400/45 bg-cyan-400/15 text-cyan-200'
          : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10'
      }`}
    >
      {props.icon}
      {props.label}
    </button>
  );
}
