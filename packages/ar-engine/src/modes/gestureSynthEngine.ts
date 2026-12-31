import { frequencyToNeonHex, frequencyToNoteInfo } from '@sounde/shared';
import type { FingerName, TrackingHandSnapshot } from '../HandTrackingController.js';
import {
  KEY_NOTE_NAMES,
  KEY_ROOTS,
  KEY_SEMITONES,
  ROMAN_DEGREES,
  ROMAN_MINOR_DEGREES,
  SCALE_INTERVAL_MAP,
  SCALE_MAJOR_DEGREES,
  applyVoiceLeading,
  chordNoteCount,
  type ChordStyle,
  type ScaleQuality,
} from '../music/chordTheory.js';

export {
  KEY_ROOTS,
  ROMAN_DEGREES,
  applyVoiceLeading,
  chordNoteCount,
  type ChordStyle,
  type ScaleQuality,
};

export type GestureSynthMode = 'gesture' | 'theremin' | 'monopiano';
export type ChordNotation = 'standard' | 'case';
export type InputSource = 'camera' | 'keyboard';

export interface GestureExpressionConfig {
  yDynamicsBrightness: boolean;
  xInversions: boolean;
  pinchVibrato: boolean;
  velocityTracking: boolean;
  voiceLeading: boolean;
  modalBorrowing: boolean;
}

export const DEFAULT_EXPRESSION_CONFIG: GestureExpressionConfig = {
  yDynamicsBrightness: true,
  xInversions: false,
  pinchVibrato: true,
  velocityTracking: true,
  voiceLeading: true,
  modalBorrowing: false,
};

export interface HandFrameHand {
  fingerCount: number;
  extendedFingers: FingerName[];
  tiltAngle: number;
  positionY: number;
  positionX: number;
}

/** Unified frame payload produced by BOTH CameraSource and KeyboardSource. */
export interface HandFrame {
  left: HandFrameHand | null;
  right: HandFrameHand | null;
  source: InputSource;
}

export interface GestureSynthState {
  keyRootHz: number;
  keyName: string;
  quality: ScaleQuality;
  chordStyle: ChordStyle;
  octaveDown: boolean;
  degreeIndex: number; // 0..6 (I..VII)
  degreeLabel: string;
  volume: number; // 0..1
  filterCutoff: number; // 300..18000 Hz
  arpeggiator: boolean;
  autoBass: boolean;
  rightTilt: number;
  noteCount: number;
  vibratoDepth: number; // 0..1
  attackVelocity: number; // 0.25..1
  attackSec: number; // 0.025..0.24
  strumDirection: 'up' | 'down';
}

export interface ChordDisplayParts {
  base: string;
  ext: string;
  roman: string;
  full: string;
}

export interface GestureSynthFrameResult {
  changed: boolean;
  active: boolean;
  muted: boolean;
  mode: GestureSynthMode;
  state: GestureSynthState;
  frequencies: number[];
  bassFrequency: number | null;
  noteLabel: string;
  chordParts: ChordDisplayParts;
  subLabel: string;
  color: string;
  thereminFreq?: number;
  thereminVol?: number;
}

const FINGER_TO_DEGREE: Record<number, number> = {
  0: 0,
  1: 0,
  2: 1,
  3: 2,
  4: 3,
  5: 4,
};

const HOLD_MS = 85;
const PRESENCE_FRAMES = 3;

export function snapshotsToHandFrame(hands: TrackingHandSnapshot[]): HandFrame {
  let left: HandFrameHand | null = null;
  let right: HandFrameHand | null = null;
  for (const h of hands) {
    const mapped: HandFrameHand = {
      fingerCount: h.fingerCount,
      extendedFingers: h.extendedFingers,
      tiltAngle: h.tiltAngle,
      positionY: h.wristY,
      positionX: h.indexTip.x,
    };
    if (h.handedness === 'Left' && !left) left = mapped;
    else if (h.handedness === 'Right' && !right) right = mapped;
    else if (!left) left = mapped;
    else if (!right) right = mapped;
  }
  return { left, right, source: 'camera' };
}

/** Majority-vote presence smoother (avoids muting on single dropped detection frames). */
export class HandPresenceSmoother {
  private leftHist: boolean[] = [];
  private rightHist: boolean[] = [];

  smooth(frame: HandFrame): HandFrame {
    if (frame.source !== 'camera') return frame;
    this.leftHist.push(Boolean(frame.left));
    this.rightHist.push(Boolean(frame.right));
    if (this.leftHist.length > PRESENCE_FRAMES) this.leftHist.shift();
    if (this.rightHist.length > PRESENCE_FRAMES) this.rightHist.shift();
    const minVotes = Math.ceil(PRESENCE_FRAMES / 2);
    const lOk = this.leftHist.filter(Boolean).length >= minVotes;
    const rOk = this.rightHist.filter(Boolean).length >= minVotes;
    return {
      left: lOk ? frame.left : null,
      right: rOk ? frame.right : null,
      source: 'camera',
    };
  }

  reset(): void {
    this.leftHist = [];
    this.rightHist = [];
  }
}

/**
 * Pure, React-free Gesture Synth engine matching `gesture-synth-weld`:
 * - Left hand: 1–5 = I–V, 🤘 (index+pinky) = VI, 🤟 (index+pinky+thumb) = VII, fist = mute, tilt = maj/min
 * - Right hand: 1 = Triad, 2 = 1st Inv, 3 = 7th, 4+ = 9th, thumb = 8vb, Y = volume, tilt = filter sweep
 * - Unified `HandFrame` input for BOTH camera and keyboard!
 */
export class GestureSynthEngine {
  private mode: GestureSynthMode = 'gesture';
  private keyIndex = 0; // C
  private quality: ScaleQuality = 'major';
  private chordStyle: ChordStyle = 'triad';
  private useLeftTiltForQuality = false;
  private arpeggiator = false;
  private autoBass = true;
  private notation: ChordNotation = 'standard';
  private expression: GestureExpressionConfig = { ...DEFAULT_EXPRESSION_CONFIG };

  private lastKey = '';
  private lastChordFreqs: number[] = [];
  private lastRightY: number | null = null;
  private lastRightX: number | null = null;
  private lastFrameMs = 0;
  private pinkyMemory = 0;
  private pendingDeg = 0;
  private pendingSince = 0;
  private committedDeg = 0;
  private rightCountHistory: number[] = [];
  private presence = new HandPresenceSmoother();

  setMode(mode: GestureSynthMode): void {
    this.mode = mode;
    this.lastKey = '';
  }

  setKeyIndex(idx: number): void {
    this.keyIndex = ((idx % KEY_ROOTS.length) + KEY_ROOTS.length) % KEY_ROOTS.length;
    this.lastKey = '';
  }

  setQuality(q: ScaleQuality): void {
    this.quality = q;
    this.lastKey = '';
  }

  setUseLeftTiltForQuality(enabled: boolean): void {
    this.useLeftTiltForQuality = enabled;
  }

  setChordStyle(style: ChordStyle): void {
    this.chordStyle = style;
    this.lastKey = '';
  }

  setArpeggiator(enabled: boolean): void {
    this.arpeggiator = enabled;
  }

  setAutoBass(enabled: boolean): void {
    this.autoBass = enabled;
  }

  setNotation(notation: ChordNotation): void {
    this.notation = notation;
  }

  setExpressionConfig(patch: Partial<GestureExpressionConfig>): void {
    this.expression = { ...this.expression, ...patch };
    this.lastKey = '';
  }

  getExpressionConfig(): GestureExpressionConfig {
    return this.expression;
  }

  getChordParts(
    degreeIndex: number,
    quality: ScaleQuality,
    style: ChordStyle,
  ): ChordDisplayParts {
    const safeDeg = Math.min(6, Math.max(0, degreeIndex));
    const scale = SCALE_INTERVAL_MAP[quality] ?? SCALE_INTERVAL_MAP.major;
    const keyOffset = KEY_SEMITONES[this.keyIndex];
    const rootMidiClass = (keyOffset + scale[safeDeg]) % 12;
    const rootName = KEY_NOTE_NAMES[rootMidiClass];
    const baseMajor = (SCALE_MAJOR_DEGREES[quality] ?? SCALE_MAJOR_DEGREES.major)[safeDeg];
    const isMajor = this.expression.modalBorrowing ? true : baseMajor;
    const roman = quality === 'minor' || quality === 'harmonicMinor' ? ROMAN_MINOR_DEGREES[safeDeg] : ROMAN_DEGREES[safeDeg];

    let base: string;
    if (this.notation === 'case') {
      base = isMajor ? rootName : rootName.toLowerCase();
    } else {
      base = isMajor ? rootName : `${rootName}m`;
    }

    let ext = '';
    if (style === 'major1stInv') {
      const third = isMajor ? 4 : 3;
      ext = `/${KEY_NOTE_NAMES[(rootMidiClass + third) % 12]}`;
    } else if (style === '7th') {
      ext = isMajor ? 'maj7' : '7';
    } else if (style === '9th') {
      ext = isMajor ? 'maj9' : '9';
    } else if (style === 'maj7') {
      ext = 'maj7';
    } else if (style === 'dom7') {
      ext = '7';
    } else if (style === 'sus2') {
      base = rootName;
      ext = 'sus2';
    } else if (style === 'sus4') {
      base = rootName;
      ext = 'sus4';
    } else if (style === 'add9') {
      ext = 'add9';
    } else if (style === 'dim') {
      base = rootName;
      ext = '°';
    }

    return { base, ext, roman, full: `${base}${ext}` };
  }

  buildChordForDegree(
    degreeIndex: number,
    opts?: { quality?: ScaleQuality; chordStyle?: ChordStyle; octaveDown?: boolean },
  ): {
    frequencies: number[];
    bassFrequency: number | null;
    rootHz: number;
    parts: ChordDisplayParts;
    color: string;
  } {
    const key = KEY_ROOTS[this.keyIndex];
    const quality = opts?.quality ?? this.quality;
    const style = opts?.chordStyle ?? this.chordStyle;
    const octaveDown = opts?.octaveDown ?? false;
    const scale = SCALE_INTERVAL_MAP[quality] ?? SCALE_INTERVAL_MAP.major;
    const safeDeg = Math.min(6, Math.max(0, degreeIndex));
    const baseMajor = (SCALE_MAJOR_DEGREES[quality] ?? SCALE_MAJOR_DEGREES.major)[safeDeg];
    const isMajor = this.expression.modalBorrowing ? true : baseMajor;

    const rootHz = key.hz * Math.pow(2, (scale[safeDeg] + (octaveDown ? -12 : 0)) / 12);
    let intervals: number[];
    switch (style) {
      case 'major1stInv':
        intervals = isMajor ? [4, 7, 12] : [3, 7, 12];
        break;
      case '7th':
        intervals = isMajor ? [0, 4, 7, 11] : [0, 3, 7, 10];
        break;
      case '9th':
        intervals = isMajor ? [0, 4, 7, 11, 14] : [0, 3, 7, 10, 14];
        break;
      case 'power':
        intervals = [0, 7, 12];
        break;
      case 'maj7':
        intervals = [0, 4, 7, 11];
        break;
      case 'dom7':
        intervals = [0, 4, 7, 10];
        break;
      case 'sus2':
        intervals = [0, 2, 7];
        break;
      case 'sus4':
        intervals = [0, 5, 7];
        break;
      case 'add9':
        intervals = isMajor ? [0, 4, 7, 14] : [0, 3, 7, 14];
        break;
      case 'dim':
        intervals = [0, 3, 6];
        break;
      case 'triad':
      default:
        intervals = isMajor ? [0, 4, 7] : [0, 3, 7];
        break;
    }

    const frequencies = intervals.map((semi) => rootHz * Math.pow(2, semi / 12));
    const bassFrequency = this.autoBass ? rootHz * 0.5 : null;
    const parts = this.getChordParts(safeDeg, quality, style);
    return {
      frequencies,
      bassFrequency,
      rootHz,
      parts,
      color: frequencyToNeonHex(rootHz),
    };
  }

  processHands(hands: TrackingHandSnapshot[], nowMs = performance.now()): GestureSynthFrameResult {
    return this.processFrame(snapshotsToHandFrame(hands), nowMs);
  }

  processFrame(rawFrame: HandFrame, nowMs = performance.now()): GestureSynthFrameResult {
    const frame = this.presence.smooth(rawFrame);
    const key = KEY_ROOTS[this.keyIndex];
    const emptyParts: ChordDisplayParts = { base: '—', ext: '', roman: '', full: '—' };
    const baseState: GestureSynthState = {
      keyRootHz: key.hz,
      keyName: key.name,
      quality: this.quality,
      chordStyle: this.chordStyle,
      octaveDown: false,
      degreeIndex: this.committedDeg,
      degreeLabel: ROMAN_DEGREES[this.committedDeg],
      volume: 0,
      filterCutoff: 4200,
      arpeggiator: this.arpeggiator,
      autoBass: this.autoBass,
      rightTilt: 0,
      noteCount: chordNoteCount(this.chordStyle),
      vibratoDepth: 0,
      attackVelocity: 0.78,
      attackSec: 0.095,
      strumDirection: 'up',
    };

    const { left, right } = frame;
    if (!left && !right) {
      this.lastKey = '';
      return {
        changed: false,
        active: false,
        muted: false,
        mode: this.mode,
        state: baseState,
        frequencies: [],
        bassFrequency: null,
        noteLabel: 'Levante as mãos',
        chordParts: emptyParts,
        subLabel: this.mode,
        color: '#64748b',
      };
    }

    if (this.mode === 'theremin' && left && right) {
      const freq = 110 * Math.pow(8, 1 - Math.min(1, Math.max(0, right.positionY)));
      const vol = Math.min(1, Math.max(0.05, 1.1 - left.positionY));
      const cutoff = Math.round(400 + Math.min(1, Math.max(0, 1 - right.positionX)) * 14000);
      const note = frequencyToNoteInfo(freq);
      return {
        changed: true,
        active: true,
        muted: false,
        mode: 'theremin',
        state: { ...baseState, volume: vol, filterCutoff: cutoff, rightTilt: right.tiltAngle, noteCount: 1 },
        frequencies: [freq],
        bassFrequency: this.autoBass ? freq * 0.5 : null,
        noteLabel: note.label,
        chordParts: { base: note.label, ext: '', roman: '', full: note.label },
        subLabel: `${Math.round(freq)} Hz · vol ${Math.round(vol * 100)}%`,
        color: frequencyToNeonHex(freq),
        thereminFreq: freq,
        thereminVol: vol,
      };
    }

    // Left hand degree + VI (🤘) / VII (🤟) matching gesture-synth-weld
    if (left) {
      if (frame.source === 'camera') {
        if (left.extendedFingers.includes('pinky')) this.pinkyMemory = 60;
        else if (this.pinkyMemory > 0) this.pinkyMemory--;
      } else {
        this.pinkyMemory = 0;
      }
      const pinky = frame.source === 'camera' ? this.pinkyMemory > 0 : left.extendedFingers.includes('pinky');
      const thumb = left.extendedFingers.includes('thumb');
      const index = left.extendedFingers.includes('index');
      const middle = left.extendedFingers.includes('middle');
      const ring = left.extendedFingers.includes('ring');

      let rawDeg: number;
      if (index && pinky && !middle && !ring && thumb) rawDeg = 6; // 🤟 VII
      else if (index && pinky && !middle && !ring && !thumb) rawDeg = 5; // 🤘 VI
      else rawDeg = FINGER_TO_DEGREE[left.fingerCount] ?? 0;

      if (frame.source === 'keyboard') {
        this.committedDeg = rawDeg;
      } else {
        if (rawDeg !== this.pendingDeg) {
          this.pendingDeg = rawDeg;
          this.pendingSince = nowMs;
        }
        if (nowMs - this.pendingSince >= HOLD_MS) {
          this.committedDeg = this.pendingDeg;
        }
      }
    }

    const leftFist = left ? left.fingerCount === 0 : true;
    const activeQuality: ScaleQuality =
      left && this.useLeftTiltForQuality ? (left.tiltAngle >= 0 ? 'major' : 'minor') : this.quality;

    // Right hand expression (majority vote 3/5 frames on camera)
    let style: ChordStyle = this.chordStyle;
    let volume = 0;
    let rightTilt = 0;
    const octaveDown = Boolean(right?.extendedFingers.includes('thumb'));

    if (right) {
      let stableCount = right.fingerCount;
      if (frame.source === 'camera') {
        this.rightCountHistory.push(right.fingerCount);
        if (this.rightCountHistory.length > 5) this.rightCountHistory.shift();
        const counts = new Map<number, number>();
        this.rightCountHistory.forEach((c) => counts.set(c, (counts.get(c) ?? 0) + 1));
        counts.forEach((occ, cnt) => {
          if (occ >= 3) stableCount = cnt;
        });
      }
      volume = Math.max(0.48, Math.min(1.0, 1.15 - right.positionY * 0.65));
      rightTilt = right.tiltAngle;
      if (this.mode === 'gesture' && frame.source === 'camera') {
        if (stableCount === 1) style = 'triad';
        else if (stableCount === 2) style = 'major1stInv';
        else if (stableCount === 3) style = '7th';
        else if (stableCount >= 4) style = '9th';
      }
    }

    const filterCutoff = Math.round(
      Math.min(18000, Math.max(300, 4200 + rightTilt * 3600 + (this.expression.yDynamicsBrightness ? volume * 7800 : 0))),
    );

    // Compute micro-expression metrics (velocity deltaY, vibrato, strum direction)
    let vibratoDepth = 0;
    let attackVelocity = 0.76;
    let attackSec = 0.095;
    let strumDirection: 'up' | 'down' = 'up';
    if (right) {
      const dtSec = Math.max(0.016, Math.min(0.25, (nowMs - this.lastFrameMs) / 1000));
      if (this.lastRightY !== null && this.expression.velocityTracking) {
        const dy = right.positionY - this.lastRightY;
        const speedY = Math.abs(dy) / dtSec;
        attackVelocity = Math.min(1, Math.max(0.32, 0.45 + speedY * 0.45));
        attackSec = Math.max(0.025, Math.min(0.22, 0.19 - speedY * 0.14));
        strumDirection = dy >= 0 ? 'down' : 'up';
      }
      if (this.expression.pinchVibrato && this.lastRightX !== null) {
        const speedX = Math.abs(right.positionX - this.lastRightX) / dtSec;
        vibratoDepth = Math.min(1, Math.max(0, (speedX - 0.18) * 1.1));
      }
      this.lastRightY = right.positionY;
      this.lastRightX = right.positionX;
      this.lastFrameMs = nowMs;
    }

    // Optional left-hand X axis automatic chord inversions
    if (left && this.expression.xInversions && style === 'triad') {
      if (left.positionX > 0.65) style = 'major1stInv';
      else if (left.positionX < 0.32) style = '7th';
    }

    const built = this.buildChordForDegree(this.committedDeg, {
      quality: activeQuality,
      chordStyle: style,
      octaveDown,
    });

    const isPlaying = Boolean(left && right && !leftFist);
    if (!isPlaying) {
      this.lastKey = '';
      return {
        changed: false,
        active: false,
        muted: Boolean(left && leftFist),
        mode: this.mode,
        state: {
          ...baseState,
          quality: activeQuality,
          chordStyle: style,
          octaveDown,
          degreeIndex: this.committedDeg,
          degreeLabel: built.parts.roman,
          volume: 0,
          filterCutoff,
          rightTilt,
          noteCount: chordNoteCount(style),
        },
        frequencies: [],
        bassFrequency: null,
        noteLabel: left && leftFist ? 'Mudo (punho)' : 'Mostre as 2 mãos',
        chordParts: built.parts,
        subLabel: `${key.name} ${activeQuality === 'minor' ? 'menor' : 'maior'}`,
        color: '#64748b',
      };
    }

    const triggerKey = `${this.mode}-${this.committedDeg}-${activeQuality}-${style}-${octaveDown}-${this.expression.modalBorrowing}`;
    const changed = triggerKey !== this.lastKey;
    this.lastKey = triggerKey;

    const rawFreqs = this.mode === 'monopiano' ? [built.rootHz] : built.frequencies;
    const finalFreqs =
      this.mode !== 'monopiano' && this.expression.voiceLeading && this.lastChordFreqs.length > 0
        ? applyVoiceLeading(this.lastChordFreqs, rawFreqs)
        : rawFreqs;
    if (changed && this.mode !== 'monopiano') {
      this.lastChordFreqs = finalFreqs;
    }

    return {
      changed,
      active: true,
      muted: false,
      mode: this.mode,
      state: {
        ...baseState,
        quality: activeQuality,
        chordStyle: style,
        octaveDown,
        degreeIndex: this.committedDeg,
        degreeLabel: built.parts.roman,
        volume,
        filterCutoff,
        rightTilt,
        noteCount: this.mode === 'monopiano' ? 1 : chordNoteCount(style),
        vibratoDepth,
        attackVelocity,
        attackSec,
        strumDirection,
      },
      frequencies: finalFreqs,
      bassFrequency: this.mode === 'monopiano' ? null : built.bassFrequency,
      noteLabel: built.parts.full,
      chordParts: built.parts,
      subLabel: `${key.name} · ${built.parts.roman}${octaveDown ? ' · 8vb' : ''}${this.arpeggiator ? ' · ARP' : ''}`,
      color: built.color,
    };
  }
}
