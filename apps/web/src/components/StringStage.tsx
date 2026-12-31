import { useEffect, useRef } from 'react';
import { SPECTRUM_BANDS } from '@sounde/shared';
import { sharedAudioEngine } from '../modules/audio/AudioEngine';
import { studioEvents } from '../modules/events/studioEvents';
import { StringPhysics } from '../modules/physics/StringPhysics';
import {
  renderNeonStage,
  resolveStringColor,
  type StringLayout,
} from '../modules/renderer/NeonStringRenderer';
import { renderStaticStage } from '../modules/renderer/StaticStageRenderer';
import {
  clampPluckPosition,
  segmentsIntersect,
  velocityCurve,
} from '../modules/renderer/geometry';
import { useStudioStore } from '../store/useStudioStore';
import type { TrackingHandSnapshot } from '../modules/tracking/HandTrackingController';

export interface StringStageProps {
  handsRef?: React.MutableRefObject<TrackingHandSnapshot[]>;
}

export function StringStage({ handsRef }: StringStageProps) {
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const physicsRef = useRef(new StringPhysics());
  const layoutsRef = useRef<StringLayout[]>([]);
  const hoveredIdRef = useRef<string | null>(null);
  const pointerDownRef = useRef(false);
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const prevPointerRef = useRef<{ x: number; y: number } | null>(null);
  const lastStrumTimeRef = useRef<Map<string, number>>(new Map());
  const lastHudEmitRef = useRef(0);
  const sizeRef = useRef({ width: 0, height: 0 });

  const strings = useStudioStore((s) => s.strings);
  const showLabels = useStudioStore((s) => s.master.showLabels);
  const selectString = useStudioStore((s) => s.selectString);
  const startAudio = useStudioStore((s) => s.startAudio);
  const registerLastPlucked = useStudioStore((s) => s.registerLastPlucked);

  // Sync imperative pluck events from UI buttons/auto-player to physics engine
  useEffect(() => {
    return studioEvents.onPluck(({ stringId, velocity = 0.85, position = 0.5 }) => {
      const layout = layoutsRef.current.find((l) => l.string.id === stringId);
      const state = useStudioStore.getState();
      const target = layout?.string ?? state.strings.find((s) => s.id === stringId);
      if (!target) return;

      const origin = layout
        ? {
            x: layout.x1 + layout.length * position,
            y: layout.y,
            color: layout.color,
          }
        : undefined;

      physicsRef.current.pluck(target, velocity, position, origin);
      physicsRef.current.exciteSympathetic(target, state.strings, velocity);
    });
  }, []);

  // Redraw static background layer only when strings, labels, or dimensions change
  useEffect(() => {
    const staticCanvas = staticCanvasRef.current;
    if (!staticCanvas) return;
    const sCtx = staticCanvas.getContext('2d');
    if (!sCtx) return;
    const { width, height } = sizeRef.current;
    if (width <= 0 || height <= 0) return;

    const state = useStudioStore.getState();
    renderStaticStage(sCtx, width, height, state.strings, state.master);
  }, [strings, showLabels]);

  // Dual-layer 60fps animation loop decoupled from React re-renders
  useEffect(() => {
    const staticCanvas = staticCanvasRef.current;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!staticCanvas || !canvas || !container) return;

    const sCtx = staticCanvas.getContext('2d');
    const ctx = canvas.getContext('2d');
    if (!sCtx || !ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(100, rect.width);
      const height = Math.max(160, rect.height);
      sizeRef.current = { width, height };

      staticCanvas.width = Math.round(width * dpr);
      staticCanvas.height = Math.round(height * dpr);
      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const state = useStudioStore.getState();
      renderStaticStage(sCtx, width, height, state.strings, state.master);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const state = useStudioStore.getState();
      const { width, height } = sizeRef.current;
      physicsRef.current.step(dt, state.strings);

      const activeHands = handsRef?.current;
      const landmarkOverlay =
        activeHands && activeHands.length > 0 ? activeHands.map((h) => h.landmarks) : undefined;

      layoutsRef.current = renderNeonStage({
        ctx,
        width,
        height,
        strings: state.strings,
        selectedId: state.selectedId,
        hoveredId: hoveredIdRef.current,
        master: state.master,
        physics: physicsRef.current,
        freqData: sharedAudioEngine.getFrequencyData(),
        timeData: sharedAudioEngine.getTimeDomainData(),
        sampleRate: sharedAudioEngine.getSampleRate(),
        pointerPos: pointerPosRef.current,
        skipStaticLayer: true,
        handLandmarks: landmarkOverlay,
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [handsRef]);

  const triggerHit = (layout: StringLayout, x: number, velocity: number) => {
    const pos = clampPluckPosition(x, layout.x1, layout.length);
    const state = useStudioStore.getState();
    const anySolo = state.strings.some((s) => s.solo);
    if (layout.string.muted || (anySolo && !layout.string.solo)) return;

    // Synchronous unlock + pluck inside the user gesture (fixes silent first tap on mobile)
    sharedAudioEngine.unlockSync(state.master);
    if (state.instrumentMode === 'strings') {
      sharedAudioEngine.pluck(layout.string, velocity, state.master);
    } else {
      sharedAudioEngine.playInstrumentNote(state.instrumentMode, state.synthStyle, {
        stringId: layout.string.id,
        frequency: layout.string.frequency,
        velocity,
        duration: layout.string.decay,
        volume: layout.string.volume,
        pan: layout.string.pan,
        damping: layout.string.damping,
      });
    }
    if (!state.audioReady) {
      void startAudio();
    }

    physicsRef.current.pluck(layout.string, velocity, pos, {
      x: layout.x1 + layout.length * pos,
      y: layout.y,
      color: resolveStringColor(layout.string),
    });
    physicsRef.current.exciteSympathetic(layout.string, state.strings, velocity);
    selectString(layout.string.id);

    // Throttle HUD React updates to ~20 Hz during fast multi-string strums
    const now = performance.now();
    if (now - lastHudEmitRef.current > 50) {
      lastHudEmitRef.current = now;
      registerLastPlucked(layout.string);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointerDownRef.current = true;
    pointerPosRef.current = { x, y };
    prevPointerRef.current = { x, y };
    e.currentTarget.setPointerCapture(e.pointerId);

    const hit = findNearestString(layoutsRef.current, x, y, 26);
    if (hit) {
      triggerHit(hit, x, 0.92);
      lastStrumTimeRef.current.set(hit.string.id, performance.now());
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointerPosRef.current = { x, y };

    const near = findNearestString(layoutsRef.current, x, y, 22);
    hoveredIdRef.current = near?.string.id ?? null;

    const state = useStudioStore.getState();
    const prev = prevPointerRef.current;
    prevPointerRef.current = { x, y };

    if (!pointerDownRef.current || !state.master.strumEnabled || !prev) {
      return;
    }

    // Exact segment intersection prevents tunneling on fast flicks
    const speed = Math.hypot(x - prev.x, y - prev.y);
    const velocity = velocityCurve(speed, 38);
    const now = performance.now();

    for (let i = 0; i < layoutsRef.current.length; i++) {
      const layout = layoutsRef.current[i];
      const intersected = segmentsIntersect(
        prev.x,
        prev.y,
        x,
        y,
        layout.x1 - 24,
        layout.y,
        layout.x2 + 24,
        layout.y,
      );
      if (!intersected) continue;

      const lastHit = lastStrumTimeRef.current.get(layout.string.id) ?? 0;
      if (now - lastHit > 90) {
        lastStrumTimeRef.current.set(layout.string.id, now);
        triggerHit(layout, x, velocity);
      }
    }
  };

  const handlePointerUp = () => {
    pointerDownRef.current = false;
    prevPointerRef.current = null;
  };

  const handlePointerLeave = () => {
    pointerDownRef.current = false;
    pointerPosRef.current = null;
    hoveredIdRef.current = null;
    prevPointerRef.current = null;
  };

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden select-none">
      {/* Subtle top spectrum reference bar */}
      <div className="pointer-events-none absolute top-3 left-6 right-6 z-20 flex items-center justify-between gap-2 text-[10px] font-mono-tech uppercase tracking-wider text-slate-400/75">
        {SPECTRUM_BANDS.map((band) => (
          <div key={band.id} className="flex items-center gap-1.5">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: band.color, boxShadow: `0 0 8px ${band.color}` }}
            />
            <span className="hidden lg:inline">{band.label}</span>
          </div>
        ))}
      </div>

      {/* Static background canvas (grid, guides, fixed labels) */}
      <canvas
        ref={staticCanvasRef}
        className="pointer-events-none absolute inset-0 z-0 block h-full w-full"
      />

      {/* Dynamic foreground canvas (vibrating neon strings, FFT, oscilloscope, particles) */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className="relative z-10 block h-full w-full cursor-crosshair touch-none"
      />
    </div>
  );
}

function findNearestString(
  layouts: StringLayout[],
  x: number,
  y: number,
  threshold: number,
): StringLayout | null {
  let best: StringLayout | null = null;
  let bestDist = threshold;
  for (let i = 0; i < layouts.length; i++) {
    const layout = layouts[i];
    if (x < layout.x1 - 28 || x > layout.x2 + 28) continue;
    const dist = Math.abs(y - layout.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = layout;
    }
  }
  return best;
}
