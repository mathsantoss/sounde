import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { sharedAudioEngine, sharedWavRecorder, type GestureTimbre } from '@sounde/audio-engine';
import { Button } from '@/components/ui/button';
import {
  CHORD_QUALITY_OPTIONS,
  CHORD_ROOT_OPTIONS,
  PRISM_PRESETS,
  PRISM_THEMES,
  midiToFrequency,
  parseChordProgression,
  type PrismThemeId,
} from '@/features/prism/chordParser';
import { buildVoiceLineLayout } from '@/features/prism/voiceLineLayout';
import {
  exportProgressionToMidi,
  startCanvasVideoRecording,
  type VideoRecorderHandle,
} from '@/features/prism/prismExporter';
import { VoiceLinesCanvas } from '@/features/prism/components/VoiceLinesCanvas';
import { PrismPianoBar } from '@/features/prism/components/PrismPianoBar';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

type PrismSoundId =
  | 'grand-piano'
  | 'studio-pad'
  | 'gothic-organ'
  | 'full-orchestra'
  | 'rhodes'
  | 'glass-chime';
type ArpPattern = 'up' | 'down' | 'ping-pong';

const SOUND_OPTIONS: Array<{ id: PrismSoundId; label: string; timbre?: GestureTimbre }> = [
  { id: 'grand-piano', label: 'Grand Piano' },
  { id: 'studio-pad', label: 'Studio Pad', timbre: 'warm-pad' },
  { id: 'gothic-organ', label: 'Gothic Organ', timbre: 'soft-organ' },
  { id: 'full-orchestra', label: 'Full Orchestra', timbre: 'choir-pad' },
  { id: 'rhodes', label: 'Rhodes', timbre: 'rhodes' },
  { id: 'glass-chime', label: 'Glass Chime', timbre: 'glass-chime' },
];

export function PrismSynthPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playheadBeatRef = useRef(0);
  const lastChordIdxRef = useRef(-1);
  const lastSubBeatRef = useRef(-1);
  const videoRecRef = useRef<VideoRecorderHandle | null>(null);

  const [progressionInput, setProgressionInput] = useState(PRISM_PRESETS[0].progression);
  const [bpm, setBpm] = useState(PRISM_PRESETS[0].bpm);
  const [beatsPerChord, setBeatsPerChord] = useState(PRISM_PRESETS[0].beatsPerChord);
  const [soundId, setSoundId] = useState<PrismSoundId>(PRISM_PRESETS[0].soundId ?? 'full-orchestra');
  const [themeId, setThemeId] = useState<PrismThemeId>(PRISM_PRESETS[0].theme);
  const [arpeggio, setArpeggio] = useState(false);
  const [arpPattern, setArpPattern] = useState<ArpPattern>('up');
  const [drums, setDrums] = useState(false);
  const [voiceLeading, setVoiceLeading] = useState(true);
  const [transpose, setTranspose] = useState(0);
  const [filterCutoff, setFilterCutoff] = useState(3400);
  const [glowScale, setGlowScale] = useState(1.0);
  const [curveSmoothness, setCurveSmoothness] = useState(0.72);
  const [showNoteLabels, setShowNoteLabels] = useState(true);
  const [builderRoot, setBuilderRoot] = useState<string>('D');
  const [builderQuality, setBuilderQuality] = useState<string>('m');
  const [sidebarTab, setSidebarTab] = useState<'acordes' | 'som' | 'visual'>('acordes');
  const [showBuilder, setShowBuilder] = useState(false);
  const [voiceOverrides, setVoiceOverrides] = useState<Record<number, number[]>>({});
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [activeChordIdx, setActiveChordIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordingWav, setRecordingWav] = useState(false);
  const [recordingVideo, setRecordingVideo] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);

  const playingRef = useRef(playing);
  const bpmRef = useRef(bpm);
  const loopRef = useRef(loop);
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);
  const soundIdRef = useRef(soundId);
  const arpeggioRef = useRef(arpeggio);
  const arpPatternRef = useRef(arpPattern);
  const drumsRef = useRef(drums);
  const filterCutoffRef = useRef(filterCutoff);
  playingRef.current = playing;
  bpmRef.current = bpm;
  loopRef.current = loop;
  mutedRef.current = muted;
  volumeRef.current = volume;
  soundIdRef.current = soundId;
  arpeggioRef.current = arpeggio;
  arpPatternRef.current = arpPattern;
  drumsRef.current = drums;
  filterCutoffRef.current = filterCutoff;

  const parsedChords = useMemo(() => parseChordProgression(progressionInput), [progressionInput]);
  const layout = useMemo(
    () => buildVoiceLineLayout(parsedChords, beatsPerChord, voiceLeading, transpose, voiceOverrides),
    [parsedChords, beatsPerChord, voiceLeading, transpose, voiceOverrides],
  );
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const hasVoiceOverrides = Object.keys(voiceOverrides).length > 0;

  const theme = PRISM_THEMES[themeId];
  const activeChord = layout.chords[activeChordIdx] ?? layout.chords[0] ?? null;
  const totalSec = (layout.totalBeats * 60) / Math.max(40, bpm);

  const triggerChordAudio = useCallback((chordIdx: number) => {
    const lay = layoutRef.current;
    const ch = lay.chords[chordIdx];
    if (!ch || mutedRef.current) return;

    const vol = volumeRef.current;
    const secPerBeat = 60 / Math.max(40, bpmRef.current);
    const dur = Math.max(0.4, (ch.endBeat - ch.startBeat) * secPerBeat);

    if (soundIdRef.current === 'grand-piano') {
      sharedAudioEngine.releaseSustainedChord(0.18);
      ch.frequencies.forEach((freq, i) => {
        sharedAudioEngine.playInstrumentNote('piano', 'warm', {
          stringId: `prism-${chordIdx}-${i}`,
          frequency: freq,
          velocity: i === 0 ? 0.78 : 0.64,
          duration: dur + 0.6,
          volume: vol * 0.72,
          pan: -0.25 + (i / Math.max(1, ch.frequencies.length - 1)) * 0.5,
        });
      });
    } else {
      const opt = SOUND_OPTIONS.find((s) => s.id === soundIdRef.current);
      sharedAudioEngine.setSustainedChord({
        frequencies: ch.frequencies.slice(1),
        bassFrequency: ch.frequencies[0] ?? null,
        timbre: opt?.timbre ?? 'warm-pad',
        volume: vol * 0.68,
        filterCutoff: filterCutoffRef.current,
        vibratoDepth: 0.14,
      });
    }
  }, []);

  // Audio playback clock synchronized with VoiceLinesCanvas via playheadBeatRef
  useEffect(() => {
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    sharedAudioEngine.preloadPianoSamples();

    let rafId = 0;
    let lastTs = performance.now();
    let lastTimeEmit = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (playingRef.current) {
        const lay = layoutRef.current;
        const totalBeats = Math.max(1, lay.totalBeats);
        const beatsPerSec = bpmRef.current / 60;
        let nextBeat = playheadBeatRef.current + dt * beatsPerSec;

        if (nextBeat >= totalBeats) {
          if (loopRef.current) {
            nextBeat %= totalBeats;
            lastChordIdxRef.current = -1;
            lastSubBeatRef.current = -1;
          } else {
            nextBeat = totalBeats;
            setPlaying(false);
            sharedAudioEngine.releaseSustainedChord(0.35);
          }
        }
        playheadBeatRef.current = nextBeat;

        // Detect active chord index transition
        let idx = 0;
        for (let i = 0; i < lay.chords.length; i++) {
          if (nextBeat >= lay.chords[i].startBeat && nextBeat < lay.chords[i].endBeat) {
            idx = i;
            break;
          }
        }
        if (idx !== lastChordIdxRef.current) {
          lastChordIdxRef.current = idx;
          setActiveChordIdx(idx);
          triggerChordAudio(idx);
        }

        // Sub-beat triggers for Arpeggio & Drums
        const subBeat = Math.floor(nextBeat * 2);
        if (subBeat !== lastSubBeatRef.current) {
          lastSubBeatRef.current = subBeat;
          const ch = lay.chords[idx];
          if (!mutedRef.current && ch) {
            if (arpeggioRef.current && ch.frequencies.length > 0) {
              const len = ch.frequencies.length;
              let arpIdx = subBeat % len;
              if (arpPatternRef.current === 'down') {
                arpIdx = len - 1 - (subBeat % len);
              } else if (arpPatternRef.current === 'ping-pong' && len > 1) {
                const cycle = len * 2 - 2;
                const pos = subBeat % cycle;
                arpIdx = pos < len ? pos : cycle - pos;
              }
              const arpFreq = ch.frequencies[arpIdx];
              sharedAudioEngine.playInstrumentNote('piano', 'warm', {
                stringId: `prism-arp-${subBeat}`,
                frequency: arpFreq * (subBeat % 4 === 3 ? 2 : 1),
                velocity: 0.48,
                duration: 0.85,
                volume: volumeRef.current * 0.55,
              });
            }
            if (drumsRef.current) {
              const beatInBar = subBeat % 8;
              if (beatInBar === 0 || beatInBar === 4) sharedAudioEngine.playDrum('kick', 0.65);
              if (beatInBar === 2 || beatInBar === 6) sharedAudioEngine.playDrum('snare', 0.38);
              sharedAudioEngine.playDrum('hihat-closed', beatInBar % 2 === 0 ? 0.32 : 0.2);
            }
          }
        }

        // Throttle time readout updates (~10Hz) so React stays light
        if (now - lastTimeEmit > 100) {
          lastTimeEmit = now;
          setElapsedSec((nextBeat * 60) / Math.max(40, bpmRef.current));
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      sharedAudioEngine.releaseSustainedChord(0.2);
    };
  }, [triggerChordAudio]);

  const togglePlay = () => {
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    sharedAudioEngine.preloadPianoSamples();
    if (!playing) {
      if (playheadBeatRef.current >= layout.totalBeats - 0.05) {
        playheadBeatRef.current = 0;
        lastChordIdxRef.current = -1;
      }
      lastChordIdxRef.current = activeChordIdx;
      triggerChordAudio(activeChordIdx);
      setPlaying(true);
    } else {
      setPlaying(false);
      sharedAudioEngine.releaseSustainedChord(0.32);
    }
  };

  const handleScrub = (nextSec: number) => {
    const beat = Math.max(0, Math.min(layout.totalBeats - 0.01, (nextSec * bpm) / 60));
    playheadBeatRef.current = beat;
    setElapsedSec(nextSec);
    const idx = layout.chords.findIndex((c) => beat >= c.startBeat && beat < c.endBeat);
    if (idx >= 0) {
      lastChordIdxRef.current = idx;
      setActiveChordIdx(idx);
      if (playing) triggerChordAudio(idx);
    }
  };

  const applyPreset = (presetId: string) => {
    const p = PRISM_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setProgressionInput(p.progression);
    setBpm(p.bpm);
    setBeatsPerChord(p.beatsPerChord);
    setThemeId(p.theme);
    if (p.soundId) setSoundId(p.soundId);
    setVoiceOverrides({});
    playheadBeatRef.current = 0;
    lastChordIdxRef.current = -1;
    setActiveChordIdx(0);
    setElapsedSec(0);
  };

  const commitTokens = (tokens: string[]) => {
    setVoiceOverrides({});
    setProgressionInput(tokens.join(' '));
    playheadBeatRef.current = 0;
    lastChordIdxRef.current = -1;
    setActiveChordIdx(0);
  };

  const handleEditVoiceNote = useCallback((chordIndex: number, voiceIndex: number, newMidi: number) => {
    const ch = layoutRef.current.chords[chordIndex];
    if (!ch) return;
    const base = [...ch.midis];
    const targetIdx = Math.min(voiceIndex, base.length - 1);
    base[targetIdx] = Math.max(32, Math.min(92, newMidi));
    setVoiceOverrides((prev) => ({
      ...prev,
      [chordIndex]: base,
    }));
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    sharedAudioEngine.playInstrumentNote('piano', 'warm', {
      stringId: `prism-drag-${chordIndex}-${voiceIndex}`,
      frequency: midiToFrequency(newMidi),
      velocity: 0.72,
      duration: 1.1,
      volume: volumeRef.current * 0.75,
    });
  }, []);

  const handleAddBuilderChord = () => {
    const symbol = `${builderRoot}${builderQuality}`;
    const existing = parsedChords.map((c) => c.symbol);
    commitTokens([...existing, symbol]);
  };

  const handleRemoveChord = (idx: number) => {
    const existing = parsedChords.map((c) => c.symbol);
    if (existing.length <= 1) return;
    existing.splice(idx, 1);
    commitTokens(existing);
  };

  const handleMoveChord = (idx: number, delta: -1 | 1) => {
    const existing = parsedChords.map((c) => c.symbol);
    const target = idx + delta;
    if (target < 0 || target >= existing.length) return;
    const [item] = existing.splice(idx, 1);
    existing.splice(target, 0, item);
    commitTokens(existing);
  };

  const handleJumpToChord = (idx: number) => {
    const ch = layout.chords[idx];
    if (!ch) return;
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    playheadBeatRef.current = ch.startBeat;
    lastChordIdxRef.current = idx;
    setActiveChordIdx(idx);
    setElapsedSec((ch.startBeat * 60) / Math.max(40, bpm));
    triggerChordAudio(idx);
  };

  const handleExportMidi = () => {
    if (layout.chords.length === 0) return;
    exportProgressionToMidi(layout.chords, bpm);
    toast.success('Progressão exportada em .mid');
  };

  const handleToggleWav = () => {
    if (!recordingWav) {
      sharedAudioEngine.unlockSync(useStudioStore.getState().master);
      const ctx = sharedAudioEngine.getAudioContext();
      const tap = sharedAudioEngine.getRecordTapNode();
      if (!ctx || !tap) {
        toast.error('Inicie a reprodução antes de gravar WAV.');
        return;
      }
      sharedWavRecorder.start(ctx, tap);
      setRecordingWav(true);
      toast.info('Gravação WAV iniciada.');
    } else {
      const blob = sharedWavRecorder.stop();
      setRecordingWav(false);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `prism-synth-${Date.now()}.wav`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Áudio WAV salvo.');
      }
    }
  };

  const handleToggleVideo = async () => {
    if (!recordingVideo) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const handle = startCanvasVideoRecording(canvas);
      if (!handle) {
        toast.error('Gravação de vídeo não suportada neste navegador.');
        return;
      }
      videoRecRef.current = handle;
      setRecordingVideo(true);
      toast.info('Gravando vídeo (.webm) do Voice Lines...');
    } else {
      setRecordingVideo(false);
      const blob = await videoRecRef.current?.stop();
      videoRecRef.current = null;
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `prism-synth-${Date.now()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Vídeo .webm salvo.');
      }
    }
  };

  const controlsBody = (
    <div className="flex flex-col gap-3">
      {/* Clean 3-tab segmented switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/45 p-1">
        {(
          [
            { id: 'acordes', label: 'Acordes' },
            { id: 'som', label: 'Som' },
            { id: 'visual', label: 'Visual' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSidebarTab(tab.id)}
            className={cn(
              'min-h-[32px] cursor-pointer rounded-lg text-[11px] font-semibold transition-colors [@media(pointer:coarse)]:min-h-[38px]',
              sidebarTab === tab.id
                ? 'bg-cyan-500/22 text-cyan-100 ring-1 ring-cyan-400/40'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {sidebarTab === 'acordes' ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-cyan-400/20 bg-cyan-500/10 px-2.5 py-2 text-[10.5px] leading-snug text-cyan-100">
            <span>Arraste qualquer linha no gráfico para cima/baixo para mudar a nota.</span>
            {hasVoiceOverrides ? (
              <button
                type="button"
                onClick={() => setVoiceOverrides({})}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-black/40 px-1.5 py-1 text-[10px] font-semibold text-white hover:bg-white/10"
                title="Voltar às notas originais dos acordes"
              >
                <RotateCcw className="size-3" />
                Reset
              </button>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Presets
            </span>
            <div className="flex flex-wrap gap-1">
              {PRISM_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={cn(
                    'min-h-[28px] cursor-pointer rounded-md border px-2 text-[10.5px] font-medium transition-colors [@media(pointer:coarse)]:min-h-[36px]',
                    progressionInput.trim() === p.progression
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                Sequência ({parsedChords.length})
              </span>
              <button
                type="button"
                onClick={() => setShowBuilder((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/22"
              >
                <Plus className="size-3" />
                {showBuilder ? 'Fechar' : 'Novo acorde'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {parsedChords.map((ch, idx) => (
                <div
                  key={`${ch.symbol}-${idx}`}
                  className={cn(
                    'flex items-center overflow-hidden rounded-lg border text-[10.5px] font-semibold transition-colors',
                    idx === activeChordIdx
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                      : voiceOverrides[idx]
                        ? 'border-amber-400/50 bg-amber-500/12 text-amber-100'
                        : 'border-white/12 bg-white/[0.04] text-slate-200',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => handleMoveChord(idx, -1)}
                    disabled={idx === 0}
                    className="cursor-pointer px-0.5 py-1 text-slate-400 hover:text-white disabled:opacity-25"
                    aria-label={`Mover ${ch.symbol} para esquerda`}
                  >
                    <ChevronLeft className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleJumpToChord(idx)}
                    className="cursor-pointer px-1 py-1 font-mono-tech"
                    title="Tocar e ir para este acorde"
                  >
                    {ch.symbol}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveChord(idx, 1)}
                    disabled={idx === parsedChords.length - 1}
                    className="cursor-pointer px-0.5 py-1 text-slate-400 hover:text-white disabled:opacity-25"
                    aria-label={`Mover ${ch.symbol} para direita`}
                  >
                    <ChevronRight className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveChord(idx)}
                    disabled={parsedChords.length <= 1}
                    className="cursor-pointer px-0.5 py-1 text-slate-400 hover:text-rose-300 disabled:opacity-25"
                    aria-label={`Remover ${ch.symbol}`}
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>

            {showBuilder ? (
              <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/35 p-2">
                <div className="grid grid-cols-6 gap-1">
                  {CHORD_ROOT_OPTIONS.map((root) => (
                    <button
                      key={root}
                      type="button"
                      onClick={() => setBuilderRoot(root)}
                      className={cn(
                        'min-h-[26px] cursor-pointer rounded text-[10px] font-mono-tech font-semibold transition-colors',
                        builderRoot === root
                          ? 'bg-cyan-500/30 text-cyan-100 ring-1 ring-cyan-400/60'
                          : 'bg-white/[0.04] text-slate-300 hover:bg-white/10',
                      )}
                    >
                      {root}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {CHORD_QUALITY_OPTIONS.map((q) => (
                    <button
                      key={q.id || 'maj'}
                      type="button"
                      onClick={() => setBuilderQuality(q.id)}
                      className={cn(
                        'min-h-[24px] cursor-pointer rounded text-[10px] font-medium transition-colors',
                        builderQuality === q.id
                          ? 'bg-fuchsia-500/30 text-fuchsia-100 ring-1 ring-fuchsia-400/60'
                          : 'bg-white/[0.04] text-slate-300 hover:bg-white/10',
                      )}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleAddBuilderChord}
                  className="flex min-h-[32px] w-full cursor-pointer items-center justify-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/18 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/28"
                >
                  <Plus className="size-3.5" />
                  Adicionar {builderRoot}
                  {builderQuality}
                </button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="prism-progression"
              className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400"
            >
              Texto direto
            </label>
            <textarea
              id="prism-progression"
              rows={2}
              value={progressionInput}
              onChange={(e) => {
                setVoiceOverrides({});
                setProgressionInput(e.target.value);
                playheadBeatRef.current = 0;
                lastChordIdxRef.current = -1;
                setActiveChordIdx(0);
              }}
              placeholder="Ex: Dm Eb Dm C Bb Am Dm"
              className="w-full resize-none rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 font-mono-tech text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none sm:text-xs"
            />
          </div>
        </div>
      ) : null}

      {sidebarTab === 'som' ? (
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Instrumento
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {SOUND_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSoundId(opt.id);
                    if (playing) triggerChordAudio(activeChordIdx);
                  }}
                  className={cn(
                    'flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors [@media(pointer:coarse)]:min-h-[42px]',
                    soundId === opt.id
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                  )}
                >
                  <Music2 className="size-3 shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-[11px] text-slate-300">
              <span>Tempo</span>
              <span className="font-mono-tech text-emerald-300">{bpm} BPM</span>
            </div>
            <input
              type="range"
              min={50}
              max={160}
              step={1}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              style={{ '--slider-accent': '#10b981' } as React.CSSProperties}
              className="studio-slider"
            />

            <div className="mt-1 flex justify-between text-[11px] text-slate-300">
              <span>Tempos / acorde</span>
              <span className="font-mono-tech text-cyan-300">{beatsPerChord}</span>
            </div>
            <input
              type="range"
              min={2}
              max={8}
              step={1}
              value={beatsPerChord}
              onChange={(e) => setBeatsPerChord(Number(e.target.value))}
              style={{ '--slider-accent': '#00e5ff' } as React.CSSProperties}
              className="studio-slider"
            />

            <div className="mt-1 flex justify-between text-[11px] text-slate-300">
              <span>Transpor</span>
              <span className="font-mono-tech text-amber-300">
                {transpose > 0 ? `+${transpose}` : transpose} st
              </span>
            </div>
            <input
              type="range"
              min={-6}
              max={6}
              step={1}
              value={transpose}
              onChange={(e) => setTranspose(Number(e.target.value))}
              style={{ '--slider-accent': '#f59e0b' } as React.CSSProperties}
              className="studio-slider"
            />

            <div className="mt-1 flex justify-between text-[11px] text-slate-300">
              <span>Filtro (Cutoff)</span>
              <span className="font-mono-tech text-fuchsia-300">{filterCutoff} Hz</span>
            </div>
            <input
              type="range"
              min={600}
              max={9000}
              step={100}
              value={filterCutoff}
              onChange={(e) => setFilterCutoff(Number(e.target.value))}
              style={{ '--slider-accent': '#d946ef' } as React.CSSProperties}
              className="studio-slider"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setArpeggio((v) => !v)}
              className={cn(
                'min-h-[36px] cursor-pointer rounded-lg border px-2 text-[11px] font-medium transition-colors [@media(pointer:coarse)]:min-h-[42px]',
                arpeggio
                  ? 'border-fuchsia-400/55 bg-fuchsia-500/18 text-fuchsia-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-400',
              )}
            >
              Arpeggio: {arpeggio ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setDrums((v) => !v)}
              className={cn(
                'min-h-[36px] cursor-pointer rounded-lg border px-2 text-[11px] font-medium transition-colors [@media(pointer:coarse)]:min-h-[42px]',
                drums
                  ? 'border-amber-400/55 bg-amber-500/18 text-amber-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-400',
              )}
            >
              Drums: {drums ? 'ON' : 'OFF'}
            </button>
          </div>

          {arpeggio ? (
            <div className="grid grid-cols-3 gap-1">
              {(['up', 'down', 'ping-pong'] as ArpPattern[]).map((pat) => (
                <button
                  key={pat}
                  type="button"
                  onClick={() => setArpPattern(pat)}
                  className={cn(
                    'min-h-[30px] cursor-pointer rounded-md border text-[10px] font-medium capitalize transition-colors',
                    arpPattern === pat
                      ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-400',
                  )}
                >
                  {pat}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {sidebarTab === 'visual' ? (
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Tema & Neon
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(PRISM_THEMES) as PrismThemeId[]).map((id) => {
                const t = PRISM_THEMES[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setThemeId(id)}
                    className={cn(
                      'flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 text-[10.5px] font-medium transition-colors [@media(pointer:coarse)]:min-h-[42px]',
                      themeId === id
                        ? 'border-white/50 bg-white/15 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                    )}
                  >
                    <span className="size-2 rounded-full" style={{ backgroundColor: t.swatch }} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-[11px] text-slate-300">
              <span>Brilho / Espessura</span>
              <span className="font-mono-tech text-cyan-300">{glowScale.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.8}
              step={0.1}
              value={glowScale}
              onChange={(e) => setGlowScale(Number(e.target.value))}
              style={{ '--slider-accent': '#38bdf8' } as React.CSSProperties}
              className="studio-slider"
            />

            <div className="mt-1 flex justify-between text-[11px] text-slate-300">
              <span>Suavidade da curva</span>
              <span className="font-mono-tech text-emerald-300">{curveSmoothness.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.15}
              max={1.4}
              step={0.05}
              value={curveSmoothness}
              onChange={(e) => setCurveSmoothness(Number(e.target.value))}
              style={{ '--slider-accent': '#34d399' } as React.CSSProperties}
              className="studio-slider"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setVoiceLeading((v) => !v)}
              className={cn(
                'min-h-[36px] cursor-pointer rounded-lg border px-2 text-[11px] font-medium transition-colors [@media(pointer:coarse)]:min-h-[42px]',
                voiceLeading
                  ? 'border-cyan-400/55 bg-cyan-500/18 text-cyan-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-400',
              )}
            >
              Voices: {voiceLeading ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setShowNoteLabels((v) => !v)}
              className={cn(
                'min-h-[36px] cursor-pointer rounded-lg border px-2 text-[11px] font-medium transition-colors [@media(pointer:coarse)]:min-h-[42px]',
                showNoteLabels
                  ? 'border-emerald-400/55 bg-emerald-500/18 text-emerald-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-400',
              )}
            >
              Notas: {showNoteLabels ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="glass-panel z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-3 pt-[env(safe-area-inset-top)] sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="outline" size="icon-sm" asChild aria-label="Voltar ao palco">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <Sparkles className="size-4 shrink-0 text-fuchsia-300" />
          <div className="min-w-0">
            <h1 className="font-display truncate text-xs font-bold sm:text-sm">
              Prism Synth
            </h1>
            <p className="hidden truncate text-[10.5px] text-muted-foreground sm:block">
              Voice lines · {parsedChords.length} acordes
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
            <Link to="/gestos/cordas">
              <Music2 data-icon="inline-start" />
              <span>Gestos AR</span>
            </Link>
          </Button>
          <Button
            variant={mobileControlsOpen ? 'secondary' : 'outline'}
            size="icon-sm"
            onClick={() => setMobileControlsOpen((v) => !v)}
            aria-label="Abrir ajustes do Prism Synth"
            className="lg:hidden"
          >
            {mobileControlsOpen ? <X /> : <SlidersHorizontal />}
          </Button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Studio Sidebar */}
        <aside className="glass-panel studio-scroll hidden w-72 shrink-0 flex-col gap-4 overflow-y-auto border-y-0 border-l-0 p-4 lg:flex">
          {controlsBody}
        </aside>

        {/* Main Voice Lines + Bloom View */}
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Mobile Bloom Hero Header */}
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex flex-col items-center gap-0.5 text-center lg:hidden">
            <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.22em] text-slate-300/75">
              BLOOM · CHORD PROGRESSION
            </span>
            {activeChord ? (
              <>
                <div className="font-display text-4xl font-semibold leading-none tracking-tight text-white drop-shadow-[0_0_24px_rgba(255,255,255,0.28)]">
                  <span>{activeChord.chord.root}</span>
                  {activeChord.chord.accidental ? (
                    <sup className="ml-0.5 text-xl font-normal text-slate-200">
                      {activeChord.chord.accidental}
                    </sup>
                  ) : null}
                  <span className="ml-1 text-2xl font-normal text-slate-300">
                    {activeChord.chord.suffix}
                  </span>
                </div>
                <span className="font-mono-tech text-[11px] text-slate-300/80">
                  {activeChord.chord.roman} · {activeChord.chord.noteNames.join('  ')}
                </span>
              </>
            ) : null}
          </div>

          <div className="relative min-h-0 flex-1">
            <VoiceLinesCanvas
              ref={canvasRef}
              layout={layout}
              theme={theme}
              playheadBeatRef={playheadBeatRef}
              activeChordIndex={activeChordIdx}
              playing={playing}
              glowScale={glowScale}
              curveSmoothness={curveSmoothness}
              showNoteLabels={showNoteLabels}
              onEditVoiceNote={handleEditVoiceNote}
              onTogglePlay={togglePlay}
              className="h-full w-full"
            />
          </div>

          {/* Bottom Mini Piano + Transport */}
          <div className="flex shrink-0 flex-col gap-2.5 border-t border-white/10 bg-[#070a14]/95 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
            <PrismPianoBar activeMidis={activeChord?.midis ?? []} theme={theme} />

            {/* Transport bar */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Button
                variant={playing ? 'secondary' : 'glow'}
                size="icon"
                onClick={togglePlay}
                aria-label={playing ? 'Pausar progressão' : 'Tocar progressão'}
                className="rounded-full"
              >
                {playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
              </Button>

              <Button
                variant={loop ? 'secondary' : 'outline'}
                size="icon-sm"
                onClick={() => setLoop((v) => !v)}
                aria-label="Alternar loop"
              >
                <Repeat className={loop ? 'text-emerald-300' : ''} />
              </Button>

              <input
                type="range"
                min={0}
                max={Math.max(0.5, totalSec)}
                step={0.05}
                value={Math.min(elapsedSec, totalSec)}
                onChange={(e) => handleScrub(Number(e.target.value))}
                style={{ '--slider-accent': '#10b981' } as React.CSSProperties}
                className="studio-slider min-w-[100px] flex-1"
                aria-label="Progresso da reprodução"
              />

              <span className="min-w-[82px] text-right font-mono-tech text-[11px] text-slate-300">
                {elapsedSec.toFixed(1)} / {totalSec.toFixed(1)}s
              </span>

              <span className="min-w-[44px] text-right font-mono-tech text-[11px] text-cyan-200 lg:hidden">
                {activeChordIdx + 1} / {Math.max(1, layout.chords.length)}
              </span>

              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => setMuted((v) => !v)}
                aria-label={muted ? 'Ativar som' : 'Silenciar'}
              >
                {muted ? <VolumeX className="text-rose-300" /> : <Volume2 />}
              </Button>

              <div className="hidden w-20 items-center sm:flex">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  style={{ '--slider-accent': '#00e5ff' } as React.CSSProperties}
                  className="studio-slider"
                  aria-label="Volume do Prism Synth"
                />
              </div>
            </div>

            {/* Export bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={handleExportMidi}>
                <Download data-icon="inline-start" />
                <span>MIDI (.mid)</span>
              </Button>
              <Button
                variant={recordingWav ? 'destructive' : 'outline'}
                size="sm"
                onClick={handleToggleWav}
              >
                <Download data-icon="inline-start" />
                <span>{recordingWav ? 'Parar WAV' : 'WAV'}</span>
              </Button>
              <Button
                variant={recordingVideo ? 'destructive' : 'outline'}
                size="sm"
                onClick={() => void handleToggleVideo()}
              >
                <Film data-icon="inline-start" />
                <span>{recordingVideo ? 'Parar Vídeo' : 'Vídeo .webm'}</span>
              </Button>
            </div>
          </div>
        </main>

        {/* Mobile Bottom Sheet Drawer */}
        {mobileControlsOpen ? (
          <div
            className="fixed inset-0 top-14 z-40 flex flex-col justify-end bg-black/65 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileControlsOpen(false)}
          >
            <div
              className="glass-panel studio-scroll max-h-[72dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-x-0 border-b-0 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
                  Ajustes Prism Synth
                </span>
                <button
                  type="button"
                  onClick={() => setMobileControlsOpen(false)}
                  className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label="Fechar ajustes"
                >
                  <X className="size-4" />
                </button>
              </div>
              {controlsBody}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
