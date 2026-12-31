import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  REAL_SONGS,
  frequencyToNeonHex,
  type AutoTrackStep,
  type RealSongPreset,
} from '@sounde/shared';
import { sharedAudioEngine } from '@sounde/audio-engine';
import { ArrowLeft, Download, Play, Save, Square, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { loadCustomSongs } from '@/features/audio/customSongsStorage';
import { createSong } from '@/lib/api';
import {
  exportRealSongToMidiBlob,
  frequencyToMidi,
  midiToFrequency,
  midiToLabel,
  parseMidiToRealSong,
} from '@/features/audio/midiImporter';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

const GRID_DIVISIONS = [
  { id: 0.5, label: '1/2' },
  { id: 0.333, label: '1/3 Tercina' },
  { id: 0.25, label: '1/4' },
  { id: 1, label: '1/1' },
] as const;

const WAVE_OPTIONS: Array<AutoTrackStep['waveform']> = ['harmonic', 'karplus', 'sine', 'triangle', 'sawtooth'];

// Piano roll vertical rows from C3 (48) up to G5 (79) — covers Chopin, Beethoven, Bach comfortably
const PIANO_MIDIS = Array.from({ length: 32 }, (_, i) => 79 - i);

export function ComposerPage() {
  const [searchParams] = useSearchParams();
  const initialSongId = searchParams.get('song');

  const [title, setTitle] = useState('Nova Composição');
  const [composer, setComposer] = useState('Você');
  const [bpm, setBpm] = useState(72);
  const [loopBeats, setLoopBeats] = useState(16);
  const [gridStep, setGridStep] = useState<number>(0.5);
  const [defaultWave, setDefaultWave] = useState<AutoTrackStep['waveform']>('harmonic');
  const [steps, setSteps] = useState<AutoTrackStep[]>([]);
  const [playing, setPlaying] = useState(false);
  const [playBeat, setPlayBeat] = useState(0);
  const [songId, setSongId] = useState<string>(() => `custom-${Date.now()}`);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastBeatRef = useRef(0);
  const lastTickRef = useRef(0);

  const master = useStudioStore((s) => s.master);
  const loadRealSong = useStudioStore((s) => s.loadRealSong);

  // Load requested song from catalog or localStorage
  useEffect(() => {
    if (!initialSongId) return;
    const all = [...loadCustomSongs(), ...REAL_SONGS];
    const match = all.find((s) => s.id === initialSongId);
    if (match) {
      setSongId(match.id.startsWith('custom-') ? match.id : `remix-${match.id}`);
      setTitle(match.name);
      setComposer(match.composer);
      setBpm(match.bpm);
      setLoopBeats(match.loopBeats);
      setSteps(match.steps.map((st) => ({ ...st })));
    }
  }, [initialSongId]);

  const columns = useMemo(() => {
    const out: number[] = [];
    for (let b = 0; b < loopBeats - 0.001; b += gridStep) {
      out.push(Number(b.toFixed(3)));
    }
    return out;
  }, [loopBeats, gridStep]);

  const stopPlayback = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setPlaying(false);
    setPlayBeat(0);
  };

  useEffect(() => () => stopPlayback(), []);

  const togglePlay = () => {
    if (playing) {
      stopPlayback();
      return;
    }
    sharedAudioEngine.unlockSync(master);
    lastBeatRef.current = 0;
    lastTickRef.current = performance.now();
    setPlaying(true);

    const triggerRange = (start: number, end: number) => {
      for (const st of steps) {
        if (st.beat >= start && st.beat < end) {
          sharedAudioEngine.playAutoNote({
            frequency: st.frequency,
            velocity: st.velocity,
            duration: st.duration,
            waveform: st.waveform,
            pan: st.pan,
            volume: master.volume,
          });
        }
      }
    };

    triggerRange(0, 0.02);
    timerRef.current = window.setInterval(() => {
      const now = performance.now();
      const dtSec = Math.min(0.15, Math.max(0, (now - lastTickRef.current) / 1000));
      lastTickRef.current = now;
      const prev = lastBeatRef.current;
      let next = prev + dtSec * (bpm / 60);
      if (next >= loopBeats) {
        triggerRange(prev, loopBeats);
        next = next % loopBeats;
        triggerRange(0, next);
      } else {
        triggerRange(prev, next);
      }
      lastBeatRef.current = next;
      setPlayBeat(next);
    }, 28);
  };

  const toggleNoteCell = (midi: number, beat: number) => {
    const tol = Math.max(0.08, gridStep * 0.45);
    const existingIdx = steps.findIndex(
      (s) => frequencyToMidi(s.frequency) === midi && Math.abs(s.beat - beat) <= tol,
    );
    if (existingIdx !== -1) {
      setSteps((prev) => prev.filter((_, i) => i !== existingIdx));
      return;
    }
    const freq = midiToFrequency(midi);
    const newStep: AutoTrackStep = {
      beat,
      frequency: freq,
      velocity: 0.72,
      duration: Math.max(0.5, gridStep * 2.2),
      waveform: defaultWave,
      pan: Number((((midi - 60) / 36) * 0.35).toFixed(2)),
    };
    setSteps((prev) => [...prev, newStep].sort((a, b) => a.beat - b.beat));
    sharedAudioEngine.unlockSync(master);
    sharedAudioEngine.playAutoNote({
      frequency: freq,
      velocity: 0.72,
      duration: 1.4,
      waveform: defaultWave,
      volume: master.volume,
    });
  };

  const buildSongObject = (): RealSongPreset => {
    const uniqueMidis = Array.from(new Set(steps.map((s) => frequencyToMidi(s.frequency))))
      .sort((a, b) => a - b)
      .slice(0, 10);
    const stringFrequencies =
      uniqueMidis.length > 0
        ? uniqueMidis.map((m) => ({ label: midiToLabel(m), frequency: midiToFrequency(m) }))
        : [
            { label: 'C4', frequency: 261.63 },
            { label: 'E4', frequency: 329.63 },
            { label: 'G4', frequency: 392.0 },
          ];
    return {
      id: songId,
      name: title.trim() || 'Nova Composição',
      composer: composer.trim() || 'Você',
      keySignature: 'Livre',
      mood: 'Custom',
      bpm,
      loopBeats,
      color: '#00e5ff',
      description: `${steps.length} notas criadas no Composer (${bpm} BPM).`,
      ambience: 'none',
      referencePitch: 440,
      recommendedMaster: { reverbMix: 0.42, delayMix: 0.14, lowpassCutoff: 15000 },
      stringFrequencies,
      steps,
    };
  };

  const handleSave = async () => {
    const song = buildSongObject();
    const res = await createSong(song);
    toast.success(
      res.source === 'api'
        ? `"${song.name}" salva na API e no Catálogo!`
        : `"${song.name}" salva localmente no Catálogo!`,
    );
  };

  const handleSendToStage = async () => {
    const song = buildSongObject();
    await createSong(song);
    await loadRealSong(song, false);
    toast.success('Cordas enviadas para o Palco principal!');
  };

  const handleExportMidi = () => {
    const song = buildSongObject();
    const blob = exportRealSongToMidiBlob(song);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${song.name.replace(/\s+/g, '-').toLowerCase()}.mid`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Arquivo .mid exportado!');
  };

  const handleImportMidi = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseMidiToRealSong(buf, file.name);
      setSongId(parsed.id);
      setTitle(parsed.name);
      setComposer(parsed.composer);
      setBpm(parsed.bpm);
      setLoopBeats(parsed.loopBeats);
      setSteps(parsed.steps);
      await createSong(parsed);
      toast.success(`MIDI importado: ${parsed.steps.length} notas.`);
    } catch (err) {
      toast.error(err instanceof Error ? `Erro ao ler MIDI: ${err.message}` : 'Arquivo MIDI inválido.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="glass-panel flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="outline" size="icon-sm" asChild aria-label="Voltar ao Studio">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Nome da música"
            className="font-display w-36 truncate rounded bg-white/5 px-2 py-1 text-sm font-bold text-white outline-none focus:bg-white/10 sm:w-52"
          />
          <input
            type="text"
            value={composer}
            onChange={(e) => setComposer(e.target.value)}
            aria-label="Compositor"
            className="hidden w-28 truncate rounded bg-white/5 px-2 py-1 text-xs text-slate-300 outline-none focus:bg-white/10 md:block"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mid,.midi"
            className="hidden"
            onChange={(e) => void handleImportMidi(e)}
          />
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload data-icon="inline-start" />
            <span className="hidden sm:inline">.mid</span>
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportMidi} disabled={steps.length === 0}>
            <Download data-icon="inline-start" />
            <span className="hidden sm:inline">Exportar</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleSave()}>
            <Save data-icon="inline-start" />
            <span className="hidden sm:inline">Salvar</span>
          </Button>
          <Button variant={playing ? 'destructive' : 'glow'} size="sm" onClick={togglePlay}>
            {playing ? <Square className="fill-current" data-icon="inline-start" /> : <Play className="fill-current" data-icon="inline-start" />}
            {playing ? 'Parar' : 'Tocar'}
          </Button>
        </div>
      </header>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 bg-black/35 px-3 py-2 text-xs">
        <label className="flex items-center gap-1.5">
          <span className="text-slate-400">BPM</span>
          <input
            type="number"
            min={40}
            max={200}
            value={bpm}
            onChange={(e) => setBpm(Math.max(40, Math.min(200, Number(e.target.value) || 72)))}
            className="font-mono-tech w-14 rounded border border-white/15 bg-black/50 px-1.5 py-0.5 text-center text-white"
          />
        </label>

        <label className="flex items-center gap-1.5">
          <span className="text-slate-400">Tempos</span>
          <select
            value={loopBeats}
            onChange={(e) => setLoopBeats(Number(e.target.value))}
            className="rounded border border-white/15 bg-black/70 px-1.5 py-0.5 text-white"
          >
            {[8, 16, 24, 32, 48, 64].map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1">
          <span className="text-slate-400">Grid:</span>
          {GRID_DIVISIONS.map((g) => (
            <button
              key={g.label}
              type="button"
              onClick={() => setGridStep(g.id)}
              className={cn(
                'cursor-pointer rounded border px-2 py-0.5 text-[10.5px] font-medium',
                gridStep === g.id
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
              )}
            >
              {g.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5">
          <span className="text-slate-400">Timbre</span>
          <select
            value={defaultWave}
            onChange={(e) => setDefaultWave(e.target.value as AutoTrackStep['waveform'])}
            className="rounded border border-white/15 bg-black/70 px-1.5 py-0.5 text-white"
          >
            {WAVE_OPTIONS.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
        </label>

        <div className="ml-auto flex items-center gap-1.5">
          <span className="font-mono-tech text-[10.5px] text-slate-400">{steps.length} notas</span>
          <Button variant="outline" size="sm" onClick={() => void handleSendToStage()}>
            Enviar p/ Palco
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => setSteps([])} title="Limpar tudo" aria-label="Limpar tudo">
            <Trash2 />
          </Button>
        </div>
      </div>

      {/* Piano Roll Neon Grid */}
      <div className="studio-scroll relative flex-1 overflow-auto bg-[#050814]">
        <div className="inline-block min-w-full">
          {PIANO_MIDIS.map((midi) => {
            const label = midiToLabel(midi);
            const isSharp = label.includes('#') || label.includes('b');
            const freq = midiToFrequency(midi);
            const noteColor = frequencyToNeonHex(freq);
            return (
              <div key={midi} className="flex border-b border-white/[0.05]">
                <button
                  type="button"
                  onClick={() => {
                    sharedAudioEngine.unlockSync(master);
                    sharedAudioEngine.playAutoNote({
                      frequency: freq,
                      velocity: 0.75,
                      duration: 1.2,
                      waveform: defaultWave,
                      volume: master.volume,
                    });
                  }}
                  className={cn(
                    'sticky left-0 z-10 flex h-6 w-14 shrink-0 cursor-pointer items-center justify-between border-r border-white/15 px-2 font-mono-tech text-[10px] hover:bg-white/15',
                    isSharp ? 'bg-[#0b1022] text-slate-400' : 'bg-[#121933] text-slate-200',
                  )}
                >
                  <span>{label}</span>
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: noteColor }} />
                </button>

                <div className="flex">
                  {columns.map((beat) => {
                    const tol = Math.max(0.08, gridStep * 0.45);
                    const hasNote = steps.some(
                      (s) => frequencyToMidi(s.frequency) === midi && Math.abs(s.beat - beat) <= tol,
                    );
                    const isMeasureStart = Math.abs(beat % 4) < 0.02;
                    const isBeatStart = Math.abs(beat % 1) < 0.02;
                    const isPlayhead = playing && Math.abs(playBeat - beat) < gridStep * 0.55;

                    return (
                      <button
                        key={beat}
                        type="button"
                        onClick={() => toggleNoteCell(midi, beat)}
                        aria-label={`${label} tempo ${beat}`}
                        className={cn(
                          'h-6 w-8 shrink-0 cursor-pointer border-r transition-colors',
                          isMeasureStart
                            ? 'border-white/25'
                            : isBeatStart
                              ? 'border-white/12'
                              : 'border-white/[0.04]',
                          isPlayhead && 'bg-white/12',
                          !hasNote && 'hover:bg-white/[0.08]',
                        )}
                        style={
                          hasNote
                            ? {
                                backgroundColor: `${noteColor}cc`,
                                boxShadow: `inset 0 0 0 1px #ffffff44, 0 0 8px ${noteColor}66`,
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
