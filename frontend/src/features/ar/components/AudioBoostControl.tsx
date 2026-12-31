import { useStudioStore } from '@/store/useStudioStore';

export interface AudioBoostControlProps {
  volume: number;
  onChangeVolume: (v: number) => void;
  accent?: string;
}

/**
 * Compact Volume + Pre-Amp Boost (0.5x..3.0x) control synced with global
 * MasterSettings (so boost persists and stays consistent across all pages).
 */
export function AudioBoostControl({
  volume,
  onChangeVolume,
  accent = '#ffbe0b',
}: AudioBoostControlProps) {
  const boost = useStudioStore((s) => s.master.outputBoost ?? 1.55);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  const handleBoost = (next: number) => {
    updateMaster({ outputBoost: next });
  };

  const db = 20 * Math.log10(Math.max(0.1, boost));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <div className="flex justify-between text-[10px] text-slate-300">
          <span>Volume</span>
          <span className="font-mono-tech" style={{ color: accent }}>
            {Math.round(volume * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          style={{ '--slider-accent': accent } as React.CSSProperties}
          onChange={(e) => onChangeVolume(Number(e.target.value))}
          className="studio-slider"
        />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex justify-between text-[10px] text-slate-300">
          <span>Ganho / Boost (Mobile)</span>
          <span className="font-mono-tech text-emerald-300">
            {boost.toFixed(1)}× ({db >= 0 ? `+${db.toFixed(1)}` : db.toFixed(1)} dB)
          </span>
        </div>
        <input
          type="range"
          min={0.5}
          max={3.0}
          step={0.1}
          value={boost}
          style={{ '--slider-accent': '#00f59b' } as React.CSSProperties}
          onChange={(e) => handleBoost(Number(e.target.value))}
          className="studio-slider"
        />
      </div>
    </div>
  );
}
