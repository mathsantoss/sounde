import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HandLandmarkSmoother } from './oneEuroFilter';
import { PinchStateMachine, isOpenPalm, landmarkDistance } from './pinchStateMachine';

// Match the installed @mediapipe/tasks-vision version to avoid WASM/JS mismatch
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export interface TrackingHandSnapshot {
  landmarks: Array<{ x: number; y: number; z: number }>;
  pinching: boolean;
  justPinched: boolean;
  justReleased: boolean;
  openPalm: boolean;
  indexTip: { x: number; y: number };
  wristY: number;
}

export interface TrackingStatus {
  phase: 'idle' | 'camera' | 'loading-model' | 'ready' | 'error';
  active: boolean;
  delegate: 'GPU' | 'CPU' | null;
  error?: string;
}

export interface TrackingCallbacks {
  onStatus?: (status: TrackingStatus) => void;
  onStreamReady?: (stream: MediaStream) => void;
  onHands?: (hands: TrackingHandSnapshot[], timestampMs: number) => void;
}

/**
 * Decoupled MediaPipe Hand Landmarker controller.
 * Runs outside ES Module Workers (fixing "ModuleFactory not set."),
 * displays the live webcam stream immediately before WASM finishes loading,
 * throttles inference to ~30 fps for silky 60 fps neon Canvas rendering,
 * and automatically falls back from GPU -> CPU delegate.
 */
export class HandTrackingController {
  private landmarker: HandLandmarker | null = null;
  private activeDelegate: 'GPU' | 'CPU' | null = null;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private rafId: number | null = null;
  private running = false;
  private lastDetectMs = 0;
  private callbacks: TrackingCallbacks;

  private smoothers = [new HandLandmarkSmoother(1.5, 0.06), new HandLandmarkSmoother(1.5, 0.06)];
  private pinches = [new PinchStateMachine(), new PinchStateMachine()];

  constructor(callbacks: TrackingCallbacks = {}) {
    this.callbacks = callbacks;
  }

  async start(): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onStatus?.({
        phase: 'error',
        active: false,
        delegate: null,
        error: 'Seu navegador não suporta acesso à câmera.',
      });
      return;
    }

    this.running = true;
    this.callbacks.onStatus?.({ phase: 'camera', active: false, delegate: null });

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });
    } catch (err) {
      this.running = false;
      this.callbacks.onStatus?.({
        phase: 'error',
        active: false,
        delegate: null,
        error:
          err instanceof Error
            ? `Permissão de câmera recusada ou indisponível: ${err.message}`
            : 'Permissão de câmera recusada.',
      });
      return;
    }

    if (!this.running) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    const video = document.createElement('video');
    video.srcObject = stream;
    video.playsInline = true;
    video.muted = true;
    await video.play();

    this.stream = stream;
    this.video = video;

    // Show live mirrored camera immediately — no black screen while model loads
    this.callbacks.onStreamReady?.(stream);
    this.callbacks.onStatus?.({ phase: 'loading-model', active: false, delegate: null });

    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        this.activeDelegate = 'GPU';
      } catch {
        // Automatic fallback to CPU when WebGL2/GPU delegate is unavailable
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        this.activeDelegate = 'CPU';
      }
    } catch (err) {
      this.callbacks.onStatus?.({
        phase: 'error',
        active: false,
        delegate: null,
        error:
          err instanceof Error
            ? `Falha ao carregar o modelo de tracking: ${err.message}`
            : 'Falha ao carregar o modelo de tracking.',
      });
      return;
    }

    if (!this.running) {
      this.landmarker?.close();
      this.landmarker = null;
      return;
    }

    this.callbacks.onStatus?.({
      phase: 'ready',
      active: true,
      delegate: this.activeDelegate,
    });
    this.pumpFrames();
  }

  private pumpFrames(): void {
    const loop = (now: number) => {
      if (!this.running || !this.video || !this.landmarker) return;

      // Throttle detection to ~30 fps (33 ms) so neon canvas stays smooth at 60 fps
      if (this.video.readyState >= 2 && now - this.lastDetectMs >= 33) {
        this.lastDetectMs = now;
        try {
          const result = this.landmarker.detectForVideo(this.video, now);
          const rawHands = result.landmarks ?? [];
          const snapshots: TrackingHandSnapshot[] = rawHands.slice(0, 2).map((raw, i) => {
            const smoothed = this.smoothers[i].smooth(raw, now);
            const thumbTip = smoothed[4];
            const indexTip = smoothed[8];
            const dist = landmarkDistance(thumbTip, indexTip);
            const p = this.pinches[i].update(dist, now);
            return {
              landmarks: smoothed,
              pinching: p.pinching,
              justPinched: p.justPinched,
              justReleased: p.justReleased,
              openPalm: isOpenPalm(smoothed),
              indexTip: { x: indexTip.x, y: indexTip.y },
              wristY: smoothed[0]?.y ?? 0.5,
            };
          });
          this.callbacks.onHands?.(snapshots, now);
        } catch {
          // ignore transient frame errors
        }
      }

      this.rafId = requestAnimationFrame(loop);
    };

    this.rafId = requestAnimationFrame(loop);
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.video = null;
    this.activeDelegate = null;
    this.smoothers.forEach((s) => s.reset());
    this.pinches.forEach((p) => p.reset());
    this.callbacks.onHands?.([], performance.now());
    this.callbacks.onStatus?.({ phase: 'idle', active: false, delegate: null });
  }
}
