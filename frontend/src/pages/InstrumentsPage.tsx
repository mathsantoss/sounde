import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BASS_CHORD_ROOTS,
  FRETBOARD_INSTRUMENTS,
  OPEN_CHORDS,
  formatFrequency,
  fretFrequency,
  frequencyToNoteInfo,
  type FretboardInstrumentId,
} from '@sounde/shared';
import { ArrowDown, ArrowLeft, ArrowUp, Guitar } from 'lucide-react';
import { sharedAudioEngine } from '@sounde/audio-engine';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

const FRET_COUNT = 15;
const INLAY_FRETS = [3, 5, 7, 9, 12, 15];

export function InstrumentsPage() {
  const fretboardInstrument = useStudioStore((s) => s.fretboardInstrument);
  const applyFretboardInstrument = useStudioStore((s) => s.applyFretboardInstrument);
  const master = useStudioStore((s) => s.master);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  const [selectedChord, setSelectedChord] = useState<string>('C');
  const [lastNote, setLastNote] = useState<{ note: string; freq: number; color: string } | null>(null);
  const [activeStrings, setActiveStrings] = useState<Record<number, number>>({});
  const timeoutsRef = useRef<Record<number, number>>({});

  // Prevent timer memory leak on unmount
  useEffect(() => {
    const timers = timeoutsRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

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
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="glass-panel flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-x-0 border-t-0 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="outline" size="icon-sm" asChild aria-label="Voltar ao palco">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <div
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border"
            style={{
              borderColor: `${spec.accent}66`,
              backgroundColor: `${spec.accent}1a`,
              color: spec.accent,
            }}
          >
            <Guitar className="size-4" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display truncate text-sm font-bold text-white">{spec.label}</h1>
            <p className="hidden truncate text-[11px] text-muted-foreground sm:block">
              {spec.description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FRETBOARD_INSTRUMENTS.map((inst) => (
            <button
              type="button"
              key={inst.id}
              onClick={() => handleSelectInstrument(inst.id)}
              className={cn(
                'min-h-[32px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors',
                inst.id === spec.id
                  ? 'border-white/35 bg-white/12 text-white'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10',
              )}
              style={inst.id === spec.id ? { borderColor: inst.accent, color: inst.accent } : undefined}
            >
              {inst.shortLabel}
            </button>
          ))}
        </div>
      </header>

      <main className="studio-scroll flex-1 overflow-y-auto p-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-4">
          {/* Interactive horizontal-scrolling fretboard */}
          <div
            className="overflow-x-auto rounded-2xl border border-white/15 p-3 shadow-inner"
            style={{
              touchAction: 'pan-x',
              background: `linear-gradient(135deg, ${spec.bodyColor}55, #0a0d16 55%, ${spec.woodColor}99)`,
            }}
          >
            <div className="mb-1.5 flex min-w-[760px] pl-14">
              {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => (
                <div
                  key={fret}
                  className="flex-1 text-center font-mono-tech text-[10px] text-slate-400"
                >
                  {fret === 0 ? 'Solta' : fret}
                </div>
              ))}
            </div>

            <div
              className="relative min-w-[760px] rounded-xl border border-white/10 px-2 py-3"
              style={{ backgroundColor: spec.woodColor }}
            >
              <div className="pointer-events-none absolute inset-0 flex pl-12">
                {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => (
                  <div
                    key={fret}
                    className="relative flex flex-1 items-center justify-center border-r border-white/15"
                  >
                    {INLAY_FRETS.includes(fret) ? (
                      fret === 12 ? (
                        <div className="flex flex-col gap-10">
                          <span className="size-2.5 rounded-full bg-white/30" />
                          <span className="size-2.5 rounded-full bg-white/30" />
                        </div>
                      ) : (
                        <span className="size-2.5 rounded-full bg-white/25" />
                      )
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="relative flex flex-col gap-2.5">
                {[...spec.strings].reverse().map((str, revIdx) => {
                  const sIdx = spec.strings.length - 1 - revIdx;
                  const chordFret = chordFrets[sIdx];
                  const isActive = Boolean(activeStrings[sIdx]);

                  return (
                    <div key={str.label} className="relative flex h-7 items-center">
                      <button
                        type="button"
                        onClick={() => pluckFret(sIdx, Math.max(0, chordFret ?? 0))}
                        className="z-10 mr-2 flex h-6 w-10 shrink-0 cursor-pointer items-center justify-center rounded border border-white/15 bg-black/55 font-mono-tech text-[10px] font-bold transition-transform active:scale-95"
                        style={{ color: str.color }}
                      >
                        {str.label}
                      </button>

                      <div
                        className="pointer-events-none absolute left-12 right-0 rounded-full transition-[height,background-color] duration-100"
                        style={{
                          height: `${Math.max(1.5, str.thickness * (isActive ? 1.35 : 0.72))}px`,
                          backgroundColor: isActive ? '#ffffff' : str.color,
                          boxShadow: isActive
                            ? `0 0 14px ${str.color}, 0 0 4px #ffffff`
                            : `0 0 5px ${str.color}88`,
                        }}
                      />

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
                                className={cn(
                                  'flex size-5 items-center justify-center rounded-full font-mono-tech text-[9px] font-bold transition-transform',
                                  isChordSpot
                                    ? 'scale-105 text-slate-950 shadow-lg'
                                    : 'bg-transparent text-transparent group-hover:bg-white/25 group-hover:text-white',
                                )}
                                style={
                                  isChordSpot
                                    ? { backgroundColor: str.color, boxShadow: `0 0 12px ${str.color}` }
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

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="border-amber-400/25 bg-[#120f0b]/90 lg:col-span-5">
              <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
                <CardTitle className="text-xs uppercase tracking-wider text-amber-200">
                  Amplificador · {spec.shortLabel}
                </CardTitle>
                <Badge variant="outline" className="min-w-[100px] justify-center font-mono-tech">
                  {lastNote ? (
                    <span style={{ color: lastNote.color }}>
                      {lastNote.note} · {formatFrequency(lastNote.freq)}
                    </span>
                  ) : (
                    'Toque uma casa'
                  )}
                </Badge>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1.5">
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
                <div className="flex flex-col gap-1.5">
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
                <div className="flex flex-col gap-1.5">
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
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
                <CardTitle className="text-xs uppercase tracking-wider text-slate-200">
                  Acordes Prontos
                </CardTitle>
                <div className="flex gap-1.5">
                  <Button variant="glow" size="sm" onClick={() => strumChord(selectedChord, 'down')}>
                    <ArrowDown data-icon="inline-start" /> Batida
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => strumChord(selectedChord, 'up')}>
                    <ArrowUp data-icon="inline-start" /> Subida
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                  {OPEN_CHORDS.map((chord) => {
                    const active = chord.name === selectedChord;
                    return (
                      <button
                        type="button"
                        key={chord.name}
                        onClick={() => strumChord(chord.name, 'down')}
                        title={chord.label}
                        className={cn(
                          'font-display min-h-[40px] cursor-pointer rounded-lg border text-xs font-bold transition-colors',
                          active
                            ? 'border-white/40 bg-white/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                        )}
                        style={active ? { borderColor: spec.accent, color: spec.accent } : undefined}
                      >
                        {chord.name}
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
