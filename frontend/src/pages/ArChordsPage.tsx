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
import {
  GESTURE_TIMBRE_OPTIONS,
  sharedAudioEngine,
  sharedWavRecorder,
  type GestureTimbre,
} from '@sounde/audio-engine';
import {
  Circle,
  Download,
  Eye,
  EyeOff,
  Hand,
  Keyboard,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  Square,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ArPageShell } from '@/features/ar/components/ArPageShell';
import { AudioBoostControl } from '@/features/ar/components/AudioBoostControl';
import { ChordLooperBar } from '@/features/ar/components/ChordLooperBar';
import { DraggablePanel } from '@/features/ar/components/DraggablePanel';
import { DualHandVirtualMenu } from '@/features/ar/components/DualHandVirtualMenu';
import { GestureGuidePanel } from '@/features/ar/components/GestureGuidePanel';
import { HandPoseIcon, type HandPoseType } from '@/features/ar/components/HandPoseIcon';
import { QwertySynthGuide } from '@/features/ar/components/QwertySynthGuide';
import { useHandTracking } from '@/features/ar/hooks/useHandTracking';
import {
  drawHandSkeletonAndCursor,
  drawHandToWaveConnections,
  drawHorizontalVuMeter,
  drawMinimalHandDots,
} from '@/features/ar/renderers/arCanvasHelpers';
import { DEGREE_HEX, drawDepthWaveform } from '@/features/ar/renderers/depthWaveform';
import { MultiTrackChordLooper, type LooperStep, type MultiTrackLayerState } from '@/features/ar/utils/chordLooper';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

type ActiveUiMode = GestureSynthMode | 'keyboard';
type PlaybackBehavior = 'continuous' | 'plucked';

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
  const multiLooperRef = useRef(new MultiTrackChordLooper());
  const looperRef = useRef(multiLooperRef.current.getLayer(0));
  const [activeLayerIdx, setActiveLayerIdx] = useState(0);
  const [layersSnap, setLayersSnap] = useState<MultiTrackLayerState[]>(() =>
    multiLooperRef.current.getSnapshot(),
  );
  const arpTimersRef = useRef<number[]>([]);
  const lastThereminTickRef = useRef(0);
  const lerpColorRef = useRef({ r: 0, g: 229, b: 255 });
  const wavePhaseRef = useRef(0);
  const loopStartMsRef = useRef(0);
  const lastLoopStepIdRef = useRef<string | null>(null);
  const liveHudRef = useRef({
    handsPresent: false,
    muted: false,
    degreeIndex: 0,
    lineCount: 3,
    rightTilt: 0,
  });
  const lastHudKeyRef = useRef('');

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

  // New user-configurable gesture synth options
  const [showSettings, setShowSettings] = useState(false);
  const [playbackBehavior, setPlaybackBehavior] = useState<PlaybackBehavior>('continuous');
  const [timbre, setTimbre] = useState<GestureTimbre>('warm-pad');
  const [holdLatch, setHoldLatch] = useState(false);
  const [showWaveform, setShowWaveform] = useState(true);
  const [colorizeChord, setColorizeChord] = useState(true);
  const [showHandRays, setShowHandRays] = useState(true);
  // Synthesis & micro-expression toggles (all user-configurable)
  const [voiceLeading, setVoiceLeading] = useState(true);
  const [humanStrum, setHumanStrum] = useState(true);
  const [organicTexture, setOrganicTexture] = useState(false);
  const [tiltCrossfade, setTiltCrossfade] = useState(false);
  const [secondaryTimbre, setSecondaryTimbre] = useState<GestureTimbre>('choir-pad');
  const [yDynamics, setYDynamics] = useState(true);
  const [xInversions, setXInversions] = useState(false);
  const [pinchVibrato, setPinchVibrato] = useState(true);
  const [velocityTracking, setVelocityTracking] = useState(true);
  const [modalBorrowing, setModalBorrowing] = useState(false);
  const [looperEnabled, setLooperEnabled] = useState(false);
  const [loopRecording, setLoopRecording] = useState(false);
  const [loopPlaying, setLoopPlaying] = useState(false);
  const [loopSteps, setLoopSteps] = useState<LooperStep[]>([]);
  const [loopDurationMs, setLoopDurationMs] = useState(0);
  const [loopProgress, setLoopProgress] = useState(0);
  const [activeLoopStepId, setActiveLoopStepId] = useState<string | null>(null);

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
  const playbackBehaviorRef = useRef(playbackBehavior);
  const timbreRef = useRef(timbre);
  const holdLatchRef = useRef(holdLatch);
  const showWaveformRef = useRef(showWaveform);
  const showHandRaysRef = useRef(showHandRays);
  const humanStrumRef = useRef(humanStrum);
  const organicTextureRef = useRef(organicTexture);
  const tiltCrossfadeRef = useRef(tiltCrossfade);
  const secondaryTimbreRef = useRef(secondaryTimbre);
  const activeColorRef = useRef('#00e5ff');
  const looperEnabledRef = useRef(looperEnabled);
  const loopPlayingRef = useRef(loopPlaying);

  arpeggiatorRef.current = arpeggiator;
  fullSkeletonRef.current = fullSkeleton;
  playbackBehaviorRef.current = playbackBehavior;
  timbreRef.current = timbre;
  holdLatchRef.current = holdLatch;
  showWaveformRef.current = showWaveform;
  showHandRaysRef.current = showHandRays;
  humanStrumRef.current = humanStrum;
  organicTextureRef.current = organicTexture;
  tiltCrossfadeRef.current = tiltCrossfade;
  secondaryTimbreRef.current = secondaryTimbre;
  looperEnabledRef.current = looperEnabled;
  loopPlayingRef.current = loopPlaying;

  const master = useStudioStore((s) => s.master);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  const clearArpTimers = useCallback(() => {
    arpTimersRef.current.forEach((id) => window.clearTimeout(id));
    arpTimersRef.current = [];
  }, []);

  const triggerChordSound = useCallback(
    (
      frequencies: number[],
      bassFrequency: number | null,
      volume: number,
      filterCutoff: number,
      duration = 2.4,
    ) => {
      clearArpTimers();
      const st = useStudioStore.getState();
      sharedAudioEngine.unlockSync(st.master);

      if (playbackBehaviorRef.current === 'continuous' && !arpeggiatorRef.current) {
        const tiltNorm = Math.max(0, Math.min(1, Math.abs(liveHudRef.current.rightTilt)));
        sharedAudioEngine.setSustainedChord({
          frequencies,
          bassFrequency,
          timbre: timbreRef.current,
          volume: Math.max(0.05, Math.min(1, volume)),
          filterCutoff,
          strumMs: humanStrumRef.current ? 24 : 0,
          organicTexture: organicTextureRef.current,
          secondaryTimbre: tiltCrossfadeRef.current ? secondaryTimbreRef.current : undefined,
          timbreBlend: tiltCrossfadeRef.current ? tiltNorm : 0,
        });
        return;
      }

      // Plucked / pulsed mode (or Arpeggiator) uses global instrument rack
      sharedAudioEngine.releaseSustainedChord(0.18);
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

  const stopAllSound = useCallback(() => {
    clearArpTimers();
    sharedAudioEngine.releaseSustainedChord(0.18);
    sharedAudioEngine.stopAllDrones();
  }, [clearArpTimers]);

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
  useEffect(() => {
    engineRef.current.setExpressionConfig({
      yDynamicsBrightness: yDynamics,
      xInversions,
      pinchVibrato,
      velocityTracking,
      voiceLeading,
      modalBorrowing,
    });
  }, [yDynamics, xInversions, pinchVibrato, velocityTracking, voiceLeading, modalBorrowing]);
  useEffect(() => () => {
    clearArpTimers();
    sharedAudioEngine.releaseSustainedChord(0.14);
  }, [clearArpTimers]);

  // Release sustained voices when switching to plucked mode or disabling hold
  useEffect(() => {
    if (playbackBehavior === 'plucked') {
      sharedAudioEngine.releaseSustainedChord(0.2);
    }
  }, [playbackBehavior]);

  // Optional Chord Progression Looper playback engine
  useEffect(() => {
    if (!loopPlaying || !looperRef.current.hasLoop()) return;
    loopStartMsRef.current = performance.now();
    lastLoopStepIdRef.current = null;
    const id = window.setInterval(() => {
      const looper = looperRef.current;
      if (!looper.hasLoop()) {
        setLoopPlaying(false);
        return;
      }
      const elapsed = performance.now() - loopStartMsRef.current;
      const dur = looper.getDurationMs();
      setLoopProgress((elapsed % dur) / dur);
      const step = looper.getStepAt(elapsed);
      if (step && step.id !== lastLoopStepIdRef.current) {
        lastLoopStepIdRef.current = step.id;
        setActiveLoopStepId(step.id);
        setLiveChord(step.chordParts);
        setLiveDegree(step.degreeIndex);
        setLiveOctaveDown(step.octaveDown);
        setLiveMuted(false);
        setLiveStyle(step.chordStyle);
        liveHudRef.current = {
          handsPresent: true,
          muted: false,
          degreeIndex: step.degreeIndex,
          lineCount: step.frequencies.length,
          rightTilt: 0,
        };
        const st = useStudioStore.getState();
        triggerChordSound(
          step.frequencies,
          step.bassFrequency,
          step.volume * st.master.volume,
          step.filterCutoff,
          2.2,
        );
      }
    }, 40);
    return () => window.clearInterval(id);
  }, [loopPlaying, triggerChordSound]);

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

      // Performance guard: only trigger React re-renders when displayed chord state changes
      const hudKey = `${result.chordParts.full}|${result.state.octaveDown}|${result.state.degreeIndex}|${result.muted}|${result.state.chordStyle}`;
      if (hudKey !== lastHudKeyRef.current) {
        lastHudKeyRef.current = hudKey;
        setLiveChord(result.chordParts);
        setLiveOctaveDown(result.state.octaveDown);
        setLiveDegree(result.state.degreeIndex);
        setLiveMuted(result.muted);
        setLiveStyle(result.state.chordStyle);
      }

      if (!result.active) {
        if (
          playbackBehaviorRef.current === 'continuous' &&
          !holdLatchRef.current &&
          !loopPlayingRef.current
        ) {
          sharedAudioEngine.releaseSustainedChord(0.42);
        }
        return;
      }

      if (result.mode === 'theremin') {
        if (timestampMs - lastThereminTickRef.current < 95) return;
        lastThereminTickRef.current = timestampMs;
        updateMaster({ lowpassCutoff: result.state.filterCutoff });
        triggerChordSound(
          result.frequencies,
          result.bassFrequency,
          result.state.volume * master.volume,
          result.state.filterCutoff,
          0.28,
        );
        return;
      }

      if (result.changed) {
        triggerChordSound(
          result.frequencies,
          result.bassFrequency,
          result.state.volume * master.volume,
          result.state.filterCutoff,
          result.mode === 'monopiano' ? 1.6 : 2.8,
        );
        if (looperEnabledRef.current && looperRef.current.isRecording()) {
          looperRef.current.recordStep(
            {
              degreeIndex: result.state.degreeIndex,
              quality: result.state.quality,
              chordStyle: result.state.chordStyle,
              octaveDown: result.state.octaveDown,
              frequencies: result.frequencies,
              bassFrequency: result.bassFrequency,
              chordParts: result.chordParts,
              volume: result.state.volume,
              filterCutoff: result.state.filterCutoff,
            },
            timestampMs,
          );
          setLoopSteps([...looperRef.current.getSteps()]);
        }
      } else if (playbackBehaviorRef.current === 'continuous' && !arpeggiatorRef.current) {
        // Real-time 60fps volume, filter & vibrato modulation while holding the chord
        sharedAudioEngine.modulateSustainedChord(
          result.state.volume * master.volume,
          result.state.filterCutoff,
          result.state.vibratoDepth,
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
        triggerChordSound(
          result.frequencies,
          result.bassFrequency,
          master.volume,
          master.lowpassCutoff,
          2.6,
        );
        if (looperEnabledRef.current && looperRef.current.isRecording()) {
          looperRef.current.recordStep(
            {
              degreeIndex: deg,
              quality,
              chordStyle: result.state.chordStyle,
              octaveDown: octDown,
              frequencies: result.frequencies,
              bassFrequency: result.bassFrequency,
              chordParts: result.chordParts,
              volume: 0.9,
              filterCutoff: master.lowpassCutoff,
            },
            performance.now(),
          );
          setLoopSteps([...looperRef.current.getSteps()]);
        }
      }
    },
    [quality, master.volume, master.lowpassCutoff, triggerChordSound],
  );

  const releaseKeyboardDegree = useCallback(() => {
    setActiveKeyDegree(null);
    if (
      playbackBehaviorRef.current === 'continuous' &&
      !holdLatchRef.current &&
      !loopPlayingRef.current
    ) {
      sharedAudioEngine.releaseSustainedChord(0.38);
    }
  }, []);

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
        setLoopPlaying(false);
        stopAllSound();
        setActiveKeyDegree(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftDown(false);
      if (e.key >= '1' && e.key <= '7') releaseKeyboardDegree();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    triggerKeyboardDegree,
    releaseKeyboardDegree,
    master.volume,
    master.lowpassCutoff,
    updateMaster,
    stopAllSound,
  ]);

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

    // Live-modulate sustained chord when master sliders/keys change
  useEffect(() => {
    if (playbackBehavior === 'continuous' && !arpeggiator) {
      sharedAudioEngine.modulateSustainedChord(master.volume, master.lowpassCutoff);
    }
  }, [master.volume, master.lowpassCutoff, playbackBehavior, arpeggiator]);

  // Canvas loop: minimal white dots + smooth neon center-split ribbon waveform + VU
  useEffect(() => {
    sharedAudioEngine.unlockSync(useStudioStore.getState().master);
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      wavePhaseRef.current += 0.032;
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
          const waveCenterY = w >= 1024 ? h - 86 : h - 122;
          if (uiMode !== 'keyboard' && showHandRaysRef.current) {
            const tf = computeObjectCoverTransform(
              video?.videoWidth || 640,
              video?.videoHeight || 480,
              w,
              h,
            );
            drawHandToWaveConnections(
              ctx,
              handsRef.current,
              tf,
              waveCenterY,
              activeColorRef.current,
              liveHudRef.current.handsPresent ? 0.72 : 0.2,
            );
          }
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
            phase: wavePhaseRef.current,
            centerY: waveCenterY,
            gapHalfWidth: w >= 640 ? 64 : 48,
            enabled: showWaveformRef.current,
          });
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [handsRef, uiMode]);

  const toggleLoopRecord = () => {
    const now = performance.now();
    if (!loopRecording) {
      setLoopPlaying(false);
      looperRef.current.startRecording(now);
      setLoopSteps([]);
      setLoopDurationMs(0);
      setLoopProgress(0);
      setActiveLoopStepId(null);
      setLoopRecording(true);
      toast.info('Gravando progressão de acordes... Toque os gestos ou teclas.');
    } else {
      const result = looperRef.current.stopRecording(now);
      setLoopRecording(false);
      if (result && result.steps.length > 0) {
        setLoopSteps([...result.steps]);
        setLoopDurationMs(result.durationMs);
        setLoopPlaying(true);
        toast.success(`Loop pronto (${result.steps.length} acordes, ${(result.durationMs / 1000).toFixed(1)}s).`);
      } else {
        toast.warning('Nenhum acorde foi gravado no loop.');
      }
    }
  };

  const toggleLoopPlay = () => {
    if (!looperRef.current.hasLoop()) return;
    if (loopPlaying) {
      setLoopPlaying(false);
      setActiveLoopStepId(null);
      if (!holdLatch) sharedAudioEngine.releaseSustainedChord(0.32);
    } else {
      setLoopRecording(false);
      setLoopPlaying(true);
    }
  };

  const clearLoop = () => {
    looperRef.current.clear();
    setLoopRecording(false);
    setLoopPlaying(false);
    setLoopSteps([]);
    setLoopDurationMs(0);
    setLoopProgress(0);
    setActiveLoopStepId(null);
    if (!holdLatch) sharedAudioEngine.releaseSustainedChord(0.25);
  };

  const activeDegreeColor = liveMuted ? '#94a3b8' : (DEGREE_HEX[Math.min(6, Math.max(0, liveDegree))] ?? '#00e5ff');
  activeColorRef.current = activeDegreeColor;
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
            variant={looperEnabled ? 'secondary' : 'outline'}
            size="icon-sm"
            onClick={() =>
              setLooperEnabled((v) => {
                const next = !v;
                if (next && window.innerWidth < 1024) setShowSettings(false);
                return next;
              })
            }
            aria-label={looperEnabled ? 'Ocultar looper de acordes' : 'Mostrar looper de acordes'}
            title="Looper de progressão de acordes"
          >
            <Repeat />
          </Button>
          <Button
            variant={showSettings ? 'secondary' : 'outline'}
            size="icon-sm"
            onClick={() =>
              setShowSettings((v) => {
                const next = !v;
                if (next && window.innerWidth < 1024) setLooperEnabled(false);
                return next;
              })
            }
            aria-label="Configurações do Gesture Synth"
            title="Configurações (Som contínuo, timbre, wave, hold)"
          >
            <SlidersHorizontal />
          </Button>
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

      {/* Centered mode switcher pill bar (scroll-safe on narrow phones) */}
      <div className="pointer-events-auto absolute left-1/2 top-2 z-30 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-xl border border-white/15 bg-black/78 p-1 backdrop-blur-md lg:top-3">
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

      {/* Draggable Gesture Guide (non-overlapping below mode bar on mobile) */}
      <GestureGuidePanel
        title={`${KEY_ROOTS[keyIdx].name} · Mão Esq.`}
        visible={showGuides && uiMode !== 'keyboard'}
        onClose={() => setShowGuides(false)}
        defaultClassName="left-2 top-14 lg:left-3 lg:top-3"
        className="w-40 sm:w-44"
      >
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
        <div className="flex flex-col gap-0.5">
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
        </div>
      </GestureGuidePanel>

      {/* Draggable Right Hand Guide (desktop) */}
      <GestureGuidePanel
        title="Mão Direita"
        visible={showGuides && uiMode !== 'keyboard'}
        onClose={() => setShowGuides(false)}
        defaultClassName="right-3 top-24"
        className="hidden w-40 sm:w-44 lg:flex"
      >
        <div className="flex flex-col gap-0.5">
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
        </div>
      </GestureGuidePanel>

      {/* Draggable Gesture Synth Settings Popover */}
      {showSettings ? (
        <DraggablePanel
          title="Ajustes do Gesture Synth"
          onClose={() => setShowSettings(false)}
          defaultClassName="right-3 top-14"
        >

          {/* Playback behavior toggle */}
          <div className="flex flex-col gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Comportamento do Som
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/5 p-1">
              {(
                [
                  { id: 'continuous', label: 'Contínuo' },
                  { id: 'plucked', label: 'Pulsado' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPlaybackBehavior(opt.id)}
                  className={cn(
                    'cursor-pointer rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors',
                    playbackBehavior === opt.id
                      ? 'bg-primary/25 text-primary'
                      : 'text-slate-400 hover:text-white',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Continuous Timbre picker */}
          {playbackBehavior === 'continuous' ? (
            <div className="flex flex-col gap-1.5">
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                Timbre Principal (A)
              </span>
              <div className="grid grid-cols-2 gap-1">
                {GESTURE_TIMBRE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTimbre(opt.id)}
                    title={opt.description}
                    className={cn(
                      'cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors',
                      timbre === opt.id
                        ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                  Crossfade Tilt (B)
                </span>
                <select
                  value={secondaryTimbre}
                  onChange={(e) => setSecondaryTimbre(e.target.value as GestureTimbre)}
                  className="rounded border border-white/15 bg-black/70 px-1.5 py-0.5 text-[10.5px] text-white"
                >
                  {GESTURE_TIMBRE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          {/* Scale modes */}
          <div className="flex flex-col gap-1">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
              Modo / Escala
            </span>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'major', label: 'Maior' },
                  { id: 'minor', label: 'Menor' },
                  { id: 'dorian', label: 'Dórico' },
                  { id: 'lydian', label: 'Lídio' },
                  { id: 'harmonicMinor', label: 'Men. Harm.' },
                ] as const
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setQuality(sc.id)}
                  className={cn(
                    'cursor-pointer rounded border px-1.5 py-1 text-[10px] font-medium transition-colors',
                    quality === sc.id
                      ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                  )}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick toggles */}
          <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 studio-scroll">
            {(
              [
                { label: 'Hold / Latch', active: holdLatch, onClick: () => setHoldLatch((v) => !v) },
                { label: 'Auto Bass', active: autoBass, onClick: () => setAutoBass((v) => !v) },
                { label: 'Voice Lead', active: voiceLeading, onClick: () => setVoiceLeading((v) => !v) },
                { label: 'Strum Hum.', active: humanStrum, onClick: () => setHumanStrum((v) => !v) },
                { label: 'Textura Org.', active: organicTexture, onClick: () => setOrganicTexture((v) => !v) },
                { label: 'Crossfade B', active: tiltCrossfade, onClick: () => setTiltCrossfade((v) => !v) },
                { label: 'Dinâmica Y', active: yDynamics, onClick: () => setYDynamics((v) => !v) },
                { label: 'Inversões X', active: xInversions, onClick: () => setXInversions((v) => !v) },
                { label: 'Vibrato', active: pinchVibrato, onClick: () => setPinchVibrato((v) => !v) },
                { label: 'Velocity ΔY', active: velocityTracking, onClick: () => setVelocityTracking((v) => !v) },
                { label: 'Empréstimo', active: modalBorrowing, onClick: () => setModalBorrowing((v) => !v) },
                { label: 'Raios Mão', active: showHandRays, onClick: () => setShowHandRays((v) => !v) },
                { label: 'Arpeggiator', active: arpeggiator, onClick: () => setArpeggiator((v) => !v) },
                { label: 'Waveform', active: showWaveform, onClick: () => setShowWaveform((v) => !v) },
                { label: 'Cifra Color.', active: colorizeChord, onClick: () => setColorizeChord((v) => !v) },
                { label: 'Looper', active: looperEnabled, onClick: () => setLooperEnabled((v) => !v) },
                { label: 'Tilt Esq.', active: leftTiltMode, onClick: () => setLeftTiltMode((v) => !v) },
                { label: 'Atmosfera', active: atmosphere, onClick: () => setAtmosphere((v) => !v) },
                { label: 'Esqueleto', active: fullSkeleton, onClick: () => setFullSkeleton((v) => !v) },
              ] as const
            ).map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={cn(
                  'cursor-pointer rounded-lg border px-2 py-1.5 text-[10.5px] font-medium transition-colors',
                  item.active
                    ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-100'
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white',
                )}
              >
                {item.label}: {item.active ? 'ON' : 'OFF'}
              </button>
            ))}
          </div>
          <AudioBoostControl
            volume={master.volume}
            onChangeVolume={(v) => updateMaster({ volume: v })}
            accent="#00e5ff"
          />
        </DraggablePanel>
      ) : null}

      {/* Optional 4-layer Multi-Track Chord Progression Looper Bar */}
      <ChordLooperBar
        visible={looperEnabled}
        recording={loopRecording}
        playing={loopPlaying}
        durationMs={loopDurationMs}
        progress={loopProgress}
        steps={loopSteps}
        activeStepId={activeLoopStepId}
        activeColor={activeDegreeColor}
        layers={layersSnap}
        activeLayerIdx={activeLayerIdx}
        onSelectLayer={(idx) => {
          setActiveLayerIdx(idx);
          const layer = multiLooperRef.current.getLayer(idx);
          looperRef.current = layer;
          setLoopSteps([...layer.getSteps()]);
          setLoopDurationMs(layer.getDurationMs());
          setLoopRecording(layer.isRecording());
          setLayersSnap(multiLooperRef.current.getSnapshot());
        }}
        onToggleLayerMute={(idx) => {
          multiLooperRef.current.toggleMute(idx);
          setLayersSnap(multiLooperRef.current.getSnapshot());
        }}
        onToggleRecord={() => {
          toggleLoopRecord();
          setLayersSnap(multiLooperRef.current.getSnapshot());
        }}
        onTogglePlay={toggleLoopPlay}
        onClear={() => {
          clearLoop();
          setLayersSnap(multiLooperRef.current.getSnapshot());
        }}
      />

      {/* Centered chord display sitting inside the ribbon waveform gap */}
      <div
        className="pointer-events-none absolute inset-x-0 z-20 flex -translate-y-1/2 flex-col items-center"
        style={{ bottom: '20px' }}
      >
        <div className="flex min-w-[96px] flex-col items-center lg:mb-[30px] mb-[66px]">
          <div className="flex items-baseline gap-0.5 font-display leading-none">
            <span
              className="text-4xl font-bold transition-colors duration-200 sm:text-5xl"
              style={{
                color: colorizeChord ? activeDegreeColor : (liveMuted ? '#94a3b8' : '#ffffff'),
                textShadow: colorizeChord && !liveMuted
                  ? `0 0 22px ${activeDegreeColor}99, 0 2px 14px rgba(0,0,0,0.9)`
                  : '0 2px 16px rgba(0,0,0,0.85)',
              }}
            >
              {liveChord.base}
            </span>
            {liveChord.ext ? (
              <span
                className="text-xl font-semibold transition-colors duration-200 sm:text-2xl"
                style={{
                  color: colorizeChord ? activeDegreeColor : '#a5f3fc',
                  opacity: 0.9,
                  textShadow: '0 2px 12px rgba(0,0,0,0.85)',
                }}
              >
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
            <span
              className="mt-0.5 font-mono-tech text-[11px] font-medium tracking-wider transition-colors duration-200"
              style={{
                color: colorizeChord && !liveMuted ? activeDegreeColor : 'rgba(203,213,225,0.9)',
                opacity: 0.82,
                textShadow: '0 1px 10px rgba(0,0,0,0.9)',
              }}
            >
              {liveChord.roman}
            </span>
          ) : null}
        </div>
      </div>

      {/* Centered interactive QWERTY keyboard in Keyboard mode */}
      {uiMode === 'keyboard' ? (
        <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center p-4 pb-28">
          <QwertySynthGuide
            activeDegree={activeKeyDegree}
            quality={quality}
            chordStyle={chordStyle}
            shiftDown={shiftDown}
            holdLatch={holdLatch}
            onToggleHold={() => setHoldLatch((v) => !v)}
            onPressDegree={(deg) => triggerKeyboardDegree(deg, shiftDown)}
            onReleaseDegree={releaseKeyboardDegree}
            onSetQuality={setQuality}
            onSetChordStyle={setChordStyle}
            onStop={() => {
              setLoopPlaying(false);
              stopAllSound();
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
            { id: 'mode', label: 'Som', value: playbackBehavior === 'continuous' ? 'Contínuo' : 'Pulsado', accent: '#00e5ff', active: playbackBehavior === 'continuous', onSelect: () => setPlaybackBehavior((m) => (m === 'continuous' ? 'plucked' : 'continuous')) },
            { id: 'hold', label: 'Hold', value: holdLatch ? 'ON' : 'OFF', accent: '#c84bff', active: holdLatch, onSelect: () => setHoldLatch((v) => !v) },
            { id: 'looper', label: 'Looper', value: looperEnabled ? 'ON' : 'OFF', accent: '#ffbe0b', active: looperEnabled, onSelect: () => setLooperEnabled((v) => !v) },
            { id: 'quality', label: 'Escala', value: quality === 'minor' ? 'Menor' : 'Maior', accent: '#ff4da6', onSelect: () => setQuality((q) => (q === 'minor' ? 'major' : 'minor')) },
          ]}
        />
      </div>
    </ArPageShell>
  );
}
