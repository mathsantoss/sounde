import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { ArDrumsEngine, computeObjectCoverTransform } from '@sounde/ar-engine';
import { sharedAudioEngine } from '@sounde/audio-engine';
import { Button } from '@/components/ui/button';
import { ArPageShell } from '@/features/ar/components/ArPageShell';
import { AudioBoostControl } from '@/features/ar/components/AudioBoostControl';
import { DraggablePanel } from '@/features/ar/components/DraggablePanel';
import { DualHandVirtualMenu } from '@/features/ar/components/DualHandVirtualMenu';
import { GestureGuidePanel } from '@/features/ar/components/GestureGuidePanel';
import { useHandTracking } from '@/features/ar/hooks/useHandTracking';
import {
  drawArOscilloscope,
  drawDrumPadsAndSticks,
  drawHandSkeletonAndCursor,
  drawHorizontalVuMeter,
  drawMinimalHandDots,
  drawNoteFlash,
} from '@/features/ar/renderers/arCanvasHelpers';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

export function ArDrumsPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef(new ArDrumsEngine());
  const flashRef = useRef<{ label: string; sub: string; color: string; life: number } | null>(null);

  const [stickLength, setStickLength] = useState(0.55);
  const [kickMuted, setKickMuted] = useState(false);
  const [snareMuted, setSnareMuted] = useState(false);
  const [hihatMuted, setHihatMuted] = useState(false);
  const [tomMuted, setTomMuted] = useState(false);
  const [crashMuted, setCrashMuted] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGuides, setShowGuides] = useState(true);

  const stickLengthRef = useRef(stickLength);
  const showSkeletonRef = useRef(showSkeleton);
  stickLengthRef.current = stickLength;
  showSkeletonRef.current = showSkeleton;

  const master = useStudioStore((s) => s.master);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  const { handsRef, status } = useHandTracking({
    videoRef,
    onHands: (hands, timestampMs) => {
      const hits = engineRef.current.processHands(hands, timestampMs);
      for (const hit of hits) {
        sharedAudioEngine.playDrum(hit.padId, hit.velocity);
        flashRef.current = {
          label: hit.shortLabel,
          sub: `Bateria · vel ${Math.round(hit.velocity * 100)}%`,
          color: hit.color,
          life: 1,
        };
      }
    },
  });

  useEffect(() => {
    engineRef.current.setStickExtension(stickLength);
  }, [stickLength]);

  useEffect(() => {
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    let rafId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      engineRef.current.stepDecay(dt);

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
          drawDrumPadsAndSticks(ctx, engineRef.current, handsRef.current, tf, stickLengthRef.current);
          if (showSkeletonRef.current) {
            drawHandSkeletonAndCursor(ctx, handsRef.current, tf, true);
          } else {
            drawMinimalHandDots(ctx, handsRef.current, tf);
          }
          drawHorizontalVuMeter(ctx, w, sharedAudioEngine.getFrequencyData());
          drawArOscilloscope(ctx, w, h, sharedAudioEngine.getTimeDomainData());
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

  return (
    <ArPageShell
      title="Bateria AR"
      activeMode="bateria"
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
            onClick={() => engineRef.current.resetEnergy()}
            aria-label="Resetar pads"
            title="Resetar animação dos pads"
          >
            <RotateCcw />
          </Button>
          <Button
            variant={showSettings ? 'secondary' : 'outline'}
            size="icon-sm"
            onClick={() => setShowSettings((v) => !v)}
            aria-label="Configurações de Bateria AR"
            title="Configurações (Pads, baqueta, esqueleto, volume)"
          >
            <SlidersHorizontal />
          </Button>
        </>
      }
    >
      <video ref={videoRef} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      <GestureGuidePanel
        title="Como tocar bateria"
        visible={showGuides}
        onClose={() => setShowGuides(false)}
        defaultClassName="left-3 top-3"
        steps={[
          {
            id: 'hit',
            label: '1. Baqueta Virtual',
            description: 'Aponte o indicador para os pads coloridos e bata no ar com velocidade.',
            accent: '#00f59b',
          },
          {
            id: 'dyn',
            label: '2. Dinâmica',
            description: 'Quanto mais rápido o movimento, mais forte a batida.',
            accent: '#00e5ff',
          },
        ]}
      />

      {/* Draggable Standardized Settings Popover */}
      {showSettings ? (
        <DraggablePanel
          title="Ajustes de Bateria AR"
          onClose={() => setShowSettings(false)}
          defaultClassName="right-3 top-14"
        >

          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Comprimento da Baqueta
            </span>
            <div className="grid grid-cols-3 gap-1">
              {[
                { val: 0.35, label: 'Curta' },
                { val: 0.55, label: 'Normal' },
                { val: 0.85, label: 'Longa' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setStickLength(opt.val)}
                  className={cn(
                    'cursor-pointer rounded-md border py-1 text-[10.5px] font-medium transition-colors',
                    stickLength === opt.val
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Pads Ativos
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { label: 'Kick', active: !kickMuted, onClick: () => setKickMuted(engineRef.current.togglePadMute('kick')) },
                { label: 'Snare', active: !snareMuted, onClick: () => setSnareMuted(engineRef.current.togglePadMute('snare')) },
                {
                  label: 'Hi-Hat',
                  active: !hihatMuted,
                  onClick: () => {
                    const m = engineRef.current.togglePadMute('hihat-closed');
                    engineRef.current.togglePadMute('hihat-open');
                    setHihatMuted(m);
                  },
                },
                { label: 'Tom', active: !tomMuted, onClick: () => setTomMuted(engineRef.current.togglePadMute('tom')) },
                { label: 'Crash', active: !crashMuted, onClick: () => setCrashMuted(engineRef.current.togglePadMute('crash')) },
                { label: 'Esqueleto', active: showSkeleton, onClick: () => setShowSkeleton((v) => !v) },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className={cn(
                    'cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors',
                    item.active
                      ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white',
                  )}
                >
                  {item.label}: {item.active ? 'ON' : 'OFF'}
                </button>
              ))}
            </div>
          </div>

          <AudioBoostControl
            volume={master.volume}
            onChangeVolume={(v) => updateMaster({ volume: v })}
            accent="#00f59b"
          />
        </DraggablePanel>
      ) : null}

      <div className="lg:hidden">
      <DualHandVirtualMenu
        leftTitle="Mão Esq. (Pads)"
        rightTitle="Mão Dir. (Baqueta)"
        leftItems={[
          {
            id: 'kick',
            label: 'Kick (Bumbo)',
            value: kickMuted ? 'MUTE' : 'ON',
            accent: '#ff1f6d',
            active: !kickMuted,
            onSelect: () => setKickMuted(engineRef.current.togglePadMute('kick')),
          },
          {
            id: 'snare',
            label: 'Snare (Caixa)',
            value: snareMuted ? 'MUTE' : 'ON',
            accent: '#00e5ff',
            active: !snareMuted,
            onSelect: () => setSnareMuted(engineRef.current.togglePadMute('snare')),
          },
          {
            id: 'hihat',
            label: 'Hi-Hat',
            value: hihatMuted ? 'MUTE' : 'ON',
            accent: '#ffbe0b',
            active: !hihatMuted,
            onSelect: () => {
              const muted = engineRef.current.togglePadMute('hihat-closed');
              engineRef.current.togglePadMute('hihat-open');
              setHihatMuted(muted);
            },
          },
          {
            id: 'reset',
            label: 'Reset Pads',
            value: '↺',
            accent: '#00f59b',
            onSelect: () => engineRef.current.resetEnergy(),
          },
        ]}
        rightItems={[
          {
            id: 'short',
            label: 'Baqueta Curta',
            value: '0.35',
            accent: '#00e5ff',
            active: stickLength === 0.35,
            onSelect: () => setStickLength(0.35),
          },
          {
            id: 'normal',
            label: 'Normal',
            value: '0.55',
            accent: '#00f59b',
            active: stickLength === 0.55,
            onSelect: () => setStickLength(0.55),
          },
          {
            id: 'long',
            label: 'Longa',
            value: '0.85',
            accent: '#c84bff',
            active: stickLength === 0.85,
            onSelect: () => setStickLength(0.85),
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
              style={{ '--slider-accent': '#00f59b' } as React.CSSProperties}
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
