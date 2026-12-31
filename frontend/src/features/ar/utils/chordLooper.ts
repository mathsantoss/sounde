import type { ChordDisplayParts, ChordStyle, ScaleQuality } from '@sounde/ar-engine';

export interface LooperStep {
  id: string;
  atMs: number;
  degreeIndex: number;
  quality: ScaleQuality;
  chordStyle: ChordStyle;
  octaveDown: boolean;
  frequencies: number[];
  bassFrequency: number | null;
  chordParts: ChordDisplayParts;
  volume: number;
  filterCutoff: number;
}

export interface RecordedProgression {
  steps: LooperStep[];
  durationMs: number;
}

/**
 * Pure, React-free chord progression looper helper.
 * Lets musicians record a chord sequence (e.g. F -> E -> Am -> Dm) with
 * natural timing and loop it continuously while singing or playing melody.
 */
export class ChordLooper {
  private recording = false;
  private startMs = 0;
  private steps: LooperStep[] = [];
  private durationMs = 0;

  isRecording(): boolean {
    return this.recording;
  }

  hasLoop(): boolean {
    return this.steps.length > 0 && this.durationMs > 0;
  }

  getSteps(): LooperStep[] {
    return this.steps;
  }

  getDurationMs(): number {
    return this.durationMs;
  }

  startRecording(nowMs: number): void {
    this.recording = true;
    this.startMs = nowMs;
    this.steps = [];
    this.durationMs = 0;
  }

  recordStep(step: Omit<LooperStep, 'id' | 'atMs'>, nowMs: number): void {
    if (!this.recording) return;
    const atMs = Math.max(0, Math.round(nowMs - this.startMs));
    const prev = this.steps[this.steps.length - 1];
    // Avoid recording duplicate identical consecutive chords within 90ms
    if (
      prev &&
      prev.degreeIndex === step.degreeIndex &&
      prev.quality === step.quality &&
      prev.chordStyle === step.chordStyle &&
      prev.octaveDown === step.octaveDown &&
      atMs - prev.atMs < 90
    ) {
      return;
    }
    this.steps.push({
      ...step,
      id: `step-${this.steps.length}-${atMs}`,
      atMs,
    });
  }

  stopRecording(nowMs: number): RecordedProgression | null {
    if (!this.recording) return null;
    this.recording = false;
    if (this.steps.length === 0) {
      this.durationMs = 0;
      return null;
    }
    // Shift so the first chord starts right at 0ms when looping
    const offset = this.steps[0].atMs;
    this.steps = this.steps.map((s) => ({ ...s, atMs: Math.max(0, s.atMs - offset) }));
    const rawDuration = Math.max(800, Math.round(nowMs - this.startMs - offset));
    const minLastBeat = this.steps[this.steps.length - 1].atMs + 900;
    this.durationMs = Math.max(rawDuration, minLastBeat);
    return { steps: this.steps, durationMs: this.durationMs };
  }

  /** Returns the active step for a given elapsed loop time (ms). */
  getStepAt(elapsedMs: number): LooperStep | null {
    if (!this.hasLoop()) return null;
    const pos = ((elapsedMs % this.durationMs) + this.durationMs) % this.durationMs;
    let active = this.steps[0];
    for (const s of this.steps) {
      if (s.atMs <= pos) active = s;
      else break;
    }
    return active;
  }

  clear(): void {
    this.recording = false;
    this.steps = [];
    this.durationMs = 0;
    this.startMs = 0;
  }
}

export interface MultiTrackLayerState {
  id: number;
  label: string;
  color: string;
  muted: boolean;
  steps: LooperStep[];
  durationMs: number;
}

/**
 * 4-layer independent chord/melody looper controller.
 * Allows recording a Warm Pad base on Layer 1, locking it, then layering
 * Rhodes, Glass Chime, or Lead harmonies across Layers 2-4 with per-layer mute.
 */
export class MultiTrackChordLooper {
  private layers: ChordLooper[] = [
    new ChordLooper(),
    new ChordLooper(),
    new ChordLooper(),
    new ChordLooper(),
  ];
  private muted: boolean[] = [false, false, false, false];
  private labels = ['Camada 1', 'Camada 2', 'Camada 3', 'Camada 4'];
  private colors = ['#00e5ff', '#b84dff', '#00f59b', '#ffbe0b'];

  getLayer(index: number): ChordLooper {
    return this.layers[Math.min(3, Math.max(0, index))];
  }

  toggleMute(index: number): boolean {
    const safe = Math.min(3, Math.max(0, index));
    this.muted[safe] = !this.muted[safe];
    return this.muted[safe];
  }

  isMuted(index: number): boolean {
    return this.muted[Math.min(3, Math.max(0, index))] ?? false;
  }

  clearLayer(index: number): void {
    const safe = Math.min(3, Math.max(0, index));
    this.layers[safe].clear();
    this.muted[safe] = false;
  }

  clearAll(): void {
    this.layers.forEach((l) => l.clear());
    this.muted = [false, false, false, false];
  }

  getSnapshot(): MultiTrackLayerState[] {
    return this.layers.map((layer, idx) => ({
      id: idx,
      label: this.labels[idx],
      color: this.colors[idx],
      muted: this.muted[idx],
      steps: layer.getSteps(),
      durationMs: layer.getDurationMs(),
    }));
  }
}
