import { useEffect, useRef, useState } from 'react';
import {
  DRUM_PADS,
  INSTRUMENT_OPTIONS,
  SYNTH_STYLE_OPTIONS,
  buildScaleTable,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  type InstrumentMode,
  type SynthStyle,
} from '@sounde/shared';
import { Camera, Eye, EyeOff, HelpCircle, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { sharedAudioEngine, type AmbienceType } from '../modules/audio/AudioEngine';
import { segmentsIntersect, velocityCurve } from '../modules/renderer/geometry';
import {
  computeObjectCoverTransform,
  mapLandmarkToView,
} from '../modules/tracking/arGeometry';
import {
  HandTrackingController,
  type TrackingHandSnapshot,
} from '../modules/tracking/HandTrackingController';
import {
  DwellTimer,
  getPinchMidpoint,
  isFist,
  isPeaceSign,
  landmarkDistance,
} from '../modules/tracking/pinchStateMachine';
import { useStudioStore } from '../store/useStudioStore';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const AMBIENCE_CYCLE: Array<{ id: AmbienceType; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'rain', label: 'Chuva' },
  { id: 'wind', label: 'Brisa' },
  { id: 'ocean', label: 'Mar' },
  { id: 'vinyl', label: 'Vinil' },
  { id: 'cosmos', label: 'Cosmos' },
];

const THICKNESS_PRESETS = [
  { value: 2, label: 'Fina' },
  { value: 4, label: 'Média' },
  { value: 7, label: 'Grossa' },
];

interface AirString {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  frequency: number;
  noteLabel: string;
  color: string;
  energy: number;
  phase: number;
  createdAtMs: number;
}

type ArInteractionMode = 'chords' | 'strings' | 'drums';

function countExtendedFingers(landmarks: Array<{ x: number; y: number }>): number {
  if (landmarks.length < 21) return 0;
  const wrist = landmarks[0];
  let count = 0;
  // Index, middle, ring, pinky
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];
  for (let i = 0; i < tips.length; i++) {
    if (landmarkDistance(landmarks[tips[i]], wrist) > landmarkDistance(landmarks[pips[i]], wrist) * 1.16) {
      count++;
    }
  }
  // Thumb extended away from index MCP
  if (landmarkDistance(landmarks[4], landmarks[17]) > landmarkDistance(landmarks[3], landmarks[17]) * 1.12) {
    count++;
  }
  return count;
}

const SCALE_DEGREE_FREQS = [220.0, 246.94, 277.18, 293.66, 329.63, 369.99, 415.3]; // A Major
const SCALE_DEGREE_NAMES = ['A (I)', 'B (II)', 'C# (III)', 'D (IV)', 'E (V)', 'F# (VI)', 'G# (VII)'];

export interface ArCameraModalProps {
  open: boolean;
  onClose: () => void;
  onStatusChange?: (status: { active: boolean; delegate: 'GPU' | 'CPU' | null }) => void;
}

export function ArCameraModal({ open, onClose, onStatusChange }: ArCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handsRef = useRef<TrackingHandSnapshot[]>([]);
  const prevTipsRef = useRef<Array<{ x: number; y: number; ts: number } | null>>([null, null]);
  const airStringsRef = useRef<AirString[]>([]);
  const previewStringRef = useRef<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    freq: number;
    note: string;
    valid: boolean;
    color: string;
  } | null>(null);
  const wasDualPinchRef = useRef(false);
  const lastHitMapRef = useRef<Map<string, number>>(new Map());
  const drumEnergyRef = useRef<Record<string, number>>({});
  const noteFlashRef = useRef<{ label: string; sub: string; color: string; life: number } | null>(null);
  const fpsCounterRef = useRef({ frames: 0, lastTs: performance.now(), fps: 0 });
  const logsRef = useRef<string[]>(['> aguardando mãos na câmera...']);

  const showSkeletonRef = useRef(true);
  const menuOpenRef = useRef(false);
  const arModeRef = useRef<ArInteractionMode>('strings');
  const arSustainRef = useRef(false);
  const arThicknessRef = useRef(4);
  const hoveredCardIdRef = useRef<string | null>(null);
  const lastChordRef = useRef<string>('');
  const volumeBarRectRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;

  const fistTimerRef = useRef(new DwellTimer());
  const peaceTimerRef = useRef(new DwellTimer());
  const menuHoverTimerRef = useRef(new DwellTimer());
  const gestureOverlayRef = useRef<{
    type: 'fist' | 'peace' | 'hover';
    x: number;
    y: number;
    progress: number;
    label: string;
  } | null>(null);
  const menuCardRectsRef = useRef<Array<{ id: string; x: number; y: number; w: number; h: number }>>([]);

  const [delegate, setDelegate] = useState<'GPU' | 'CPU' | null>(null);
  const [phase, setPhase] = useState<'idle' | 'camera' | 'loading-model' | 'ready' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [arMode, setArMode] = useState<ArInteractionMode>('strings');
  const [menuOpen, setMenuOpen] = useState(false);
  const [arSustain, setArSustain] = useState(false);
  const [arThickness, setArThickness] = useState(4);
  const [stringCount, setStringCount] = useState(0);
  const [hudState, setHudState] = useState({
    fps: 0,
    hands: 0,
    points: 0,
    logs: ['> aguardando mãos na câmera...'],
  });

  const instrumentMode = useStudioStore((s) => s.instrumentMode);
  const synthStyle = useStudioStore((s) => s.synthStyle);
  const ambienceType = useStudioStore((s) => s.ambienceType);
  const masterVolume = useStudioStore((s) => s.master.volume);
  const setInstrumentMode = useStudioStore((s) => s.setInstrumentMode);
  const setSynthStyle = useStudioStore((s) => s.setSynthStyle);

  useEffect(() => { showSkeletonRef.current = showSkeleton; }, [showSkeleton]);
  useEffect(() => { menuOpenRef.current = menuOpen; }, [menuOpen]);
  useEffect(() => { arModeRef.current = arMode; }, [arMode]);
  useEffect(() => { arSustainRef.current = arSustain; }, [arSustain]);
  useEffect(() => { arThicknessRef.current = arThickness; }, [arThickness]);

  const pushLog = (line: string) => {
    logsRef.current = [...logsRef.current.slice(-5), `> ${line}`];
  };

  const clearAllStrings = () => {
    airStringsRef.current = [];
    sharedAudioEngine.stopAllDrones();
    setStringCount(0);
    pushLog('todas as cordas removidas');
  };

  const cycleAmbience = () => {
    const cur = useStudioStore.getState().ambienceType;
    const idx = AMBIENCE_CYCLE.findIndex((a) => a.id === cur);
    const next = AMBIENCE_CYCLE[(idx + 1) % AMBIENCE_CYCLE.length];
    useStudioStore.getState().setAmbienceType(next.id);
    pushLog(`fundo -> ${next.label}`);
  };

  const cycleThickness = () => {
    const idx = THICKNESS_PRESETS.findIndex((t) => t.value === arThicknessRef.current);
    const next = THICKNESS_PRESETS[(idx + 1) % THICKNESS_PRESETS.length];
    arThicknessRef.current = next.value;
    setArThickness(next.value);
    pushLog(`espessura -> ${next.label}`);
  };

  const stepVolume = (delta: number) => {
    const st = useStudioStore.getState();
    const next = Math.min(1, Math.max(0.05, Number((st.master.volume + delta).toFixed(2))));
    st.updateMaster({ volume: next });
    pushLog(`volume -> ${Math.round(next * 100)}%`);
  };

  const toggleSustain = () => {
    const next = !arSustainRef.current;
    arSustainRef.current = next;
    setArSustain(next);
    pushLog(`sustain -> ${next ? 'ON' : 'OFF'}`);
  };

  const menuActionsRef = useRef<Record<string, () => void>>({});
  menuActionsRef.current = {
    sustain: toggleSustain,
    ambience: cycleAmbience,
    volDown: () => stepVolume(-0.15),
    volUp: () => stepVolume(0.15),
    thickness: cycleThickness,
    clear: clearAllStrings,
  };

  useEffect(() => {
    if (!open) return;

    const st0 = useStudioStore.getState();
    sharedAudioEngine.unlockSync(st0.master);
    setError(null);

    const getScaleTable = () => {
      const mode = useStudioStore.getState().master.snapScale;
      return buildScaleTable(mode === 'free' ? 'hirajoshi' : mode, 48, 24);
    };

    const freqFromLength = (normLen: number): number => {
      const table = getScaleTable();
      const t = Math.min(1, Math.max(0, (normLen - 0.1) / 0.72));
      const idx = Math.min(
        table.length - 1,
        Math.max(0, Math.round((1 - t) * (table.length - 1))),
      );
      return table[idx];
    };

    const triggerNoteSound = (opts: {
      id: string;
      frequency: number;
      noteLabel: string;
      color: string;
      velocity: number;
    }) => {
      const st = useStudioStore.getState();
      const dur = arSustainRef.current ? 8.5 : 3.4;
      const damp = Math.min(0.8, 0.18 + (arThicknessRef.current / 10) * 0.45);
      sharedAudioEngine.playInstrumentNote(st.instrumentMode, st.synthStyle, {
        stringId: opts.id,
        frequency: opts.frequency,
        velocity: opts.velocity,
        duration: dur,
        damping: damp,
        volume: st.master.volume,
      });
      noteFlashRef.current = {
        label: opts.noteLabel,
        sub: `${Math.round(opts.frequency)} Hz · ${st.instrumentMode === 'synth' ? st.synthStyle : st.instrumentMode}`,
        color: opts.color,
        life: 1,
      };
    };

    const tracker = new HandTrackingController({
      onStreamReady: (stream) => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
        pushLog('câmera ativa · carregando tracking...');
      },
      onStatus: (status) => {
        setPhase(status.phase);
        setDelegate(status.delegate);
        if (status.error) {
          setError(status.error);
          pushLog(`erro: ${status.error}`);
        } else if (status.phase === 'ready') {
          pushLog(`tracking pronto · ${status.delegate ?? 'AUTO'}`);
        }
        onStatusChangeRef.current?.({ active: status.active, delegate: status.delegate });
      },
      onHands: (hands, timestampMs) => {
        handsRef.current = hands;
        for (let h = hands.length; h < 2; h++) prevTipsRef.current[h] = null;

        const now = timestampMs || performance.now();
        const st = useStudioStore.getState();
        let activeOverlay: typeof gestureOverlayRef.current = null;

        // Fist hold (900 ms) clears all AR air strings
        const fistHand = hands.find((h) => isFist(h.landmarks) && !h.pinching);
        const fistState = fistTimerRef.current.update(
          Boolean(fistHand) && airStringsRef.current.length > 0 && !menuOpenRef.current && st.instrumentMode !== 'drums',
          'fist',
          now,
          900,
        );
        if (fistHand && fistState.progress > 0.08) {
          activeOverlay = {
            type: 'fist',
            x: 1 - fistHand.landmarks[9].x,
            y: fistHand.landmarks[9].y,
            progress: fistState.progress,
            label: 'Apagar cordas',
          };
        }
        if (fistState.triggered) clearAllStrings();

        // Peace sign ("V") held (500 ms) toggles clickable AR menu
        const peaceHand = hands.find((h) => isPeaceSign(h.landmarks));
        const peaceState = peaceTimerRef.current.update(Boolean(peaceHand), 'peace', now, 500);
        if (peaceHand && peaceState.progress > 0.1) {
          activeOverlay = {
            type: 'peace',
            x: 1 - peaceHand.indexTip.x,
            y: peaceHand.indexTip.y,
            progress: peaceState.progress,
            label: menuOpenRef.current ? 'Fechar menu' : 'Abrir menu',
          };
        }
        if (peaceState.triggered) {
          const next = !menuOpenRef.current;
          menuOpenRef.current = next;
          setMenuOpen(next);
          pushLog(next ? 'menu AR aberto' : 'menu AR fechado');
        }

        // Menu dwell hover selection + draggable virtual volume bar (0% -> 100%)
        if (menuOpenRef.current && hands.length > 0) {
          const tip = { x: 1 - hands[0].indexTip.x, y: hands[0].indexTip.y };
          const volBar = volumeBarRectRef.current;
          if (
            volBar &&
            tip.x >= volBar.x - 0.02 &&
            tip.x <= volBar.x + volBar.w + 0.02 &&
            tip.y >= volBar.y - 0.04 &&
            tip.y <= volBar.y + volBar.h + 0.04
          ) {
            const pct = Math.min(1, Math.max(0, (tip.x - volBar.x) / volBar.w));
            useStudioStore.getState().updateMaster({ volume: Number(pct.toFixed(2)) });
            hoveredCardIdRef.current = 'volume-bar';
            activeOverlay = {
              type: 'hover',
              x: tip.x,
              y: volBar.y + volBar.h * 0.5,
              progress: pct,
              label: `Volume ${Math.round(pct * 100)}%`,
            };
            gestureOverlayRef.current = activeOverlay;
            return;
          }

          const hitCard = menuCardRectsRef.current.find(
            (r) => tip.x >= r.x && tip.x <= r.x + r.w && tip.y >= r.y && tip.y <= r.y + r.h,
          );
          hoveredCardIdRef.current = hitCard?.id ?? null;
          const hoverState = menuHoverTimerRef.current.update(Boolean(hitCard), hitCard?.id ?? 'none', now, 550);
          if (hitCard) {
            activeOverlay = { type: 'hover', x: tip.x, y: tip.y, progress: hoverState.progress, label: 'Selecionar' };
          }
          if (hoverState.triggered && hitCard) {
            menuActionsRef.current[hitCard.id]?.();
            menuHoverTimerRef.current.reset();
          }
          gestureOverlayRef.current = activeOverlay;
          return;
        }
        hoveredCardIdRef.current = null;

        gestureOverlayRef.current = activeOverlay;

        // --- CHORD GESTURE MODE (Gesture Synth style — no need to create strings!) ---
        if (arModeRef.current === 'chords') {
          if (hands.length > 0) {
            const left = hands[0];
            const right = hands[1] ?? null;
            const degIdx = Math.min(
              SCALE_DEGREE_FREQS.length - 1,
              Math.max(0, countExtendedFingers(left.landmarks) - 1),
            );
            const rCount = right ? countExtendedFingers(right.landmarks) : 1;
            const voicing = rCount >= 4 ? 'Dom7' : rCount === 3 ? 'Maj7' : rCount === 2 ? 'Minor' : 'Major';
            const octaveMult = right && right.wristY < 0.42 ? 2 : 1;
            const chordKey = `${degIdx}-${voicing}-${octaveMult}`;

            if (chordKey !== lastChordRef.current && countExtendedFingers(left.landmarks) >= 1) {
              lastChordRef.current = chordKey;
              const root = SCALE_DEGREE_FREQS[degIdx] * octaveMult;
              const intervals =
                voicing === 'Dom7'
                  ? [0, 4, 7, 10]
                  : voicing === 'Maj7'
                    ? [0, 4, 7, 11]
                    : voicing === 'Minor'
                      ? [0, 3, 7]
                      : [0, 4, 7];
              const color = frequencyToNeonHex(root);
              for (let i = 0; i < intervals.length; i++) {
                const freq = root * Math.pow(2, intervals[i] / 12);
                sharedAudioEngine.playInstrumentNote(st.instrumentMode === 'drums' ? 'synth' : st.instrumentMode, st.synthStyle, {
                  stringId: `chord-${i}`,
                  frequency: freq,
                  velocity: 0.72,
                  duration: arSustainRef.current ? 5.5 : 2.6,
                  volume: st.master.volume * 0.8,
                });
              }
              noteFlashRef.current = {
                label: SCALE_DEGREE_NAMES[degIdx],
                sub: `${voicing} · ${Math.round(root)} Hz`,
                color,
                life: 1.2,
              };
              pushLog(`acorde -> ${SCALE_DEGREE_NAMES[degIdx]} ${voicing}`);
            }
          } else {
            lastChordRef.current = '';
          }
          return;
        }

        // --- VIRTUAL DRUM MODE (baquetas neon!) ---
        if (arModeRef.current === 'drums' || st.instrumentMode === 'drums') {
          for (let h = 0; h < hands.length; h++) {
            const hand = hands[h];
            // Drumstick tip extends slightly past index fingertip from wrist
            const wx = 1 - hand.landmarks[0].x;
            const wy = hand.landmarks[0].y;
            const ix = 1 - hand.indexTip.x;
            const iy = hand.indexTip.y;
            const tipX = ix + (ix - wx) * 0.55;
            const tipY = iy + (iy - wy) * 0.55;
            const prev = prevTipsRef.current[h];
            prevTipsRef.current[h] = { x: tipX, y: tipY, ts: now };

            if (prev && now - prev.ts > 0 && now - prev.ts < 220) {
              const dtSec = (now - prev.ts) / 1000;
              const speed = Math.hypot(tipX - prev.x, tipY - prev.y) / dtSec;
              if (speed < 0.25) continue;
              const vel = velocityCurve(speed, 2.2);

              for (const pad of DRUM_PADS) {
                const distNow = Math.hypot(tipX - pad.x, tipY - pad.y);
                const distPrev = Math.hypot(prev.x - pad.x, prev.y - pad.y);
                if (distNow <= pad.radius && distPrev > pad.radius * 0.8) {
                  const last = lastHitMapRef.current.get(pad.id) ?? 0;
                  if (now - last > 95) {
                    lastHitMapRef.current.set(pad.id, now);
                    drumEnergyRef.current[pad.id] = 1;
                    sharedAudioEngine.playDrum(pad.id, vel);
                    noteFlashRef.current = {
                      label: pad.shortLabel,
                      sub: `Bateria · vel ${Math.round(vel * 100)}%`,
                      color: pad.color,
                      life: 1,
                    };
                    pushLog(`baqueta -> ${pad.label} (${Math.round(vel * 100)}%)`);
                  }
                }
              }
            }
          }
          return;
        }

        // --- MELODIC MODES (Cordas / Piano / Synth / Guitarra) ---
        const dualPinch = hands.length >= 2 && hands[0].pinching && hands[1].pinching;
        if (dualPinch) {
          const m0 = getPinchMidpoint(hands[0].landmarks);
          const m1 = getPinchMidpoint(hands[1].landmarks);
          const a = { x: 1 - m0.x, y: m0.y };
          const b = { x: 1 - m1.x, y: m1.y };
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          const freq = freqFromLength(len);
          const note = frequencyToNoteInfo(freq).label;
          previewStringRef.current = {
            x1: a.x, y1: a.y, x2: b.x, y2: b.y, freq, note, valid: len > 0.12, color: frequencyToNeonHex(freq),
          };
          wasDualPinchRef.current = true;
        } else if (wasDualPinchRef.current && previewStringRef.current) {
          const p = previewStringRef.current;
          if (p.valid) {
            const id = `ar-${Date.now()}-${airStringsRef.current.length}`;
            airStringsRef.current.push({
              id, x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2,
              frequency: p.freq, noteLabel: p.note, color: p.color,
              energy: 1.0, phase: 0, createdAtMs: now,
            });
            if (airStringsRef.current.length > 16) airStringsRef.current.shift();
            setStringCount(airStringsRef.current.length);
            pushLog(`corda fixada -> ${p.note} (${Math.round(p.freq)}Hz)`);
            triggerNoteSound({ id, frequency: p.freq, noteLabel: p.note, color: p.color, velocity: 0.72 });
          }
          previewStringRef.current = null;
          wasDualPinchRef.current = false;
        } else {
          previewStringRef.current = null;
        }

        for (let h = 0; h < hands.length; h++) {
          const hand = hands[h];
          const tip = { x: 1 - hand.indexTip.x, y: hand.indexTip.y, ts: now };
          const prev = prevTipsRef.current[h];
          prevTipsRef.current[h] = tip;

          if (hand.openPalm) {
            for (const s of airStringsRef.current) {
              const midY = (s.y1 + s.y2) * 0.5;
              if (Math.abs(tip.y - midY) < 0.08 && s.energy > 0.12) {
                s.energy *= 0.55;
                sharedAudioEngine.muteString(s.id, 0.92);
              }
            }
            continue;
          }

          if (prev && !dualPinch && now - prev.ts > 0 && now - prev.ts < 220) {
            const dtSec = (now - prev.ts) / 1000;
            const speedPerSec = Math.hypot(tip.x - prev.x, tip.y - prev.y) / dtSec;
            const vel = velocityCurve(speedPerSec, 1.8);
            for (const s of airStringsRef.current) {
              if (now - s.createdAtMs < 320) continue;
              if (segmentsIntersect(prev.x, prev.y, tip.x, tip.y, s.x1, s.y1, s.x2, s.y2)) {
                const last = lastHitMapRef.current.get(s.id) ?? 0;
                if (now - last > 120) {
                  lastHitMapRef.current.set(s.id, now);
                  s.energy = Math.min(1.4, Math.max(0.75, vel * 1.25));
                  pushLog(`toque ${s.noteLabel} · ${Math.round(vel * 100)}%`);
                  triggerNoteSound({
                    id: s.id,
                    frequency: s.frequency,
                    noteLabel: s.noteLabel,
                    color: s.color,
                    velocity: vel,
                  });
                }
              }
            }
          }
        }
      },
    });

    void tracker.start();

    let rafId = 0;
    let lastFrame = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
      lastFrame = now;

      fpsCounterRef.current.frames++;
      if (now - fpsCounterRef.current.lastTs >= 450) {
        const fps = Math.round((fpsCounterRef.current.frames * 1000) / (now - fpsCounterRef.current.lastTs));
        fpsCounterRef.current.fps = fps;
        fpsCounterRef.current.frames = 0;
        fpsCounterRef.current.lastTs = now;
        const hCount = handsRef.current.length;
        setHudState({ fps, hands: hCount, points: hCount * 21, logs: [...logsRef.current] });
      }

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

          const vW = video?.videoWidth || 640;
          const vH = video?.videoHeight || 480;
          const tf = computeObjectCoverTransform(vW, vH, w, h);
          const toPx = (nx: number, ny: number) => ({
            x: tf.offsetX + nx * tf.drawW,
            y: tf.offsetY + ny * tf.drawH,
          });
          const curMode = arModeRef.current === 'drums' || useStudioStore.getState().instrumentMode === 'drums'
            ? 'drums'
            : arModeRef.current;

          if (curMode === 'drums') {
            // Draw floating circular neon drum pads
            for (const pad of DRUM_PADS) {
              const e = drumEnergyRef.current[pad.id] ?? 0;
              drumEnergyRef.current[pad.id] = e * Math.exp(-dt * 6);
              const center = toPx(pad.x, pad.y);
              const r = pad.radius * Math.min(tf.drawW, tf.drawH) * (1 + e * 0.16);

              ctx.save();
              ctx.beginPath();
              ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
              ctx.fillStyle = `${pad.color}${e > 0.1 ? '44' : '18'}`;
              ctx.fill();
              ctx.lineWidth = 2.5 + e * 3;
              ctx.strokeStyle = pad.color;
              ctx.stroke();

              ctx.font = '700 12px "Space Grotesk", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = '#ffffff';
              ctx.fillText(pad.shortLabel, center.x, center.y);
              ctx.restore();
            }

            // Draw virtual glowing drumsticks following both hands
            for (let hi = 0; hi < handsRef.current.length; hi++) {
              const hand = handsRef.current[hi];
              const wrist = mapLandmarkToView(hand.landmarks[0], tf, true);
              const idxTip = mapLandmarkToView(hand.indexTip, tf, true);
              const endX = idxTip.x + (idxTip.x - wrist.x) * 0.55;
              const endY = idxTip.y + (idxTip.y - wrist.y) * 0.55;
              const stickColor = hi === 0 ? '#00e5ff' : '#ff2b6b';

              ctx.save();
              ctx.lineCap = 'round';
              ctx.strokeStyle = stickColor;
              ctx.lineWidth = 10;
              ctx.globalAlpha = 0.25;
              ctx.beginPath();
              ctx.moveTo(wrist.x, wrist.y);
              ctx.lineTo(endX, endY);
              ctx.stroke();

              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 4;
              ctx.globalAlpha = 0.95;
              ctx.beginPath();
              ctx.moveTo(wrist.x, wrist.y);
              ctx.lineTo(endX, endY);
              ctx.stroke();

              // Drumstick bead tip
              ctx.fillStyle = stickColor;
              ctx.beginPath();
              ctx.arc(endX, endY, 8, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(endX, endY, 3.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          } else {
            const thick = arThicknessRef.current;
            for (const s of airStringsRef.current) {
              s.phase += dt * 32;
              s.energy *= Math.exp(-dt * (arSustainRef.current ? 0.55 : 1.4));
              if (s.energy < 0.01) s.energy = 0;
              const p1 = toPx(s.x1, s.y1);
              const p2 = toPx(s.x2, s.y2);
              drawArString(ctx, p1.x, p1.y, p2.x, p2.y, s.color, s.noteLabel, s.energy, s.phase, thick);
            }
            if (previewStringRef.current) {
              const p = previewStringRef.current;
              const p1 = toPx(p.x1, p.y1);
              const p2 = toPx(p.x2, p.y2);
              const label = p.valid ? `${p.note} · ${Math.round(p.freq)}Hz` : 'Estique mais...';
              drawArString(ctx, p1.x, p1.y, p2.x, p2.y, p.valid ? p.color : '#94a3b8', label, 0.85, now * 0.03, thick);
            }
          }

          // Hand skeleton overlay
          if (showSkeletonRef.current) {
            for (const hand of handsRef.current) {
              const lm = hand.landmarks;
              ctx.save();
              ctx.strokeStyle = '#ff2a2a';
              ctx.lineWidth = 2;
              ctx.beginPath();
              for (const [a, b] of HAND_CONNECTIONS) {
                const pa = mapLandmarkToView(lm[a], tf, true);
                const pb = mapLandmarkToView(lm[b], tf, true);
                ctx.moveTo(pa.x, pa.y);
                ctx.lineTo(pb.x, pb.y);
              }
              ctx.stroke();
              for (let i = 0; i < lm.length; i++) {
                const pt = mapLandmarkToView(lm[i], tf, true);
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, i === 4 || i === 8 ? 5 : 3.4, 0, Math.PI * 2);
                ctx.fillStyle = '#4dff4d';
                ctx.fill();
              }
              ctx.restore();
            }
          }

          // Always-visible virtual glowing cursor circle on index fingertip
          for (let hi = 0; hi < handsRef.current.length; hi++) {
            const hand = handsRef.current[hi];
            const pt = mapLandmarkToView(hand.indexTip, tf, true);
            const isHovering = Boolean(hoveredCardIdRef.current) && hi === 0;
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, isHovering ? 18 : 13, 0, Math.PI * 2);
            ctx.fillStyle = isHovering ? 'rgba(0, 245, 155, 0.28)' : 'rgba(0, 229, 255, 0.16)';
            ctx.fill();
            ctx.lineWidth = isHovering ? 2.8 : 2;
            ctx.strokeStyle = isHovering ? '#00f59b' : hi === 0 ? '#00e5ff' : '#ff4df0';
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.restore();
          }

          // Top-right horizontal VU frequency meter (inspired by gesture-synth)
          drawHorizontalVuMeter(ctx, w, sharedAudioEngine.getFrequencyData());

          // Bottom continuous neon oscilloscope ribbon (inspired by gesture-synth)
          drawArOscilloscope(ctx, w, h, sharedAudioEngine.getTimeDomainData());

          // Big centered note readout when triggered
          if (noteFlashRef.current) {
            const nf = noteFlashRef.current;
            nf.life -= dt * 0.9;
            if (nf.life <= 0) {
              noteFlashRef.current = null;
            } else {
              ctx.save();
              ctx.globalAlpha = Math.min(1, nf.life * 1.4);
              ctx.textAlign = 'center';
              ctx.font = '700 42px "Space Grotesk", sans-serif';
              ctx.fillStyle = nf.color;
              ctx.fillText(nf.label, w * 0.5, h - 78);
              ctx.font = '500 12px "JetBrains Mono", monospace';
              ctx.fillStyle = 'rgba(255,255,255,0.88)';
              ctx.fillText(nf.sub, w * 0.5, h - 54);
              ctx.restore();
            }
          }

          // Gesture dwell progress ring
          if (gestureOverlayRef.current) {
            const g = gestureOverlayRef.current;
            const gp = toPx(g.x, g.y);
            ctx.save();
            const color = g.type === 'fist' ? '#ff4d4d' : g.type === 'peace' ? '#00e5ff' : '#00f59b';
            ctx.beginPath();
            ctx.arc(gp.x, gp.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.progress);
            ctx.strokeStyle = color;
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.font = '600 11px "Space Grotesk", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(g.label, gp.x, gp.y - 34);
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      tracker.stop();
      handsRef.current = [];
      prevTipsRef.current = [null, null];
      onStatusChangeRef.current?.({ active: false, delegate: null });
    };
  }, [open]);

  useEffect(() => {
    if (!menuOpen) {
      menuCardRectsRef.current = [];
      volumeBarRectRef.current = null;
      return;
    }
    const cols = 2;
    const cardW = 0.26;
    const cardH = 0.13;
    const gapX = 0.04;
    const gapY = 0.035;
    const totalW = cols * cardW + (cols - 1) * gapX;
    const startX = (1 - totalW) / 2;
    const startY = 0.16;
    const ids = ['sustain', 'ambience', 'thickness', 'clear'];
    menuCardRectsRef.current = ids.map((id, idx) => ({
      id,
      x: startX + (idx % cols) * (cardW + gapX),
      y: startY + Math.floor(idx / cols) * (cardH + gapY),
      w: cardW,
      h: cardH,
    }));
    // Draggable horizontal volume progress bar below the cards
    volumeBarRectRef.current = {
      x: startX,
      y: startY + 2 * (cardH + gapY) + 0.02,
      w: totalW,
      h: 0.08,
    };
  }, [menuOpen]);

  if (!open) return null;

  const ambLabel = AMBIENCE_CYCLE.find((a) => a.id === ambienceType)?.label ?? 'Off';
  const thickLabel = THICKNESS_PRESETS.find((t) => t.value === arThickness)?.label ?? 'Média';

  const menuCards = [
    { id: 'sustain', label: 'Sustain', value: arSustain ? 'ON' : 'OFF', accent: '#00f59b', action: toggleSustain },
    { id: 'ambience', label: 'Fundo', value: ambLabel, accent: '#00e5ff', action: cycleAmbience },
    { id: 'thickness', label: 'Espessura', value: thickLabel, accent: '#b84dff', action: cycleThickness },
    { id: 'clear', label: 'Apagar Tudo', value: `${stringCount} cordas`, accent: '#ff4d6d', action: clearAllStrings },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex h-full max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#070a14] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar with instrument + synth style + clickable controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Camera className="h-4 w-4 text-fuchsia-300" />
            <div className="flex rounded-md border border-white/10 bg-black/50 p-0.5 text-[10px]">
              {(
                [
                  { id: 'chords', label: 'Acordes' },
                  { id: 'strings', label: 'Cordas' },
                  { id: 'drums', label: 'Bateria' },
                ] as const
              ).map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => {
                    setArMode(m.id);
                    if (m.id === 'drums') setInstrumentMode('drums');
                    else if (instrumentMode === 'drums') setInstrumentMode('strings');
                  }}
                  className={`cursor-pointer rounded px-2 py-1 font-semibold transition ${
                    arMode === m.id
                      ? 'bg-cyan-400/20 text-cyan-200'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <select
              value={instrumentMode}
              onChange={(e) => setInstrumentMode(e.target.value as InstrumentMode)}
              className="cursor-pointer rounded-md border border-cyan-400/40 bg-black/50 px-2.5 py-1 text-xs font-semibold text-cyan-200 outline-none"
            >
              {INSTRUMENT_OPTIONS.map((inst) => (
                <option key={inst.id} value={inst.id} className="bg-[#0c1020]">
                  {inst.label}
                </option>
              ))}
            </select>

            {instrumentMode === 'synth' ? (
              <select
                value={synthStyle}
                onChange={(e) => setSynthStyle(e.target.value as SynthStyle)}
                className="cursor-pointer rounded-md border border-fuchsia-400/40 bg-black/50 px-2.5 py-1 text-xs font-medium text-fuchsia-200 outline-none"
              >
                {SYNTH_STYLE_OPTIONS.map((st) => (
                  <option key={st.id} value={st.id} className="bg-[#0c1020]">
                    {st.label}
                  </option>
                ))}
              </select>
            ) : null}

            <button
              type="button"
              onClick={() => setShowGuide((g) => !g)}
              className="flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border border-amber-400/35 bg-amber-400/12 px-2.5 text-[11px] font-medium text-amber-200 hover:bg-amber-400/20"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              {showGuide ? 'Fechar Guia' : 'Abrir Guia'}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {delegate ? (
              <span className="rounded-md border border-emerald-400/35 bg-emerald-400/12 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-emerald-300">
                {delegate}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setMenuOpen((m) => !m)}
              className={`flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs transition ${
                menuOpen
                  ? 'border-cyan-400/50 bg-cyan-400/18 text-cyan-200'
                  : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSkeleton((s) => !s)}
              className="flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs text-slate-200 hover:bg-white/10"
            >
              {showSkeleton ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            </button>
            {instrumentMode !== 'drums' ? (
              <button
                type="button"
                onClick={clearAllStrings}
                className="flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs text-slate-200 hover:border-rose-400/40 hover:text-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{stringCount}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar câmera AR"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live mirrored camera viewport */}
        <div className="relative flex-1 overflow-hidden bg-black">
          <video ref={videoRef} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

          {/* Left Hand Gesture Guide */}
          {showGuide ? (
            <div className="pointer-events-none absolute top-3 left-3 hidden w-44 rounded-xl border border-white/15 bg-black/65 p-2.5 text-[10px] text-slate-200 backdrop-blur-md sm:block">
              <div className="mb-1.5 border-b border-white/10 pb-1 font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-400">
                Mão Esquerda
              </div>
              {instrumentMode === 'drums' ? (
                <ul className="space-y-1 text-slate-300">
                  <li>🥁 <b>Baqueta Esq.</b> → Crash / Snare</li>
                  <li>✊ <b>Punho</b> → Livre</li>
                  <li>✌️ <b>Sinal "V"</b> → Menu AR</li>
                </ul>
              ) : (
                <ul className="space-y-1 text-slate-300">
                  <li>🤏 <b>Pinça 2 mãos</b> → Criar corda</li>
                  <li>☝️ <b>Indicador</b> → Tocar corda</li>
                  <li>✋ <b>Palma aberta</b> → Abafar</li>
                  <li>✊ <b>Punho (0.9s)</b> → Apagar</li>
                  <li>✌️ <b>Sinal "V"</b> → Menu AR</li>
                </ul>
              )}
            </div>
          ) : null}

          {/* Right Hand Gesture Guide */}
          {showGuide ? (
            <div className="pointer-events-none absolute top-28 right-3 hidden w-40 rounded-xl border border-white/15 bg-black/65 p-2.5 text-[10px] text-slate-200 backdrop-blur-md sm:block">
              <div className="mb-1.5 border-b border-white/10 pb-1 font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-400">
                Mão Direita
              </div>
              {instrumentMode === 'drums' ? (
                <ul className="space-y-1 text-slate-300">
                  <li>🥁 <b>Baqueta Dir.</b> → HH / Tom / Kick</li>
                  <li>⚡ <b>Velocidade</b> → Dinâmica</li>
                </ul>
              ) : (
                <ul className="space-y-1 text-slate-300">
                  <li>⚡ <b>Velocidade</b> → Volume/Brilho</li>
                  <li>📏 <b>Comprimento</b> → Nota</li>
                  <li>🎹 <b>Modo</b> → {instrumentMode}</li>
                </ul>
              )}
            </div>
          ) : null}

          {/* Clickable AND gesture-selectable AR Menu with draggable Volume bar */}
          {menuOpen ? (
            <div className="pointer-events-auto absolute inset-x-0 top-[16%] mx-auto w-[58%] max-w-lg space-y-3">
              <div className="grid grid-cols-2 gap-3">
                {menuCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={card.action}
                    className="flex min-h-[70px] cursor-pointer flex-col items-center justify-center rounded-xl border border-white/25 bg-black/80 p-2 text-center backdrop-blur-md transition hover:scale-[1.03]"
                    style={{ boxShadow: `0 0 18px ${card.accent}35` }}
                  >
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-300">
                      {card.label}
                    </span>
                    <span className="mt-1 font-display text-base font-bold" style={{ color: card.accent }}>
                      {card.value}
                    </span>
                  </button>
                ))}
              </div>

              {/* Draggable Volume Progress Bar (0% -> 100%) */}
              <div className="rounded-xl border border-amber-400/35 bg-black/80 px-4 py-3 backdrop-blur-md">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-semibold uppercase tracking-wider text-amber-200">
                    Volume (arraste com dedo ou mouse)
                  </span>
                  <span className="font-mono-tech font-bold text-amber-300">
                    {Math.round(masterVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={masterVolume}
                  style={{ '--slider-accent': '#ffbe0b' } as React.CSSProperties}
                  onChange={(e) =>
                    useStudioStore.getState().updateMaster({ volume: Number(e.target.value) })
                  }
                  className="studio-slider h-3"
                />
              </div>
            </div>
          ) : null}

          {phase === 'loading-model' && !error ? (
            <div className="pointer-events-none absolute bottom-16 left-3 rounded-full border border-cyan-400/40 bg-black/75 px-3 py-1 font-mono-tech text-[11px] text-cyan-200 backdrop-blur-sm">
              Carregando tracking de mãos...
            </div>
          ) : null}

          {error ? (
            <div className="absolute inset-x-4 bottom-16 rounded-xl border border-rose-400/40 bg-black/85 p-3 text-center backdrop-blur-sm sm:inset-x-auto sm:left-4 sm:max-w-md sm:text-left">
              <p className="text-xs font-semibold text-rose-300">{error}</p>
            </div>
          ) : null}

          {/* Compact live tracking HUD */}
          <div className="pointer-events-none absolute right-3 bottom-14 hidden w-56 rounded-lg border border-white/15 bg-black/75 p-2 font-mono-tech text-[9.5px] leading-relaxed text-slate-200 backdrop-blur-sm md:block">
            <div className="mb-1 flex items-center justify-between border-b border-white/10 pb-0.5 text-white">
              <span>live tracking</span>
              <span className="text-emerald-300">{hudState.fps} fps</span>
            </div>
            <div className="mb-0.5 text-slate-300">
              hands {hudState.hands} · pts {hudState.points}
            </div>
            <div className="space-y-0.5 text-[9px] text-slate-400">
              {hudState.logs.map((line, i) => (
                <div key={i} className="truncate">{line}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function drawHorizontalVuMeter(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  freqData: Uint8Array<ArrayBuffer>,
): void {
  const bars = 8;
  const barW = 48;
  const barH = 5;
  const gap = 3;
  const x = viewW - barW - 14;
  const y0 = 14;
  const step = Math.max(1, Math.floor(freqData.length / bars));

  ctx.save();
  for (let i = 0; i < bars; i++) {
    const val = freqData.length > 0 ? freqData[i * step] / 255 : 0;
    const y = y0 + (bars - 1 - i) * (barH + gap);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(x, y, barW, barH);
    const activeW = Math.max(val > 0.04 ? 4 : 0, val * barW);
    ctx.fillStyle = i >= 6 ? '#ffbe0b' : i >= 3 ? '#00e5ff' : '#c84bff';
    ctx.fillRect(x, y, activeW, barH);
  }
  ctx.restore();
}

function drawArOscilloscope(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeData: Float32Array<ArrayBuffer>,
): void {
  if (timeData.length === 0) return;
  const baseY = h - 28;
  const step = 4;
  const slice = w / (timeData.length - 1);
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < timeData.length; i += step) {
    const x = i * slice;
    const y = baseY + timeData[i] * 38;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#c84bff';
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.85;
  ctx.stroke();
  ctx.restore();
}

function drawArString(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  noteLabel: string,
  energy: number,
  phase: number,
  thickness: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const amp = energy * 18 * Math.sin(phase);

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(midX + nx * amp, midY + ny * amp, x2, y2);
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness * 2.6 + energy * 4;
  ctx.globalAlpha = 0.25 + energy * 0.2;
  trace();
  ctx.stroke();

  ctx.lineWidth = thickness;
  ctx.globalAlpha = 0.92;
  trace();
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, thickness * 0.36);
  ctx.globalAlpha = 0.95;
  trace();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1 - nx * 8, y1 - ny * 8);
  ctx.lineTo(x1 + nx * 8, y1 + ny * 8);
  ctx.moveTo(x2 - nx * 8, y2 - ny * 8);
  ctx.lineTo(x2 + nx * 8, y2 + ny * 8);
  ctx.stroke();

  ctx.font = '700 13px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(noteLabel, midX + nx * (amp + 14), midY + ny * (amp + 14));
  ctx.restore();
}
