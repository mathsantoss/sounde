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
import { useStudioStore } from '../store/useStudioStore';

export function StringStage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const physicsRef = useRef(new StringPhysics());
  const layoutsRef = useRef<StringLayout[]>([]);
  const hoveredIdRef = useRef<string | null>(null);
  const pointerDownRef = useRef(false);
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerYRef = useRef<number | null>(null);
  const lastStrumTimeRef = useRef<Map<string, number>>(new Map());

  const strings = useStudioStore((s) => s.strings);
  const selectString = useStudioStore((s) => s.selectString);
  const startAudio = useStudioStore((s) => s.startAudio);
  const registerLastPlucked = useStudioStore((s) => s.registerLastPlucked);

  // Sync imperative pluck events from UI buttons to physics engine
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
      if (origin && sharedAudioEngine.isReady()) {
        // Sound already triggered if called via store.pluckString; avoid double-plucking
      }
    });
  }, []);

  // Main 60fps animation loop decoupled from React re-renders
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(100, rect.width);
      height = Math.max(160, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const state = useStudioStore.getState();
      physicsRef.current.step(dt, state.strings);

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
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const triggerHit = (layout: StringLayout, clientX: number, rect: DOMRect, velocity: number) => {
    const x = clientX - rect.left;
    const pos = Math.min(0.95, Math.max(0.05, (x - layout.x1) / layout.length));
    const state = useStudioStore.getState();
    const anySolo = state.strings.some((s) => s.solo);
    if (layout.string.muted || (anySolo && !layout.string.solo)) return;

    void startAudio().then(() => {
      sharedAudioEngine.pluck(layout.string, velocity, state.master);
    });
    physicsRef.current.pluck(layout.string, velocity, pos, {
      x: layout.x1 + layout.length * pos,
      y: layout.y,
      color: resolveStringColor(layout.string),
    });
    selectString(layout.string.id);
    registerLastPlucked(layout.string);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointerDownRef.current = true;
    pointerPosRef.current = { x, y };
    lastPointerYRef.current = y;
    e.currentTarget.setPointerCapture(e.pointerId);

    const hit = findNearestString(layoutsRef.current, x, y, 24);
    if (hit) {
      triggerHit(hit, e.clientX, rect, 0.92);
      lastStrumTimeRef.current.set(hit.string.id, performance.now());
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointerPosRef.current = { x, y };

    const near = findNearestString(layoutsRef.current, x, y, 20);
    hoveredIdRef.current = near?.string.id ?? null;

    const state = useStudioStore.getState();
    if (!pointerDownRef.current || !state.master.strumEnabled || lastPointerYRef.current === null) {
      lastPointerYRef.current = y;
      return;
    }

    const prevY = lastPointerYRef.current;
    const speed = Math.abs(y - prevY);
    const velocity = Math.min(1.0, Math.max(0.45, 0.48 + speed / 34));
    const now = performance.now();

    for (const layout of layoutsRef.current) {
      const crossed =
        (prevY < layout.y && y >= layout.y) ||
        (prevY > layout.y && y <= layout.y) ||
        Math.abs(y - layout.y) < 10;
      const withinX = x >= layout.x1 - 24 && x <= layout.x2 + 24;
      if (!crossed || !withinX) continue;

      const lastHit = lastStrumTimeRef.current.get(layout.string.id) ?? 0;
      if (now - lastHit > 95) {
        lastStrumTimeRef.current.set(layout.string.id, now);
        triggerHit(layout, e.clientX, rect, velocity);
      }
    }

    lastPointerYRef.current = y;
  };

  const handlePointerUp = () => {
    pointerDownRef.current = false;
    lastPointerYRef.current = null;
  };

  const handlePointerLeave = () => {
    pointerDownRef.current = false;
    pointerPosRef.current = null;
    hoveredIdRef.current = null;
    lastPointerYRef.current = null;
  };

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden select-none">
      {/* Subtle top spectrum reference bar */}
      <div className="pointer-events-none absolute top-3 left-6 right-6 z-10 flex items-center justify-between gap-2 text-[10px] font-mono-tech uppercase tracking-wider text-slate-400/75">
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

      {/* Empty hint overlay if 1 string */}
      {strings.length === 1 && (
        <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[11px] text-slate-400">
          Adicione mais cordas na lateral esquerda para compor seu espectro
        </div>
      )}

      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className="block h-full w-full cursor-crosshair touch-none"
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
  for (const layout of layouts) {
    if (x < layout.x1 - 28 || x > layout.x2 + 28) continue;
    const dist = Math.abs(y - layout.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = layout;
    }
  }
  return best;
}
