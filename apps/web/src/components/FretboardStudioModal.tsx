import { useRef, useState } from 'react';
import {
  BASS_CHORD_ROOTS,
  FRETBOARD_INSTRUMENTS,
  OPEN_CHORDS,
  formatFrequency,
  fretFrequency,
  frequencyToNoteInfo,
  type FretboardInstrumentId,
} from '@sounde/shared';
import { ArrowDown, ArrowUp, Guitar, X } from 'lucide-react';
import { sharedAudioEngine } from '../modules/audio/AudioEngine';
import { useStudioStore } from '../store/useStudioStore';

const FRET_COUNT = 15;
const INLAY_FRETS = [3, 5, 7, 9, 12, 15];

export interface FretboardStudioModalProps {
  open: boolean;
  onClose: () => void;
}

export function FretboardStudioModal({ open, onClose }: FretboardStudioModalProps) {
  const fretboardInstrument = useStudioStore((s) => s.fretboardInstrument);
  const applyFretboardInstrument = useStudioStore((s) => s.applyFretboardInstrument);
  const master = useStudioStore((s) => s.master);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  const [selectedChord, setSelectedChord] = useState<string>('C');
  const [lastNote, setLastNote] = useState<{ note: string; freq: number; color: string } | null>(null);
  const [activeStrings, setActiveStrings] = useState<Record<number, number>>({});
  const timeoutsRef = useRef<Record<number, number>>({});

  if (!open) return null;

  const spec =
    FRETBOARD_INSTRUMENTS.find((i) => i.id === fretboardInstrument) ?? FRETBOARD_INSTRUMENTS[2];
  const isBass = spec.id === 'bass';

  const getChordFrets = (chordName: string): number[] => {
    if (isBass) return BASS_CHORD_ROOTS[chordName] ?? spec.strings.map(() => 0);
    return OPEN_CHORDS.find((c) => c.name === chordName)?.frets ?? spec.strings.map(() => 0);
  };

  const chordFrets = getChordFrets(selectedChord);

  const pluckFret = (stringIdx: number, fret: number, velocity = 0.86) => {
    const openStr = spec.strings[stringIdx];
    if (!openStr || fret < 0) return;
    const freq = fretFrequency(openStr.frequency, fret);
    const note = frequencyToNoteInfo(freq).label;

    sharedAudioEngine.unlockSync(master);
    sharedAudioEngine.playInstrumentNote('guitar', 'karplus', {
      stringId: `${spec.id}-${stringIdx}`,
      frequency: freq,
      velocity,
      duration: spec.decay,
      damping: spec.damping,
      volume: master.volume,
      pan: -0.35 + (stringIdx / Math.max(1, spec.strings.length - 1)) * 0.7,
    });

    setLastNote({ note, freq, color: openStr.color });
    setActiveStrings((prev) => ({ ...prev, [stringIdx]: Date.now() }));
    window.clearTimeout(timeoutsRef.current[stringIdx]);
    timeoutsRef.current[stringIdx] = window.setTimeout(() => {
      setActiveStrings((prev) => {
        const next = { ...prev };
        delete next[stringIdx];
        return next;
      });
    }, 340);
  };

  const strumChord = (chordName: string, direction: 'down' | 'up' = 'down') => {
    setSelectedChord(chordName);
    const frets = getChordFrets(chordName);
    const indices = spec.strings.map((_, i) => i);
    const order = direction === 'down' ? indices : [...indices].reverse();
    let delay = 0;
    for (const sIdx of order) {
      const f = frets[sIdx];
      if (f === undefined || f < 0) continue;
      window.setTimeout(() => pluckFret(sIdx, f, 0.8), delay);
      delay += 42;
    }
  };

  const handleSelectInstrument = (id: FretboardInstrumentId) => {
    applyFretboardInstrument(id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#080b15] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header + Instrument Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg border"
              style={{ borderColor: `${spec.accent}66`, backgroundColor: `${spec.accent}1a`, color: spec.accent }}
            >
              <Guitar className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                {spec.label} — Braço Interativo
              </h2>
              <p className="text-[11px] text-slate-400">{spec.description}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FRETBOARD_INSTRUMENTS.map((inst) => (
              <button
                type="button"
                key={inst.id}
                onClick={() => handleSelectInstrument(inst.id)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  inst.id === spec.id
                    ? 'border-white/35 bg-white/12 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10'
                }`}
                style={inst.id === spec.id ? { borderColor: inst.accent, color: inst.accent } : undefined}
              >
                {inst.shortLabel}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar braço"
              className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Fretboard & Amp Body */}
        <div className="studio-scroll flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Interactive Fretboard */}
          <div
            className="overflow-x-auto rounded-2xl border border-white/15 p-3 shadow-inner"
            style={{
              background: `linear-gradient(135deg, ${spec.bodyColor}55, #0a0d16 55%, ${spec.woodColor}99)`,
            }}
          >
            {/* Fret numbers */}
            <div className="mb-1.5 flex min-w-[780px] pl-14">
              {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => (
                <div
                  key={fret}
                  className="flex-1 text-center font-mono-tech text-[10px] text-slate-400"
                >
                  {fret === 0 ? 'Solta' : fret}
                </div>
              ))}
            </div>

            {/* Strings ordered visually high-to-low like a real fretboard */}
            <div className="relative min-w-[780px] rounded-xl border border-white/10 px-2 py-3" style={{ backgroundColor: spec.woodColor }}>
              {/* Inlay pearl dots */}
              <div className="pointer-events-none absolute inset-0 flex pl-12">
                {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => (
                  <div key={fret} className="relative flex flex-1 items-center justify-center border-r border-white/15">
                    {INLAY_FRETS.includes(fret) ? (
                      fret === 12 ? (
                        <div className="flex flex-col gap-10">
                          <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                          <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                        </div>
                      ) : (
                        <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
                      )
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="relative space-y-2.5">
                {[...spec.strings].reverse().map((str, revIdx) => {
                  const sIdx = spec.strings.length - 1 - revIdx;
                  const chordFret = chordFrets[sIdx];
                  const isActive = Boolean(activeStrings[sIdx]);

                  return (
                    <div key={str.label} className="relative flex h-7 items-center">
                      {/* Tuning peg / label */}
                      <button
                        type="button"
                        onClick={() => pluckFret(sIdx, Math.max(0, chordFret ?? 0))}
                        className="z-10 mr-2 flex h-6 w-10 shrink-0 cursor-pointer items-center justify-center rounded border border-white/15 bg-black/55 font-mono-tech text-[10px] font-bold transition hover:scale-105"
                        style={{ color: str.color }}
                      >
                        {str.label}
                      </button>

                      {/* Continuous glowing string line */}
                      <div
                        className="pointer-events-none absolute right-0 left-12 rounded-full transition-all duration-100"
                        style={{
                          height: `${Math.max(1.5, str.thickness * (isActive ? 1.35 : 0.72))}px`,
                          backgroundColor: isActive ? '#ffffff' : str.color,
                          boxShadow: isActive
                            ? `0 0 14px ${str.color}, 0 0 4px #ffffff`
                            : `0 0 5px ${str.color}88`,
                        }}
                      />

                      {/* Clickable fret cells */}
                      <div className="relative z-10 flex flex-1">
                        {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => {
                          const isChordSpot = chordFret === fret;
                          return (
                            <button
                              key={fret}
                              type="button"
                              onClick={() => pluckFret(sIdx, fret)}
                              title={`${str.label} · Casa ${fret} (${formatFrequency(fretFrequency(str.frequency, fret))})`}
                              className="group flex h-7 flex-1 cursor-pointer items-center justify-center"
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-full font-mono-tech text-[9px] font-bold transition ${
                                  isChordSpot
                                    ? 'scale-105 text-slate-950 shadow-lg'
                                    : 'bg-transparent text-transparent group-hover:bg-white/25 group-hover:text-white'
                                }`}
                                style={
                                  isChordSpot
                                    ? {
                                        backgroundColor: str.color,
                                        boxShadow: `0 0 12px ${str.color}`,
                                      }
                                    : undefined
                                }
                              >
                                {fret}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Controls: Mini Amp + Chords */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Mini Amp */}
            <div className="glass-panel rounded-xl border border-amber-400/25 bg-[#120f0b]/90 p-4 lg:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-amber-200">
                  Amplificador · {spec.shortLabel}
                </h3>
                {lastNote ? (
                  <span className="font-mono-tech text-xs font-semibold" style={{ color: lastNote.color }}>
                    {lastNote.note} · {formatFrequency(lastNote.freq)}
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">Toque uma casa ou acorde</span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-amber-100/80">DRIVE</span>
                    <span className="font-mono-tech text-amber-300">
                      {Math.round(master.drive * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={master.drive}
                    style={{ '--slider-accent': '#ff4d6d' } as React.CSSProperties}
                    onChange={(e) => updateMaster({ drive: Number(e.target.value) })}
                    className="studio-slider"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-amber-100/80">TONE</span>
                    <span className="font-mono-tech text-amber-300">
                      {formatFrequency(master.lowpassCutoff)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={400}
                    max={20000}
                    step={100}
                    value={master.lowpassCutoff}
                    style={{ '--slider-accent': '#ffbe0b' } as React.CSSProperties}
                    onChange={(e) => updateMaster({ lowpassCutoff: Number(e.target.value) })}
                    className="studio-slider"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-amber-100/80">NÍVEL</span>
                    <span className="font-mono-tech text-amber-300">
                      {Math.round(master.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={master.volume}
                    style={{ '--slider-accent': '#00f59b' } as React.CSSProperties}
                    onChange={(e) => updateMaster({ volume: Number(e.target.value) })}
                    className="studio-slider"
                  />
                </div>
              </div>
            </div>

            {/* Chords & Strum */}
            <div className="glass-panel rounded-xl border border-white/10 p-4 lg:col-span-7">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                  Acordes Prontos
                </h3>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => strumChord(selectedChord, 'down')}
                    className="flex cursor-pointer items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-400/15 px-2.5 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-400/25"
                  >
                    <ArrowDown className="h-3 w-3" /> Batida ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => strumChord(selectedChord, 'up')}
                    className="flex cursor-pointer items-center gap-1 rounded-md border border-fuchsia-400/40 bg-fuchsia-400/15 px-2.5 py-1 text-[10px] font-semibold text-fuchsia-200 hover:bg-fuchsia-400/25"
                  >
                    <ArrowUp className="h-3 w-3" /> Subida ↑
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                {OPEN_CHORDS.map((chord) => {
                  const active = chord.name === selectedChord;
                  return (
                    <button
                      type="button"
                      key={chord.name}
                      onClick={() => strumChord(chord.name, 'down')}
                      title={chord.label}
                      className={`min-h-[40px] cursor-pointer rounded-lg border font-display text-xs font-bold transition ${
                        active
                          ? 'border-white/40 bg-white/15 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                      }`}
                      style={active ? { borderColor: spec.accent, color: spec.accent } : undefined}
                    >
                      {chord.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
