import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Hand, SlidersHorizontal, Trash2 } from 'lucide-react';
import { INSTRUMENT_OPTIONS, type InstrumentMode } from '@sounde/shared';
import { ArStringsEngine, computeObjectCoverTransform } from '@sounde/ar-engine';
import { sharedAudioEngine, type AmbienceType } from '@sounde/audio-engine';
import { Button } from '@/components/ui/button';
import { ArPageShell } from '@/features/ar/components/ArPageShell';
import { DraggablePanel } from '@/features/ar/components/DraggablePanel';
import { DualHandVirtualMenu } from '@/features/ar/components/DualHandVirtualMenu';
import { useHandTracking } from '@/features/ar/hooks/useHandTracking';
import {
  drawArString,
  drawHandSkeletonAndCursor,
  drawHorizontalVuMeter,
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

  const [sustain, setSustain] = useState(false);
  const [thickness, setThickness] = useState(4);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [stringCount, setStringCount] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showGuides, setShowGuides] = useState(true);
  const [isStretching, setIsStretching] = useState(false);

  const sustainRef = useRef(sustain);
  const thicknessRef = useRef(thickness);
  const showSkeletonRef = useRef(showSkeleton);
  sustainRef.current = sustain;
  thicknessRef.current = thickness;
  showSkeletonRef.current = showSkeleton;

  const master = useStudioStore((s) => s.master);
  const instrumentMode = useStudioStore((s) => s.instrumentMode);
  const ambienceType = useStudioStore((s) => s.ambienceType);
  const updateMaster = useStudioStore((s) => s.updateMaster);
  const setInstrumentMode = useStudioStore((s) => s.setInstrumentMode);
  const setAmbienceType = useStudioStore((s) => s.setAmbienceType);

  const { handsRef, status } = useHandTracking({
    videoRef,
    onHands: (hands, timestampMs) => {
      const st = useStudioStore.getState();
      const events = engineRef.current.processHands(hands, timestampMs, st.master.snapScale);
      for (const ev of events) {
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
          // Map plucked frequency pitch to a neon degree color for the ribbon waveform
          const semi = Math.round(12 * Math.log2(Math.max(20, ev.string.frequency) / 130.81));
          waveDegreeRef.current = ((semi % 7) + 7) % 7;
          if (ev.type === 'created') setStringCount(engineRef.current.getStrings().length);
        } else if (ev.type === 'muted') {
          sharedAudioEngine.muteString(ev.stringId, 0.92);
        }
      }
    },
  });

  useEffect(() => {
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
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

          for (const s of engineRef.current.getStrings()) {
            const p1 = toPx(s.x1, s.y1);
            const p2 = toPx(s.x2, s.y2);
            drawArString(ctx, p1.x, p1.y, p2.x, p2.y, s.color, s.noteLabel, s.energy, s.phase, thicknessRef.current);
          }

          const preview = engineRef.current.getPreview();
          const stretchingNow = Boolean(preview);
          setIsStretching((prev) => (prev === stretchingNow ? prev : stretchingNow));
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
          drawHandSkeletonAndCursor(ctx, handsRef.current, tf, showSkeletonRef.current);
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
    engineRef.current.clear();
    sharedAudioEngine.stopAllDrones();
    setStringCount(0);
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
            variant="outline"
            size="icon-sm"
            onClick={() => setShowGuides((v) => !v)}
            aria-label={showGuides ? 'Ocultar guia de gestos' : 'Mostrar guia de gestos'}
            title="Mostrar/ocultar guia de gestos"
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
            onClick={() => setShowSettings((v) => !v)}
            aria-label="Configurações de Cordas AR"
            title="Configurações (Instrumento, escala, sustain, espessura)"
          >
            <SlidersHorizontal />
          </Button>
        </>
      }
    >
      <video ref={videoRef} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* Visual Gesture Guide for creating, plucking, and muting AR strings */}
      {showGuides ? (
        <aside className="pointer-events-none absolute left-3 top-3 z-20 flex max-w-[230px] flex-col gap-1.5 rounded-2xl border border-white/12 bg-black/72 p-2.5 backdrop-blur-md">
          <div className="flex items-center gap-1.5 border-b border-white/10 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
            <Hand className="size-3.5" />
            <span>Como gerar cordas</span>
          </div>
          <div
            className={cn(
              'rounded-lg border px-2 py-1.5 text-[10.5px] leading-snug transition-colors',
              isStretching
                ? 'border-cyan-400/70 bg-cyan-500/20 text-white'
                : 'border-white/8 bg-white/[0.03] text-slate-300',
            )}
          >
            <span className="font-semibold text-cyan-300">1. Pinça (2 mãos):</span> junte polegar e indicador nas duas mãos, afaste para esticar e solte para criar.
          </div>
          <div className="rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5 text-[10.5px] leading-snug text-slate-300">
            <span className="font-semibold text-emerald-300">2. Tocar:</span> passe o dedo indicador cruzando a corda neon.
          </div>
          <div className="rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5 text-[10.5px] leading-snug text-slate-300">
            <span className="font-semibold text-amber-300">3. Abafar:</span> abra a palma da mão sobre a corda.
          </div>
        </aside>
      ) : null}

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
        </DraggablePanel>
      ) : null}

      <div className="lg:hidden">
      <DualHandVirtualMenu
        leftTitle="Mão Esquerda"
        rightTitle="Mão Direita"
        leftItems={[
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
