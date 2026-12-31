import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GestureSynthEngine,
  KEY_ROOTS,
  computeObjectCoverTransform,
  type ChordDisplayParts,
  type ChordNotation,
  type ChordStyle,
  type GestureSynthMode,
  type ScaleQuality,
} from '@sounde/ar-engine';
import { sharedAudioEngine, sharedWavRecorder } from '@sounde/audio-engine';
import { Circle, Download, Eye, EyeOff, Hand, Keyboard, Sparkles, Square } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ArPageShell } from '@/features/ar/components/ArPageShell';
import { DualHandVirtualMenu } from '@/features/ar/components/DualHandVirtualMenu';
import { HandPoseIcon, type HandPoseType } from '@/features/ar/components/HandPoseIcon';
import { QwertySynthGuide } from '@/features/ar/components/QwertySynthGuide';
import { useHandTracking } from '@/features/ar/hooks/useHandTracking';
import {
  drawHandSkeletonAndCursor,
  drawHorizontalVuMeter,
  drawMinimalHandDots,
} from '@/features/ar/renderers/arCanvasHelpers';
import { drawDepthWaveform } from '@/features/ar/renderers/depthWaveform';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

type ActiveUiMode = GestureSynthMode | 'keyboard';

interface LocalRecording {
  id: string;
  label: string;
  durationSec: number;
  url: string;
}

const MAX_RECORD_SEC = 120;

const LEFT_POSE_GUIDE: Array<{ deg: number; pose: HandPoseType; label: string; sub: string; color: string }> = [
  { deg: -1, pose: 'fist', label: '0', sub: 'Mudo', color: '#94a3b8' },
  { deg: 0, pose: 'one', label: 'I', sub: 'Tônica', color: '#00e5ff' },
  { deg: 1, pose: 'two', label: 'II', sub: '2º grau', color: '#ff4da6' },
  { deg: 2, pose: 'three', label: 'III', sub: '3º grau', color: '#b84dff' },
  { deg: 3, pose: 'four', label: 'IV', sub: '4º grau', color: '#ffbe0b' },
  { deg: 4, pose: 'open', label: 'V', sub: '5º grau', color: '#00f59b' },
  { deg: 5, pose: 'rock', label: 'VI', sub: '🤘', color: '#ff3b5c' },
  { deg: 6, pose: 'ily', label: 'VII', sub: '🤟', color: '#4d7cff' },
];

const RIGHT_POSE_GUIDE: Array<{ style?: ChordStyle; pose: HandPoseType; label: string; sub: string; color: string }> = [
  { style: 'triad', pose: 'one', label: '1', sub: 'Tríade', color: '#00e5ff' },
  { style: 'major1stInv', pose: 'two', label: '2', sub: '1ª Inv', color: '#c84bff' },
  { style: '7th', pose: 'three', label: '3', sub: '7ª', color: '#ffbe0b' },
  { style: '9th', pose: 'four', label: '4+', sub: '9ª', color: '#00f59b' },
  { pose: 'thumb', label: '👍', sub: '8vb', color: '#ff4da6' },
  { pose: 'tilt', label: 'Tilt', sub: 'Filtro', color: '#4d7cff' },
];

export function ArChordsPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef(new GestureSynthEngine());
  const arpTimersRef = useRef<number[]>([]);
  const lastThereminTickRef = useRef(0);
  const lerpColorRef = useRef({ r: 0, g: 229, b: 255 });
  const liveHudRef = useRef({
    handsPresent: false,
    muted: false,
    degreeIndex: 0,
    lineCount: 3,
    rightTilt: 0,
  });

  const [uiMode, setUiMode] = useState<ActiveUiMode>('gesture');
  const [keyIdx, setKeyIdx] = useState(0); // C
  const [quality, setQuality] = useState<ScaleQuality>('major');
  const [chordStyle, setChordStyle] = useState<ChordStyle>('triad');
  const [notation, setNotation] = useState<ChordNotation>('standard');
  const [leftTiltMode, setLeftTiltMode] = useState(false);
  const [arpeggiator, setArpeggiator] = useState(false);
  const [autoBass, setAutoBass] = useState(true);
  const [atmosphere, setAtmosphere] = useState(true);
  const [fullSkeleton, setFullSkeleton] = useState(false);
  const [showGuides, setShowGuides] = useState(true);

  const [activeKeyDegree, setActiveKeyDegree] = useState<number | null>(null);
  const [shiftDown, setShiftDown] = useState(false);
  const [liveChord, setLiveChord] = useState<ChordDisplayParts>({
    base: '—',
    ext: '',
    roman: '',
    full: '—',
  });
  const [liveOctaveDown, setLiveOctaveDown] = useState(false);
  const [liveDegree, setLiveDegree] = useState(0);
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveStyle, setLiveStyle] = useState<ChordStyle>('triad');

  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordings, setRecordings] = useState<LocalRecording[]>([]);

  const arpeggiatorRef = useRef(arpeggiator);
  const fullSkeletonRef = useRef(fullSkeleton);
  arpeggiatorRef.current = arpeggiator;
  fullSkeletonRef.current = fullSkeleton;

  const master = useStudioStore((s) => s.master);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  const clearArpTimers = useCallback(() => {
    arpTimersRef.current.forEach((id) => window.clearTimeout(id));
    arpTimersRef.current = [];
  }, []);

  const playChord = useCallback(
    (
      frequencies: number[],
      bassFrequency: number | null,
      volume: number,
      duration = 2.4,
    ) => {
      clearArpTimers();
      const st = useStudioStore.getState();
      sharedAudioEngine.unlockSync(st.master);
      const mode = st.instrumentMode === 'drums' ? 'synth' : st.instrumentMode;

      if (bassFrequency) {
        sharedAudioEngine.playInstrumentNote('synth', 'sub-bass', {
          stringId: 'gs-bass',
          frequency: bassFrequency,
          velocity: 0.72,
          duration: duration * 1.15,
          volume: volume * 0.65,
        });
      }

      if (arpeggiatorRef.current && frequencies.length > 1) {
        frequencies.forEach((freq, i) => {
          const id = window.setTimeout(() => {
            sharedAudioEngine.playInstrumentNote(mode, st.synthStyle, {
              stringId: `gs-arp-${i}`,
              frequency: freq,
              velocity: 0.74,
              duration: duration * 0.85,
              volume: volume * 0.78,
            });
          }, i * 82);
          arpTimersRef.current.push(id);
        });
      } else {
        frequencies.forEach((freq, i) => {
          sharedAudioEngine.playInstrumentNote(mode, st.synthStyle, {
            stringId: `gs-chord-${i}`,
            frequency: freq,
            velocity: 0.68,
            duration,
            volume: volume * 0.68,
          });
        });
      }
    },
    [clearArpTimers],
  );

  // Sync engine configuration
  useEffect(() => {
    if (uiMode !== 'keyboard') engineRef.current.setMode(uiMode);
  }, [uiMode]);
  useEffect(() => { engineRef.current.setKeyIndex(keyIdx); }, [keyIdx]);
  useEffect(() => { engineRef.current.setQuality(quality); }, [quality]);
  useEffect(() => { engineRef.current.setUseLeftTiltForQuality(leftTiltMode); }, [leftTiltMode]);
  useEffect(() => { engineRef.current.setChordStyle(chordStyle); }, [chordStyle]);
  useEffect(() => { engineRef.current.setNotation(notation); }, [notation]);
  useEffect(() => { engineRef.current.setArpeggiator(arpeggiator); }, [arpeggiator]);
  useEffect(() => { engineRef.current.setAutoBass(autoBass); }, [autoBass]);
  useEffect(() => () => clearArpTimers(), [clearArpTimers]);

  // Camera tracking → unified HandFrame pipeline
  const { handsRef, status } = useHandTracking({
    videoRef,
    onHands: (hands, timestampMs) => {
      if (uiMode === 'keyboard') return;
      const result = engineRef.current.processHands(hands, timestampMs);

      liveHudRef.current = {
        handsPresent: hands.length > 0,
        muted: result.muted,
        degreeIndex: result.state.degreeIndex,
        lineCount: result.state.noteCount,
        rightTilt: result.state.rightTilt,
      };

      setLiveChord(result.chordParts);
      setLiveOctaveDown(result.state.octaveDown);
      setLiveDegree(result.state.degreeIndex);
      setLiveMuted(result.muted);
      setLiveStyle(result.state.chordStyle);

      if (!result.active) return;

      if (result.mode === 'theremin') {
        if (timestampMs - lastThereminTickRef.current < 95) return;
        lastThereminTickRef.current = timestampMs;
        updateMaster({ lowpassCutoff: result.state.filterCutoff });
        playChord(result.frequencies, result.bassFrequency, result.state.volume * master.volume, 0.28);
        return;
      }

      if (result.changed) {
        updateMaster({ lowpassCutoff: result.state.filterCutoff });
        playChord(
          result.frequencies,
          result.bassFrequency,
          result.state.volume * master.volume,
          result.mode === 'monopiano' ? 1.6 : 2.8,
        );
      }
    },
  });

  // Keyboard mode emits the EXACT SAME HandFrame into GestureSynthEngine
  const triggerKeyboardDegree = useCallback(
    (deg: number, octDown = false) => {
      const fingerMap: Array<{ count: number; fingers: Array<'thumb' | 'index' | 'middle' | 'ring' | 'pinky'> }> = [
        { count: 1, fingers: ['index'] },
        { count: 2, fingers: ['index', 'middle'] },
        { count: 3, fingers: ['index', 'middle', 'ring'] },
        { count: 4, fingers: ['index', 'middle', 'ring', 'pinky'] },
        { count: 5, fingers: ['thumb', 'index', 'middle', 'ring', 'pinky'] },
        { count: 2, fingers: ['index', 'pinky'] },         // VI 🤘
        { count: 3, fingers: ['index', 'pinky', 'thumb'] }, // VII 🤟
      ];
      const pose = fingerMap[Math.min(6, Math.max(0, deg))];
      const result = engineRef.current.processFrame({
        source: 'keyboard',
        left: {
          fingerCount: pose.count,
          extendedFingers: pose.fingers,
          tiltAngle: quality === 'minor' ? -0.5 : 0.5,
          positionY: 0.5,
          positionX: 0.3,
        },
        right: {
          fingerCount: 1,
          extendedFingers: octDown ? ['index', 'thumb'] : ['index'],
          tiltAngle: 0,
          positionY: 1.1 - master.volume,
          positionX: 0.7,
        },
      });
      setActiveKeyDegree(deg);
      setLiveChord(result.chordParts);
      setLiveOctaveDown(octDown);
      setLiveDegree(deg);
      setLiveMuted(false);
      liveHudRef.current = {
        handsPresent: true,
        muted: false,
        degreeIndex: deg,
        lineCount: result.state.noteCount,
        rightTilt: 0,
      };
      if (result.active) {
        playChord(result.frequencies, result.bassFrequency, master.volume, 2.6);
      }
    },
    [quality, master.volume, playChord],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Shift') { setShiftDown(true); return; }
      if (e.key >= '1' && e.key <= '7') { triggerKeyboardDegree(Number(e.key) - 1, e.shiftKey); return; }
      if (e.key === '[') { setQuality('minor'); return; }
      if (e.key === ']') { setQuality('major'); return; }
      if (e.key === '8') { setChordStyle('triad'); return; }
      if (e.key === '9') { setChordStyle('major1stInv'); return; }
      if (e.key === '0') { setChordStyle('7th'); return; }
      if (e.key === '-') { setChordStyle('9th'); return; }
      if (e.code === 'ArrowUp') {
        e.preventDefault();
        updateMaster({ volume: Math.min(1, Number((master.volume + 0.08).toFixed(2))) });
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        updateMaster({ volume: Math.max(0.05, Number((master.volume - 0.08).toFixed(2))) });
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        updateMaster({ lowpassCutoff: Math.min(18000, master.lowpassCutoff + 1000) });
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        updateMaster({ lowpassCutoff: Math.max(300, master.lowpassCutoff - 1000) });
      } else if (e.code === 'Space') {
        e.preventDefault();
        clearArpTimers();
        sharedAudioEngine.stopAllDrones();
        setActiveKeyDegree(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(false);
      if (e.key >= '1' && e.key <= '7') setActiveKeyDegree(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerKeyboardDegree, master.volume, master.lowpassCutoff, updateMaster, clearArpTimers]);

  // 120s WAV recording
  const stopRecording = useCallback(() => {
    const blob = sharedWavRecorder.stop();
    setRecording(false);
    if (blob) {
      const url = URL.createObjectURL(blob);
      setRecordings((prev) => [
        { id: `rec-${Date.now()}`, label: `${KEY_ROOTS[keyIdx].name} ${uiMode}`, durationSec: recordSec, url },
        ...prev,
      ]);
      toast.success('Gravação salva na galeria local.');
    }
    setRecordSec(0);
  }, [keyIdx, uiMode, recordSec]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      setRecordSec((s) => {
        if (s + 1 >= MAX_RECORD_SEC) {
          stopRecording();
          return 0;
        }
        return s + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording, stopRecording]);

  const toggleRecording = () => {
    if (!recording) {
      sharedAudioEngine.unlockSync(master);
      const ctx = sharedAudioEngine.getAudioContext();
      const tap = sharedAudioEngine.getRecordTapNode();
      if (!ctx || !tap) {
        toast.error('Interaja com a página para ativar o áudio antes de gravar.');
        return;
      }
      sharedWavRecorder.start(ctx, tap);
      setRecordSec(0);
      setRecording(true);
      toast.info('Gravando áudio (máx. 120s)...');
    } else {
      stopRecording();
    }
  };

  // Canvas loop: minimal white dots (like reference videos) + 3-channel depth waveform + VU
  useEffect(() => {
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    let rafId = 0;

    const draw = () => {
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

          if (uiMode !== 'keyboard') {
            const tf = computeObjectCoverTransform(
              video?.videoWidth || 640,
              video?.videoHeight || 480,
              w,
              h,
            );
            if (fullSkeletonRef.current) {
              drawHandSkeletonAndCursor(ctx, handsRef.current, tf, true);
            } else {
              drawMinimalHandDots(ctx, handsRef.current, tf);
            }
          }

          drawHorizontalVuMeter(ctx, w, sharedAudioEngine.getFrequencyData());
          drawDepthWaveform({
            ctx,
            w,
            h,
            timeData: sharedAudioEngine.getTimeDomainData(),
            handsPresent: liveHudRef.current.handsPresent,
            muted: liveHudRef.current.muted,
            degreeIndex: liveHudRef.current.degreeIndex,
            lineCount: liveHudRef.current.lineCount,
            rightTilt: liveHudRef.current.rightTilt,
            lerpColor: lerpColorRef.current,
          });
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [handsRef, uiMode]);

  const cycleKey = () => setKeyIdx((i) => (i + 1) % KEY_ROOTS.length);
  const cycleNotation = () => setNotation((n) => (n === 'standard' ? 'case' : 'standard'));

  return (
    <ArPageShell
      title="Gesture Synth"
      activeMode="acordes"
      delegate={uiMode === 'keyboard' ? null : status.delegate}
      phase={uiMode === 'keyboard' ? 'ready' : status.phase}
      error={uiMode === 'keyboard' ? undefined : status.error}
      extraActions={
        <>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => setShowGuides((g) => !g)}
            aria-label={showGuides ? 'Ocultar guia de gestos' : 'Mostrar guia de gestos'}
            title="Mostrar/ocultar guias laterais"
          >
            {showGuides ? <Eye /> : <EyeOff />}
          </Button>
          <Button
            variant={recording ? 'destructive' : 'outline'}
            size="sm"
            onClick={toggleRecording}
            className="min-w-[68px] font-mono-tech"
          >
            {recording ? <Square className="fill-current" data-icon="inline-start" /> : <Circle data-icon="inline-start" />}
            {recording ? `${recordSec}s` : 'REC'}
          </Button>
        </>
      }
    >
      <video
        ref={videoRef}
        playsInline
        muted
        className={cn(
          'h-full w-full -scale-x-100 object-cover transition-opacity',
          uiMode === 'keyboard' ? 'opacity-15' : 'opacity-100',
        )}
      />

      {atmosphere ? (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at center, transparent 50%, rgba(4,6,14,0.72) 100%), repeating-linear-gradient(to bottom, rgba(255,255,255,0.022) 0px, rgba(255,255,255,0.022) 1px, transparent 2px, transparent 4px)',
          }}
        />
      ) : null}

      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-10 h-full w-full" />

      {/* Centered mode switcher pill bar */}
      <div className="pointer-events-auto absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-white/15 bg-black/75 p-1 backdrop-blur-md">
        {(
          [
            { id: 'gesture', label: 'Gesture', icon: Hand },
            { id: 'theremin', label: 'Theremin', icon: Sparkles },
            { id: 'monopiano', label: 'MonoPiano', icon: Sparkles },
            { id: 'keyboard', label: 'Teclado', icon: Keyboard },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setUiMode(id)}
            className={cn(
              'flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors',
              uiMode === id ? 'bg-primary/20 text-primary' : 'text-slate-400 hover:text-white',
            )}
          >
            <Icon className="size-3" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Desktop Left Hand Visual Guide (matching reference video layout) */}
      {showGuides && uiMode !== 'keyboard' ? (
        <aside className="pointer-events-auto absolute left-3 top-3 z-20 hidden w-36 flex-col gap-1 rounded-2xl border border-white/12 bg-black/68 p-2 backdrop-blur-md lg:flex">
          <div className="mb-1 flex items-center justify-between gap-1 border-b border-white/10 pb-1.5">
            <button
              type="button"
              onClick={cycleKey}
              className="cursor-pointer rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-cyan-200 hover:bg-white/20"
            >
              {KEY_ROOTS[keyIdx].name}
            </button>
            <button
              type="button"
              onClick={cycleNotation}
              title="Alternar notação: Am/Dm vs a/d"
              className="cursor-pointer rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[9.5px] text-amber-200 hover:bg-white/20"
            >
              {notation === 'standard' ? 'Am' : 'a/d'}
            </button>
          </div>
          {LEFT_POSE_GUIDE.map((item) => (
            <HandPoseIcon
              key={item.label}
              pose={item.pose}
              mirror
              compact
              color={item.color}
              label={item.label}
              sublabel={item.sub}
              active={item.deg === -1 ? liveMuted : !liveMuted && liveDegree === item.deg}
            />
          ))}
        </aside>
      ) : null}

      {/* Desktop Right Hand Visual Guide (under top-right VU meter) */}
      {showGuides && uiMode !== 'keyboard' ? (
        <aside className="pointer-events-auto absolute right-3 top-24 z-20 hidden w-36 flex-col gap-1 rounded-2xl border border-white/12 bg-black/68 p-2 backdrop-blur-md lg:flex">
          <div className="border-b border-white/10 pb-1 text-center font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-400">
            Mão Direita
          </div>
          {RIGHT_POSE_GUIDE.map((item) => (
            <HandPoseIcon
              key={item.label}
              pose={item.pose}
              compact
              color={item.color}
              label={item.label}
              sublabel={item.sub}
              active={
                item.style
                  ? liveStyle === item.style
                  : item.pose === 'thumb'
                    ? liveOctaveDown
                    : false
              }
            />
          ))}
        </aside>
      ) : null}

      {/* Centered chord display floating over the 3-channel depth waveform */}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex flex-col items-center lg:bottom-8">
        <div className="flex items-baseline gap-1 font-display">
          <span
            className="text-4xl font-bold drop-shadow-[0_2px_16px_rgba(0,0,0,0.85)] sm:text-5xl"
            style={{ color: liveMuted ? '#94a3b8' : '#ffffff' }}
          >
            {liveChord.base}
          </span>
          {liveChord.ext ? (
            <span className="text-xl font-semibold text-cyan-200 sm:text-2xl">
              {liveChord.ext}
            </span>
          ) : null}
          {liveOctaveDown ? (
            <span className="ml-1 rounded bg-fuchsia-500/30 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-fuchsia-200">
              8vb
            </span>
          ) : null}
        </div>
        {liveChord.roman ? (
          <span className="font-mono-tech text-[11px] text-slate-300/90">
            ({liveChord.roman}) · {KEY_ROOTS[keyIdx].name} {quality === 'minor' ? 'menor' : 'maior'}
          </span>
        ) : null}
      </div>

      {/* Centered interactive QWERTY keyboard in Keyboard mode */}
      {uiMode === 'keyboard' ? (
        <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center p-4 pb-28">
          <QwertySynthGuide
            activeDegree={activeKeyDegree}
            quality={quality}
            chordStyle={chordStyle}
            shiftDown={shiftDown}
            onPressDegree={(deg) => triggerKeyboardDegree(deg, shiftDown)}
            onReleaseDegree={() => setActiveKeyDegree(null)}
            onSetQuality={setQuality}
            onSetChordStyle={setChordStyle}
            onStop={() => {
              clearArpTimers();
              sharedAudioEngine.stopAllDrones();
              setActiveKeyDegree(null);
            }}
          />
        </div>
      ) : null}

      {/* Local recordings mini-list */}
      {recordings.length > 0 ? (
        <div className="pointer-events-auto absolute bottom-20 right-3 z-20 hidden w-48 flex-col gap-1 rounded-xl border border-white/15 bg-black/80 p-2 backdrop-blur-md lg:bottom-4 lg:flex">
          <div className="font-mono-tech text-[9.5px] uppercase tracking-wider text-slate-300">
            Gravações ({recordings.length})
          </div>
          {recordings.slice(0, 3).map((rec) => (
            <div key={rec.id} className="flex items-center justify-between gap-2 text-[10.5px]">
              <span className="truncate text-slate-200">{rec.label}</span>
              <a
                href={rec.url}
                download={`${rec.label.replace(/\s+/g, '-')}.wav`}
                className="flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[9.5px] text-cyan-300 hover:bg-white/20"
              >
                <Download className="size-3" /> {rec.durationSec}s
              </a>
            </div>
          ))}
        </div>
      ) : null}

      {/* Mobile-first collapsible Dual Hand Menu */}
      <div className="lg:hidden">
        <DualHandVirtualMenu
          leftTitle="Mão Esq. (Harmonia)"
          rightTitle="Mão Dir. (Expressão)"
          leftItems={[
            { id: 'key', label: 'Tom (Key)', value: KEY_ROOTS[keyIdx].name, accent: '#00e5ff', onSelect: cycleKey },
            { id: 'notation', label: 'Notação', value: notation === 'standard' ? 'Am/Dm' : 'a/d', accent: '#ffbe0b', onSelect: cycleNotation },
            { id: 'tilt', label: 'Tilt Esq.', value: leftTiltMode ? 'ON' : 'OFF', accent: '#00f59b', active: leftTiltMode, onSelect: () => setLeftTiltMode((v) => !v) },
            { id: 'arp', label: 'Arpeggiator', value: arpeggiator ? 'ON' : 'OFF', accent: '#c84bff', active: arpeggiator, onSelect: () => setArpeggiator((v) => !v) },
          ]}
          rightItems={[
            { id: 'bass', label: 'Auto Bass', value: autoBass ? 'ON' : 'OFF', accent: '#00f59b', active: autoBass, onSelect: () => setAutoBass((v) => !v) },
            { id: 'atmos', label: 'Atmosfera', value: atmosphere ? 'ON' : 'OFF', accent: '#00e5ff', active: atmosphere, onSelect: () => setAtmosphere((v) => !v) },
            { id: 'dots', label: 'Landmarks', value: fullSkeleton ? 'Esqueleto' : 'Pontos', accent: '#ffbe0b', onSelect: () => setFullSkeleton((v) => !v) },
            { id: 'quality', label: 'Escala', value: quality === 'minor' ? 'Menor' : 'Maior', accent: '#ff4da6', onSelect: () => setQuality((q) => (q === 'minor' ? 'major' : 'minor')) },
          ]}
        />
      </div>
    </ArPageShell>
  );
}
