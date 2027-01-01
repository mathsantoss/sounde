import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { midiToNoteName, type PrismTheme } from '../chordParser';
import type { PrismLayout } from '../voiceLineLayout';

export interface VoiceLinesCanvasProps {
  layout: PrismLayout;
  theme: PrismTheme;
  playheadBeatRef: React.MutableRefObject<number>;
  activeChordIndex: number;
  playing: boolean;
  watermark?: string;
  glowScale?: number;
  curveSmoothness?: number;
  showNoteLabels?: boolean;
  onEditVoiceNote?: (chordIndex: number, voiceIndex: number, newMidi: number) => void;
  onTogglePlay?: () => void;
  className?: string;
}

interface HoveredHandle {
  chordIndex: number;
  voiceIndex: number;
  midi: number;
}

interface StarParticle {
  x: number;
  y: number;
  r: number;
  alpha: number;
  speed: number;
}

function createStars(count: number): StarParticle[] {
  const out: StarParticle[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.3,
      alpha: 0.18 + Math.random() * 0.65,
      speed: 0.004 + Math.random() * 0.012,
    });
  }
  return out;
}

export const VoiceLinesCanvas = forwardRef<HTMLCanvasElement | null, VoiceLinesCanvasProps>(
  function VoiceLinesCanvas(
    {
      layout,
      theme,
      playheadBeatRef,
      activeChordIndex,
      playing,
      watermark = 'SOUNDE · Prism',
      glowScale = 1,
      curveSmoothness = 0.72,
      showNoteLabels = true,
      onEditVoiceNote,
      onTogglePlay,
      className,
    },
    ref,
  ) {
    const innerCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const starsRef = useRef<StarParticle[]>(createStars(52));
    const layoutRef = useRef(layout);
    const themeRef = useRef(theme);
    const activeIdxRef = useRef(activeChordIndex);
    const playingRef = useRef(playing);
    const glowScaleRef = useRef(glowScale);
    const curveSmoothnessRef = useRef(curveSmoothness);
    const showNoteLabelsRef = useRef(showNoteLabels);
    const hoverRef = useRef<HoveredHandle | null>(null);
    const dragRef = useRef<{
      chordIndex: number;
      voiceIndex: number;
      lastMidi: number;
      moved: boolean;
      startY: number;
    } | null>(null);
    const [cursorMode, setCursorMode] = useState<'pointer' | 'ns-resize' | 'grabbing'>('pointer');
    const viewMetricsRef = useRef({
      w: 1,
      h: 1,
      padTop: 84,
      padBottom: 46,
      laneH: 100,
      minMidi: 48,
      maxMidi: 72,
      isCompact: false,
      pxPerBeat: 1,
      playheadScreenX: 0,
    });
    layoutRef.current = layout;
    themeRef.current = theme;
    activeIdxRef.current = activeChordIndex;
    playingRef.current = playing;
    glowScaleRef.current = glowScale;
    curveSmoothnessRef.current = curveSmoothness;
    showNoteLabelsRef.current = showNoteLabels;

    useImperativeHandle(ref, () => innerCanvasRef.current as HTMLCanvasElement);

    useEffect(() => {
      const canvas = innerCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let rafId = 0;
      let lastTs = performance.now();
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const draw = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(120, rect.width);
        const h = Math.max(140, rect.height);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const th = themeRef.current;
        const lay = layoutRef.current;
        const curBeat = playheadBeatRef.current;

        // 1. Background gradient
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, th.bgTop);
        grad.addColorStop(0.55, th.bgMid);
        grad.addColorStop(1, th.bgBottom);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // 2. Subtle drifting star particles
        if (!prefersReducedMotion) {
          ctx.fillStyle = th.starColor;
          for (const st of starsRef.current) {
            if (playingRef.current) st.y = (st.y - st.speed * dt + 1) % 1;
            const twinkle = 0.72 + 0.28 * Math.sin(now * 0.002 + st.x * 20);
            ctx.globalAlpha = st.alpha * twinkle;
            ctx.beginPath();
            ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        const totalBeats = Math.max(1, lay.totalBeats);
        const chordCount = lay.chords.length;
        const isCompact = w < 640;

        // Top/bottom padding inside canvas for chord labels & breathing room
        const padTop = isCompact ? 54 : 84;
        const padBottom = isCompact ? 34 : 46;
        const laneH = Math.max(60, h - padTop - padBottom);
        const midiSpan = Math.max(12, lay.maxMidi - lay.minMidi);

        const midiToY = (midi: number) => {
          const norm = (midi - lay.minMidi) / midiSpan;
          return padTop + (1 - norm) * laneH;
        };

        // On desktop show whole progression smoothly across width; on mobile scroll around playhead
        const pxPerBeat = isCompact ? Math.max(64, w * 0.28) : (w - 48) / totalBeats;
        const playheadScreenX = isCompact ? w * 0.36 : 24 + curBeat * pxPerBeat;
        const beatToX = (beat: number) =>
          isCompact ? playheadScreenX + (beat - curBeat) * pxPerBeat : 24 + beat * pxPerBeat;

        viewMetricsRef.current = {
          w,
          h,
          padTop,
          padBottom,
          laneH,
          minMidi: lay.minMidi,
          maxMidi: lay.maxMidi,
          isCompact,
          pxPerBeat,
          playheadScreenX,
        };

        // 3. Vertical chord barlines + chord symbols
        ctx.save();
        ctx.font = `600 ${isCompact ? 11 : 12}px 'Space Grotesk', system-ui, sans-serif`;
        ctx.textAlign = 'left';
        for (let i = 0; i < chordCount; i++) {
          const ch = lay.chords[i];
          const x = beatToX(ch.startBeat);
          if (x < -120 || x > w + 120) continue;

          ctx.strokeStyle = th.gridColor;
          ctx.lineWidth = i === activeIdxRef.current ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(x, padTop - 20);
          ctx.lineTo(x, h - padBottom + 12);
          ctx.stroke();

          ctx.fillStyle = th.labelColor;
          ctx.globalAlpha = i === activeIdxRef.current ? 0.96 : 0.5;
          ctx.fillText(ch.chord.symbol, x + 6, padTop - 26);
        }
        ctx.restore();

        // 4. Watermark + subtle active chord headline on desktop
        if (!isCompact && lay.chords[activeIdxRef.current]) {
          const active = lay.chords[activeIdxRef.current].chord;
          ctx.save();
          ctx.textAlign = 'center';
          ctx.fillStyle = th.labelColor;
          ctx.font = "700 28px 'Space Grotesk', system-ui, sans-serif";
          ctx.globalAlpha = 0.95;
          ctx.fillText(active.symbol, w * 0.5, 34);
          ctx.font = "500 10.5px 'JetBrains Mono', monospace";
          ctx.globalAlpha = 0.45;
          ctx.fillText(watermark, w * 0.5, 50);
          ctx.restore();
        }

        // 5. Glowing Bézier Voice-Leading Ribbons
        const transitionBeats = Math.max(0.08, Math.min(1.8, curveSmoothnessRef.current));
        const gs = Math.max(0.5, Math.min(2.2, glowScaleRef.current));
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (let v = 0; v < lay.voices.length; v++) {
          const track = lay.voices[v];
          const color = th.voiceColors[v % th.voiceColors.length];

          const traceVoice = () => {
            ctx.beginPath();
            for (let i = 0; i < chordCount; i++) {
              const ch = lay.chords[i];
              const xStart = beatToX(ch.startBeat);
              const xEnd = beatToX(ch.endBeat);
              const y = midiToY(track.midis[i]);

              if (i === 0) {
                ctx.moveTo(xStart, y);
              } else {
                const prevCh = lay.chords[i - 1];
                const prevY = midiToY(track.midis[i - 1]);
                const xTransStart = beatToX(prevCh.endBeat - transitionBeats * 0.5);
                const xTransEnd = beatToX(ch.startBeat + transitionBeats * 0.5);
                const cx = (xTransStart + xTransEnd) * 0.5;
                ctx.bezierCurveTo(cx, prevY, cx, y, xTransEnd, y);
              }
              const flatEnd =
                i < chordCount - 1 ? beatToX(ch.endBeat - transitionBeats * 0.5) : xEnd;
              if (flatEnd > xStart) ctx.lineTo(flatEnd, y);
            }
          };

          // Soft wide glow pass
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = color;
          ctx.lineWidth = (isCompact ? 6.5 : 8) * gs;
          ctx.globalAlpha = 0.24;
          traceVoice();
          ctx.stroke();

          // Crisp neon core
          ctx.lineWidth = (isCompact ? 2.1 : 2.5) * Math.min(1.5, gs);
          ctx.globalAlpha = 0.92;
          traceVoice();
          ctx.stroke();

          // Hot white inner filament
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 0.9 * Math.min(1.3, gs);
          ctx.globalAlpha = 0.65;
          traceVoice();
          ctx.stroke();
        }
        ctx.restore();

        // 6. Glowing Playhead line + intersection orb nodes & note labels
        const hovered = dragRef.current
          ? {
              chordIndex: dragRef.current.chordIndex,
              voiceIndex: dragRef.current.voiceIndex,
              midi: dragRef.current.lastMidi,
            }
          : hoverRef.current;

        if (hovered && lay.chords[hovered.chordIndex] && lay.voices[hovered.voiceIndex]) {
          const hCh = lay.chords[hovered.chordIndex];
          const hx1 = beatToX(hCh.startBeat);
          const hx2 = beatToX(hCh.endBeat);
          const hy = midiToY(hovered.midi);
          const hColor = th.voiceColors[hovered.voiceIndex % th.voiceColors.length];
          const hMidX = (hx1 + hx2) * 0.5;

          ctx.save();
          ctx.fillStyle = hColor;
          ctx.globalAlpha = 0.08;
          ctx.fillRect(hx1, padTop - 20, Math.max(0, hx2 - hx1), h - padBottom - padTop + 32);

          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hMidX, hy, dragRef.current ? 8 : 6.5, 0, Math.PI * 2);
          ctx.fillStyle = hColor;
          ctx.fill();
          ctx.stroke();

          ctx.font = "700 11px 'JetBrains Mono', monospace";
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(midiToNoteName(hovered.midi, true), hMidX, hy - 13);
          ctx.restore();
        }

        const curChord = lay.chords[activeIdxRef.current];
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(playheadScreenX, padTop - 22);
        ctx.lineTo(playheadScreenX, h - padBottom + 14);
        ctx.stroke();

        if (curChord) {
          for (let v = 0; v < lay.voices.length; v++) {
            const track = lay.voices[v];
            const color = th.voiceColors[v % th.voiceColors.length];
            const midi = track.midis[activeIdxRef.current];
            const label = track.labels[activeIdxRef.current];
            const y = midiToY(midi);

            // Outer halo
            ctx.globalCompositeOperation = 'lighter';
            const orbGrad = ctx.createRadialGradient(playheadScreenX, y, 1, playheadScreenX, y, 16);
            orbGrad.addColorStop(0, '#ffffff');
            orbGrad.addColorStop(0.32, color);
            orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = orbGrad;
            ctx.globalAlpha = 0.95;
            ctx.beginPath();
            ctx.arc(playheadScreenX, y, 16, 0, Math.PI * 2);
            ctx.fill();

            // Crisp dot
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(playheadScreenX, y, 3.2, 0, Math.PI * 2);
            ctx.fill();

            // Note label to the right of playhead
            if (!isCompact && showNoteLabelsRef.current) {
              ctx.font = "600 10.5px 'JetBrains Mono', monospace";
              ctx.fillStyle = color;
              ctx.globalAlpha = 0.95;
              ctx.textAlign = 'left';
              ctx.fillText(label, playheadScreenX + 10, y - 6);
            }
          }
        }
        ctx.restore();

        rafId = requestAnimationFrame(draw);
      };

      rafId = requestAnimationFrame(draw);
      return () => cancelAnimationFrame(rafId);
    }, [playheadBeatRef]);

    const hitTestVoice = (clientX: number, clientY: number): HoveredHandle | null => {
      const canvas = innerCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const m = viewMetricsRef.current;
      const lay = layoutRef.current;
      if (lay.chords.length === 0 || lay.voices.length === 0) return null;

      const curBeat = playheadBeatRef.current;
      const beat = m.isCompact ? curBeat + (x - m.playheadScreenX) / m.pxPerBeat : (x - 24) / m.pxPerBeat;
      const chordIndex = lay.chords.findIndex((c) => beat >= c.startBeat && beat < c.endBeat);
      if (chordIndex < 0) return null;

      const span = Math.max(12, m.maxMidi - m.minMidi);
      let bestVoice = -1;
      let bestDist = 20;
      for (let v = 0; v < lay.voices.length; v++) {
        const midi = lay.voices[v].midis[chordIndex];
        const vy = m.padTop + (1 - (midi - m.minMidi) / span) * m.laneH;
        const d = Math.abs(y - vy);
        if (d < bestDist) {
          bestDist = d;
          bestVoice = v;
        }
      }
      if (bestVoice < 0) return null;
      return {
        chordIndex,
        voiceIndex: bestVoice,
        midi: lay.voices[bestVoice].midis[chordIndex],
      };
    };

    const yToMidi = (clientY: number): number => {
      const canvas = innerCanvasRef.current;
      if (!canvas) return 60;
      const rect = canvas.getBoundingClientRect();
      const y = clientY - rect.top;
      const m = viewMetricsRef.current;
      const span = Math.max(12, m.maxMidi - m.minMidi);
      const norm = 1 - (y - m.padTop) / Math.max(1, m.laneH);
      return Math.max(32, Math.min(92, Math.round(m.minMidi + norm * span)));
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!onEditVoiceNote) return;
      const hit = hitTestVoice(e.clientX, e.clientY);
      if (!hit) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        chordIndex: hit.chordIndex,
        voiceIndex: hit.voiceIndex,
        lastMidi: hit.midi,
        moved: false,
        startY: e.clientY,
      };
      setCursorMode('grabbing');
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (dragRef.current && onEditVoiceNote) {
        if (Math.abs(e.clientY - dragRef.current.startY) > 4) dragRef.current.moved = true;
        const nextMidi = yToMidi(e.clientY);
        if (nextMidi !== dragRef.current.lastMidi) {
          dragRef.current.lastMidi = nextMidi;
          onEditVoiceNote(dragRef.current.chordIndex, dragRef.current.voiceIndex, nextMidi);
        }
        return;
      }
      if (!onEditVoiceNote) return;
      const hit = hitTestVoice(e.clientX, e.clientY);
      hoverRef.current = hit;
      setCursorMode(hit ? 'ns-resize' : 'pointer');
    };

    const handlePointerUp = () => {
      if (dragRef.current) {
        const wasMoved = dragRef.current.moved;
        dragRef.current = null;
        setCursorMode(hoverRef.current ? 'ns-resize' : 'pointer');
        if (!wasMoved) onTogglePlay?.();
        return;
      }
      onTogglePlay?.();
    };

    return (
      <canvas
        ref={innerCanvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
          setCursorMode('pointer');
        }}
        onPointerLeave={() => {
          if (!dragRef.current) hoverRef.current = null;
          if (!dragRef.current) setCursorMode('pointer');
        }}
        style={{ cursor: cursorMode }}
        className={`${className ?? ''} touch-none`}
        aria-label="Visualização Voice Lines do Prism Synth — arraste uma linha verticalmente para mudar a nota"
      />
    );
  },
);
