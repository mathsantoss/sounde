import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Music2, Pause, Play, SlidersHorizontal, SwitchCamera, Trash2 } from 'lucide-react';
import { INSTRUMENT_OPTIONS, type InstrumentMode, type RealSongPreset } from '@sounde/shared';
import {
  ArStringsEngine,
  computeObjectCoverTransform,
  type AirString,
  type ArStringsEvent,
  type CameraFacingMode,
  type StringPresetLayout,
} from '@sounde/ar-engine';
import { sharedAudioEngine, type AmbienceType } from '@sounde/audio-engine';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ArPageShell } from '@/features/ar/components/ArPageShell';
import { AudioBoostControl } from '@/features/ar/components/AudioBoostControl';
import { DraggablePanel } from '@/features/ar/components/DraggablePanel';
import { DualHandVirtualMenu } from '@/features/ar/components/DualHandVirtualMenu';
import { GestureGuidePanel } from '@/features/ar/components/GestureGuidePanel';
import { SongStringsDrawer } from '@/features/ar/components/SongStringsDrawer';
import { useHandTracking } from '@/features/ar/hooks/useHandTracking';
import {
  drawArString,
  drawHandSkeletonAndCursor,
  drawHorizontalVuMeter,
  drawMinimalHandDots,
  drawNoteFlash,
} from '@/features/ar/renderers/arCanvasHelpers';
import { drawDepthWaveform } from '@/features/ar/renderers/depthWaveform';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

const AMBIENCE_CYCLE: Array<{ id: AmbienceType; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'rain', label: 'Chuva' },
  { id: 'wind', label: 'Brisa' },
  { id: 'ocean', label: 'Mar' },
  { id: 'vinyl', label: 'Vinil' },
  { id: 'cosmos', label: 'Cosmos' },
];

const SCALE_CYCLE = ['free', 'hirajoshi', 'pentatonic', 'major', 'minor'] as const;
const THICKNESS_CYCLE = [
  { value: 2, label: 'Fina' },
  { value: 4, label: 'Média' },
  { value: 7, label: 'Grossa' },
];

export function ArStringsPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef(new ArStringsEngine());
  const flashRef = useRef<{ label: string; sub: string; color: string; life: number } | null>(null);
  const lerpColorRef = useRef({ r: 0, g: 229, b: 255 });
  const wavePhaseRef = useRef(0);
  const waveDegreeRef = useRef(0);
  const pointerDownRef = useRef(false);
  const prevPointerRef = useRef<{ x: number; y: number; ts: number } | null>(null);
  const lastBendFlashRef = useRef(0);
  const isStretchingRef = useRef(false);
  const guideSongRef = useRef<RealSongPreset | null>(null);
  const guideStepIdxRef = useRef(0);

  const [sustain, setSustain] = useState(false);
  const [thickness, setThickness] = useState(4);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [stringCount, setStringCount] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showSongs, setShowSongs] = useState(false);
  const [showGuides, setShowGuides] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );
  const [isStretching, setIsStretching] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>('user');
  const [activeSongId, setActiveSongId] = useState<string | null>(null);
  const [songLayout, setSongLayout] = useState<StringPresetLayout>('columns');
  const [guideEnabled, setGuideEnabled] = useState(true);
  const [songAutoPlaying, setSongAutoPlaying] = useState(false);
  const autoPlayBeatRef = useRef(0);
  const autoPlayLastIdxRef = useRef(-1);

  const sustainRef = useRef(sustain);
  const thicknessRef = useRef(thickness);
  const showSkeletonRef = useRef(showSkeleton);
  const guideEnabledRef = useRef(guideEnabled);
  sustainRef.current = sustain;
  thicknessRef.current = thickness;
  showSkeletonRef.current = showSkeleton;
  guideEnabledRef.current = guideEnabled;

  const master = useStudioStore((s) => s.master);
  const instrumentMode = useStudioStore((s) => s.instrumentMode);
  const ambienceType = useStudioStore((s) => s.ambienceType);
  const updateMaster = useStudioStore((s) => s.updateMaster);
  const setInstrumentMode = useStudioStore((s) => s.setInstrumentMode);
  const setAmbienceType = useStudioStore((s) => s.setAmbienceType);

  const advanceGuideIfMatched = useCallback((plucked: AirString) => {
    const song = guideSongRef.current;
    if (!song || !guideEnabledRef.current || song.steps.length === 0) return;
    const step = song.steps[guideStepIdxRef.current % song.steps.length];
    if (!step) return;
    const ratio = Math.abs(Math.log2(Math.max(20, plucked.baseFrequency) / Math.max(20, step.frequency)));
    if (ratio < 0.08) {
      guideStepIdxRef.current = (guideStepIdxRef.current + 1) % song.steps.length;
    }
  }, []);

  const dispatchEngineEvent = useCallback(
    (ev: ArStringsEvent) => {
      const st = useStudioStore.getState();
      if (ev.type === 'created' || ev.type === 'plucked') {
        const mode: InstrumentMode = st.instrumentMode === 'drums' ? 'strings' : st.instrumentMode;
        sharedAudioEngine.playInstrumentNote(mode, st.synthStyle, {
          stringId: ev.string.id,
          frequency: ev.string.frequency,
          velocity: ev.velocity,
          duration: sustainRef.current ? 8.5 : 3.4,
          damping: Math.min(0.8, 0.18 + (thicknessRef.current / 10) * 0.45),
          volume: st.master.volume,
        });
        flashRef.current = {
          label: ev.string.noteLabel,
          sub: `${Math.round(ev.string.frequency)} Hz · ${mode}`,
          color: ev.string.color,
          life: 1,
        };
        const semi = Math.round(12 * Math.log2(Math.max(20, ev.string.frequency) / 130.81));
        waveDegreeRef.current = ((semi % 7) + 7) % 7;
        if (ev.type === 'created') setStringCount(engineRef.current.getStrings().length);
        else advanceGuideIfMatched(ev.string);
      } else if (ev.type === 'bent') {
        sharedAudioEngine.bendString(ev.string.id, ev.semitones);
        const now = performance.now();
        if (now - lastBendFlashRef.current > 80) {
          lastBendFlashRef.current = now;
          const sign = ev.semitones >= 0 ? '+' : '';
          flashRef.current = {
            label: ev.string.noteLabel,
            sub: `Bend ${sign}${ev.semitones.toFixed(1)} st · ${Math.round(ev.string.frequency)} Hz`,
            color: ev.string.color,
            life: 0.75,
          };
        }
      } else if (ev.type === 'muted') {
        sharedAudioEngine.muteString(ev.stringId, 0.92);
      }
    },
    [advanceGuideIfMatched],
  );

  const { handsRef, status } = useHandTracking({
    videoRef,
    facingMode,
    onHands: (hands, timestampMs) => {
      const st = useStudioStore.getState();
      const events = engineRef.current.processHands(hands, timestampMs, st.master.snapScale);
      for (const ev of events) {
        dispatchEngineEvent(ev);
      }
      const nextStretching = engineRef.current.isStretchingActive();
      if (isStretchingRef.current !== nextStretching) {
        isStretchingRef.current = nextStretching;
        setIsStretching(nextStretching);
      }
    },
  });

  useEffect(() => {
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    sharedAudioEngine.preloadPianoSamples();
    let rafId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      engineRef.current.stepDecay(dt, sustainRef.current);

      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(100, rect.width);
        const h = Math.max(100, rect.height);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          const tf = computeObjectCoverTransform(
            video?.videoWidth || 640,
            video?.videoHeight || 480,
            w,
            h,
          );
          const toPx = (nx: number, ny: number) => ({
            x: tf.offsetX + nx * tf.drawW,
            y: tf.offsetY + ny * tf.drawH,
          });

          const guideSong = guideSongRef.current;
          const nextGuideFreq =
            guideSong && guideEnabledRef.current && guideSong.steps.length > 0
              ? guideSong.steps[guideStepIdxRef.current % guideSong.steps.length]?.frequency ?? null
              : null;
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);

          for (const s of engineRef.current.getStrings()) {
            const p1 = toPx(s.x1, s.y1);
            const p2 = toPx(s.x2, s.y2);
            const isGuideTarget =
              nextGuideFreq !== null &&
              Math.abs(Math.log2(Math.max(20, s.baseFrequency) / Math.max(20, nextGuideFreq))) < 0.08;
            const label =
              Math.abs(s.bendSemitones) > 0.15
                ? `${s.noteLabel} ${s.bendSemitones > 0 ? '+' : ''}${s.bendSemitones.toFixed(1)}`
                : isGuideTarget
                  ? `▶ ${s.noteLabel}`
                  : s.noteLabel;
            const energy = isGuideTarget ? Math.max(s.energy, 0.32 + pulse * 0.38) : s.energy;
            drawArString(ctx, p1.x, p1.y, p2.x, p2.y, s.color, label, energy, s.phase, thicknessRef.current);
          }

          const preview = engineRef.current.getPreview();
          if (preview) {
            const p1 = toPx(preview.x1, preview.y1);
            const p2 = toPx(preview.x2, preview.y2);
            drawArString(
              ctx,
              p1.x,
              p1.y,
              p2.x,
              p2.y,
              preview.valid ? preview.color : '#94a3b8',
              preview.valid ? `${preview.noteLabel} · ${Math.round(preview.frequency)}Hz` : 'Estique mais...',
              0.85,
              now * 0.03,
              thicknessRef.current,
            );
          }

          wavePhaseRef.current += 0.032;
          if (showSkeletonRef.current) {
            drawHandSkeletonAndCursor(ctx, handsRef.current, tf, true);
          } else {
            drawMinimalHandDots(ctx, handsRef.current, tf);
          }
          drawHorizontalVuMeter(ctx, w, sharedAudioEngine.getFrequencyData());
          drawDepthWaveform({
            ctx,
            w,
            h,
            timeData: sharedAudioEngine.getTimeDomainData(),
            handsPresent: handsRef.current.length > 0,
            muted: false,
            degreeIndex: waveDegreeRef.current,
            lineCount: 3,
            rightTilt: 0,
            lerpColor: lerpColorRef.current,
            phase: wavePhaseRef.current,
            centerY: w >= 1024 ? h - 56 : h - 108,
            gapHalfWidth: flashRef.current ? 64 : 18,
            enabled: true,
          });

          if (flashRef.current) {
            flashRef.current.life -= dt * 0.9;
            if (flashRef.current.life <= 0) flashRef.current = null;
            else drawNoteFlash(ctx, w, h, flashRef.current);
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [handsRef]);

  const cycleInstrument = () => {
    const melodic = INSTRUMENT_OPTIONS.filter((i) => i.id !== 'drums');
    const idx = melodic.findIndex((i) => i.id === instrumentMode);
    setInstrumentMode(melodic[(idx + 1) % melodic.length].id);
  };

  const cycleAmbience = () => {
    const idx = AMBIENCE_CYCLE.findIndex((a) => a.id === ambienceType);
    setAmbienceType(AMBIENCE_CYCLE[(idx + 1) % AMBIENCE_CYCLE.length].id);
  };

  const cycleScale = () => {
    const idx = SCALE_CYCLE.indexOf(master.snapScale as (typeof SCALE_CYCLE)[number]);
    updateMaster({ snapScale: SCALE_CYCLE[(idx + 1) % SCALE_CYCLE.length] });
  };

  const cycleThickness = () => {
    const idx = THICKNESS_CYCLE.findIndex((t) => t.value === thickness);
    setThickness(THICKNESS_CYCLE[(idx + 1) % THICKNESS_CYCLE.length].value);
  };

  const clearAll = () => {
    setSongAutoPlaying(false);
    autoPlayBeatRef.current = 0;
    autoPlayLastIdxRef.current = -1;
    engineRef.current.clear();
    sharedAudioEngine.stopAllDrones();
    guideSongRef.current = null;
    guideStepIdxRef.current = 0;
    setActiveSongId(null);
    setStringCount(0);
  };

  useEffect(() => {
    if (!songAutoPlaying) return;
    const song = guideSongRef.current;
    if (!song || song.steps.length === 0) {
      setSongAutoPlaying(false);
      return;
    }

    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    sharedAudioEngine.preloadPianoSamples();
    let lastTs = performance.now();
    const sortedSteps = [...song.steps].sort((a, b) => a.beat - b.beat);
    const loopBeats = Math.max(4, song.loopBeats);

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const prevBeat = autoPlayBeatRef.current;
      let nextBeat = prevBeat + dt * (song.bpm / 60);
      if (nextBeat >= loopBeats) {
        nextBeat %= loopBeats;
        autoPlayLastIdxRef.current = -1;
      }
      autoPlayBeatRef.current = nextBeat;

      const strings = engineRef.current.getStrings();
      for (let i = 0; i < sortedSteps.length; i++) {
        const st = sortedSteps[i];
        const crossed =
          prevBeat <= nextBeat
            ? st.beat >= prevBeat && st.beat < nextBeat
            : st.beat >= prevBeat || st.beat < nextBeat;
        if (!crossed || i === autoPlayLastIdxRef.current) continue;
        autoPlayLastIdxRef.current = i;

        // Find the closest AirString to excite visually & musically
        let match: AirString | null = null;
        let bestDiff = Infinity;
        for (const s of strings) {
          const diff = Math.abs(Math.log2(Math.max(20, s.baseFrequency) / Math.max(20, st.frequency)));
          if (diff < bestDiff) {
            bestDiff = diff;
            match = s;
          }
        }
        if (match) {
          guideStepIdxRef.current = (i + 1) % sortedSteps.length;
          match.energy = Math.min(1.4, Math.max(0.75, st.velocity * 1.25));
          const state = useStudioStore.getState();
          sharedAudioEngine.playInstrumentNote('piano', state.synthStyle, {
            stringId: match.id,
            frequency: st.frequency,
            velocity: st.velocity,
            duration: sustainRef.current ? 4.5 : Math.max(0.9, st.duration),
            volume: state.master.volume,
            pan: st.pan ?? 0,
          });
          flashRef.current = {
            label: match.noteLabel,
            sub: `${song.name} · ${Math.round(st.frequency)} Hz`,
            color: match.color,
            life: 0.9,
          };
        }
      }
    }, 16);

    return () => window.clearInterval(timer);
  }, [songAutoPlaying]);

  const handleLoadSong = (song: RealSongPreset, layout: StringPresetLayout) => {
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    sharedAudioEngine.preloadPianoSamples();
    setInstrumentMode('piano');
    const created = engineRef.current.loadPresetStrings(song.stringFrequencies, performance.now(), {
      layout,
      replace: true,
    });
    guideSongRef.current = song;
    guideStepIdxRef.current = 0;
    autoPlayBeatRef.current = 0;
    autoPlayLastIdxRef.current = -1;
    setSongAutoPlaying(false);
    setActiveSongId(song.id);
    setStringCount(created.length);
    setShowSongs(false);
    toast.success(`${created.length} cordas criadas para ${song.name}`);
  };

  const handleChangeLayout = (next: StringPresetLayout) => {
    setSongLayout(next);
    if (guideSongRef.current) {
      const created = engineRef.current.loadPresetStrings(
        guideSongRef.current.stringFrequencies,
        performance.now(),
        { layout: next, replace: true },
      );
      setStringCount(created.length);
    }
  };

  const toNormalizedPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const tf = computeObjectCoverTransform(
      video?.videoWidth || 640,
      video?.videoHeight || 480,
      Math.max(100, rect.width),
      Math.max(100, rect.height),
    );
    return {
      x: (clientX - rect.left - tf.offsetX) / Math.max(1, tf.drawW),
      y: (clientY - rect.top - tf.offsetY) / Math.max(1, tf.drawH),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toNormalizedPointer(e.clientX, e.clientY);
    if (!pt) return;
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    pointerDownRef.current = true;
    const now = performance.now();
    prevPointerRef.current = { x: pt.x, y: pt.y, ts: now };
    e.currentTarget.setPointerCapture(e.pointerId);
    const ev = engineRef.current.pluckAtPoint(pt.x, pt.y, 0.88, now);
    if (ev) dispatchEngineEvent(ev);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointerDownRef.current || !prevPointerRef.current) return;
    const pt = toNormalizedPointer(e.clientX, e.clientY);
    if (!pt) return;
    const curr = { x: pt.x, y: pt.y, ts: performance.now() };
    const events = engineRef.current.handlePointerSwipe(prevPointerRef.current, curr);
    prevPointerRef.current = curr;
    for (const ev of events) dispatchEngineEvent(ev);
  };

  const handleCanvasPointerUp = () => {
    pointerDownRef.current = false;
    prevPointerRef.current = null;
  };

  return (
    <ArPageShell
      title="Cordas AR"
      activeMode="cordas"
      delegate={status.delegate}
      phase={status.phase}
      error={status.error}
      extraActions={
        <>
          <Button
            variant={showSongs ? 'glow' : 'outline'}
            size="icon-sm"
            onClick={() => {
              setShowSongs((v) => !v);
              setShowSettings(false);
            }}
            aria-label="Criar cordas de músicas famosas"
            title="Criar cordas automáticas (ex: Kanye West – Runaway)"
          >
            <Music2 />
          </Button>
          {activeSongId ? (
            <Button
              variant={songAutoPlaying ? 'secondary' : 'outline'}
              size="icon-sm"
              onClick={() => setSongAutoPlaying((v) => !v)}
              aria-label={songAutoPlaying ? 'Pausar música automática' : 'Tocar música automaticamente'}
              title={songAutoPlaying ? 'Pausar Auto-Play' : 'Tocar música nas cordas automaticamente'}
            >
              {songAutoPlaying ? <Pause className="fill-current" /> : <Play className="fill-current text-emerald-300" />}
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
            aria-label="Trocar câmera"
            title="Alternar câmera frontal/traseira"
            className="sm:hidden"
          >
            <SwitchCamera />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => setShowGuides((v) => !v)}
            aria-label={showGuides ? 'Ocultar guia de gestos' : 'Mostrar guia de gestos'}
            title="Mostrar/ocultar guia de gestos"
            className="hidden sm:inline-flex"
          >
            {showGuides ? <Eye /> : <EyeOff />}
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={clearAll}
            aria-label="Apagar todas as cordas"
            title={`Apagar todas as cordas (${stringCount})`}
          >
            <Trash2 />
          </Button>
          <Button
            variant={showSettings ? 'secondary' : 'outline'}
            size="icon-sm"
            onClick={() => {
              setShowSettings((v) => !v);
              setShowSongs(false);
            }}
            aria-label="Configurações de Cordas AR"
            title="Configurações (Instrumento, escala, sustain, espessura)"
          >
            <SlidersHorizontal />
          </Button>
        </>
      }
    >
      <video
        ref={videoRef}
        playsInline
        muted
        className={cn(
          'h-full w-full object-cover',
          facingMode === 'user' && '-scale-x-100',
        )}
      />
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className="absolute inset-0 h-full w-full touch-none"
      />

      <SongStringsDrawer
        visible={showSongs}
        activeSongId={activeSongId}
        layout={songLayout}
        guideEnabled={guideEnabled}
        autoPlaying={songAutoPlaying}
        onChangeLayout={handleChangeLayout}
        onToggleGuide={() => setGuideEnabled((v) => !v)}
        onToggleAutoPlay={() => setSongAutoPlaying((v) => !v)}
        onLoadSong={handleLoadSong}
        onClose={() => setShowSongs(false)}
      />

      {/* Reusable, draggable Gesture Guide (desktop & mobile) */}
      <GestureGuidePanel
        title="Como gerar cordas"
        visible={showGuides}
        onClose={() => setShowGuides(false)}
        defaultClassName="left-3 top-3"
        steps={[
          {
            id: 'pinch',
            label: '1. Pinça de 3 dedos',
            description: 'Junte polegar, indicador e médio nas duas mãos. Afaste e solte para criar a corda.',
            accent: '#00e5ff',
            active: isStretching,
          },
          {
            id: 'bend',
            label: '2. Esticar (Bend)',
            description: 'Estique uma corda enquanto ela soa para dobrar a afinação em tempo real.',
            accent: '#c84bff',
          },
          {
            id: 'pluck',
            label: '3. Tocar ou Deslizar',
            description: 'Cruze a corda com o dedo (câmera ou toque na tela). Mais velocidade = mais volume.',
            accent: '#00f59b',
          },
          {
            id: 'songs',
            label: '4. Músicas Prontas',
            description: 'Abra o ícone ♪ para criar cordas de Runaway, Interstellar e clássicos.',
            accent: '#ffbe0b',
          },
        ]}
      />

      {/* Draggable Standardized Settings Popover */}
      {showSettings ? (
        <DraggablePanel
          title="Ajustes de Cordas AR"
          onClose={() => setShowSettings(false)}
          defaultClassName="right-3 top-14"
        >

          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Instrumento
            </span>
            <div className="grid grid-cols-2 gap-1">
              {INSTRUMENT_OPTIONS.filter((i) => i.id !== 'drums').map((inst) => (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => setInstrumentMode(inst.id)}
                  className={cn(
                    'cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors',
                    instrumentMode === inst.id
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                  )}
                >
                  {inst.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Escala Musical
            </span>
            <div className="flex flex-wrap gap-1">
              {SCALE_CYCLE.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => updateMaster({ snapScale: sc })}
                  className={cn(
                    'cursor-pointer rounded-md border px-2 py-1 text-[10px] font-medium capitalize transition-colors',
                    master.snapScale === sc
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                  )}
                >
                  {sc}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Espessura
            </span>
            <div className="grid grid-cols-3 gap-1">
              {THICKNESS_CYCLE.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setThickness(t.value)}
                  className={cn(
                    'cursor-pointer rounded-md border py-1 text-[10.5px] font-medium transition-colors',
                    thickness === t.value
                      ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setSustain((v) => !v)}
              className={cn(
                'cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors',
                sustain
                  ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white',
              )}
            >
              Sustain: {sustain ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setShowSkeleton((v) => !v)}
              className={cn(
                'cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors',
                showSkeleton
                  ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white',
              )}
            >
              Esqueleto: {showSkeleton ? 'ON' : 'OFF'}
            </button>
          </div>

          <AudioBoostControl
            volume={master.volume}
            onChangeVolume={(v) => updateMaster({ volume: v })}
            accent="#ffbe0b"
          />
        </DraggablePanel>
      ) : null}

      <div className="lg:hidden">
      <DualHandVirtualMenu
        leftTitle="Mão Esquerda"
        rightTitle="Mão Direita"
        leftItems={[
          {
            id: 'songs',
            label: 'Músicas',
            value: activeSongId ? 'Ativa' : 'Abrir',
            accent: '#ff2b6b',
            active: showSongs,
            onSelect: () => {
              setShowSongs((v) => !v);
              setShowSettings(false);
            },
          },
          {
            id: 'sustain',
            label: 'Sustain',
            value: sustain ? 'ON' : 'OFF',
            accent: '#00f59b',
            active: sustain,
            onSelect: () => setSustain((v) => !v),
          },
          {
            id: 'scale',
            label: 'Escala',
            value: master.snapScale,
            accent: '#00e5ff',
            onSelect: cycleScale,
          },
          {
            id: 'thickness',
            label: 'Espessura',
            value: THICKNESS_CYCLE.find((t) => t.value === thickness)?.label ?? 'Média',
            accent: '#b84dff',
            onSelect: cycleThickness,
          },
          {
            id: 'clear',
            label: 'Apagar Tudo',
            value: `${stringCount}`,
            accent: '#ff4d6d',
            onSelect: clearAll,
          },
        ]}
        rightItems={[
          {
            id: 'instrument',
            label: 'Instrumento',
            value: instrumentMode,
            accent: '#00e5ff',
            onSelect: cycleInstrument,
          },
          {
            id: 'ambience',
            label: 'Fundo',
            value: AMBIENCE_CYCLE.find((a) => a.id === ambienceType)?.label ?? 'Off',
            accent: '#ffbe0b',
            onSelect: cycleAmbience,
          },
          {
            id: 'skeleton',
            label: 'Esqueleto',
            value: showSkeleton ? 'ON' : 'OFF',
            accent: '#4dff4d',
            active: showSkeleton,
            onSelect: () => setShowSkeleton((v) => !v),
          },
        ]}
        footer={
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[10px] text-slate-300">
              <span>Volume</span>
              <span className="font-mono-tech text-amber-300">{Math.round(master.volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={master.volume}
              style={{ '--slider-accent': '#ffbe0b' } as React.CSSProperties}
              onChange={(e) => updateMaster({ volume: Number(e.target.value) })}
              className="studio-slider"
            />
          </div>
        }
      />
      </div>
    </ArPageShell>
  );
}
