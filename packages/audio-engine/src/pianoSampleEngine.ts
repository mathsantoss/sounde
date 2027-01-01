const SALAMANDER_BASE_URL = 'https://tonejs.github.io/audio/salamander/';

/** Sparse CC0 Salamander Grand Piano anchors (fast load, minimal pitch-shift distance). */
const PIANO_ANCHORS: Array<{ midi: number; file: string }> = [
  { midi: 36, file: 'C2.mp3' },
  { midi: 42, file: 'Fs2.mp3' },
  { midi: 48, file: 'C3.mp3' },
  { midi: 54, file: 'Fs3.mp3' },
  { midi: 60, file: 'C4.mp3' },
  { midi: 66, file: 'Fs4.mp3' },
  { midi: 72, file: 'C5.mp3' },
  { midi: 78, file: 'Fs5.mp3' },
  { midi: 84, file: 'C6.mp3' },
];

interface ActivePianoVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

function frequencyToMidi(frequency: number): number {
  return 69 + 12 * Math.log2(Math.max(20, frequency) / 440);
}

/**
 * Web Audio sample player for real Salamander Grand Piano recordings.
 * Loads lazily on demand and caches decoded AudioBuffers in memory.
 * Returns false from play() if samples are not yet decoded or unavailable
 * so callers can seamlessly fall back to additive harmonic synthesis.
 */
export class PianoSampleEngine {
  private buffers = new Map<number, AudioBuffer>();
  private loading = false;
  private failed = false;
  private activeVoices = new Map<string, ActivePianoVoice[]>();

  isReady(): boolean {
    return this.buffers.size > 0;
  }

  preload(ctx: AudioContext): void {
    if (this.loading || this.failed || this.buffers.size >= PIANO_ANCHORS.length) return;
    if (typeof fetch !== 'function') {
      this.failed = true;
      return;
    }
    this.loading = true;

    void Promise.allSettled(
      PIANO_ANCHORS.map(async (anchor) => {
        if (this.buffers.has(anchor.midi)) return;
        const res = await fetch(`${SALAMANDER_BASE_URL}${anchor.file}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arrayBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.buffers.set(anchor.midi, decoded);
      }),
    ).then((results) => {
      this.loading = false;
      const anyOk = results.some((r) => r.status === 'fulfilled');
      if (!anyOk && this.buffers.size === 0) {
        this.failed = true;
      }
    });
  }

  private findNearestBuffer(targetMidi: number): { midi: number; buffer: AudioBuffer } | null {
    let bestMidi = -1;
    let bestDist = Infinity;
    let bestBuffer: AudioBuffer | null = null;
    for (const [midi, buffer] of this.buffers.entries()) {
      const dist = Math.abs(targetMidi - midi);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = midi;
        bestBuffer = buffer;
      }
    }
    return bestBuffer ? { midi: bestMidi, buffer: bestBuffer } : null;
  }

  play(
    ctx: AudioContext,
    destination: AudioNode,
    opts: {
      stringId?: string;
      frequency: number;
      velocity?: number;
      duration?: number;
      volume?: number;
      pan?: number;
    },
  ): boolean {
    if (this.buffers.size === 0) {
      this.preload(ctx);
      return false;
    }

    const targetMidi = frequencyToMidi(opts.frequency);
    const nearest = this.findNearestBuffer(targetMidi);
    if (!nearest) return false;

    const now = ctx.currentTime;
    const vel = Math.min(1, Math.max(0.1, opts.velocity ?? 0.8));
    const vol = Math.min(1, Math.max(0.05, opts.volume ?? 0.8));
    const duration = Math.min(10, Math.max(0.35, opts.duration ?? 3.6));

    const source = ctx.createBufferSource();
    source.buffer = nearest.buffer;
    source.playbackRate.setValueAtTime(Math.pow(2, (targetMidi - nearest.midi) / 12), now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(18000, 1800 + vel * 12500), now);

    const gain = ctx.createGain();
    const peak = Math.min(0.95, vol * (0.28 + vel * 0.62));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan ?? 0)), now);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(destination);

    const id = opts.stringId ?? `piano-${Date.now()}`;
    const voice: ActivePianoVoice = { source, gain };
    const list = this.activeVoices.get(id) ?? [];
    list.push(voice);
    this.activeVoices.set(id, list);

    source.onended = () => {
      const cur = this.activeVoices.get(id);
      if (!cur) return;
      const next = cur.filter((v) => v !== voice);
      if (next.length === 0) this.activeVoices.delete(id);
      else this.activeVoices.set(id, next);
    };

    source.start(now);
    source.stop(now + duration + 0.06);
    return true;
  }

  bend(ctx: AudioContext, stringId: string, semitones: number): void {
    const voices = this.activeVoices.get(stringId);
    if (!voices || voices.length === 0) return;
    const cents = Math.max(-1200, Math.min(1200, semitones * 100));
    const now = ctx.currentTime;
    for (const v of voices) {
      try {
        v.source.detune.setTargetAtTime(cents, now, 0.025);
      } catch {
        // ignore stopped nodes
      }
    }
  }

  mute(ctx: AudioContext, stringId: string, amount = 0.85): void {
    const voices = this.activeVoices.get(stringId);
    if (!voices || voices.length === 0) return;
    const now = ctx.currentTime;
    const damperTime = Math.max(0.06, (1 - Math.min(0.95, amount)) * 0.45);
    for (const v of voices) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0.0001, now, damperTime);
        v.source.stop(now + damperTime * 4 + 0.05);
      } catch {
        // ignore stopped nodes
      }
    }
  }

  stopAll(ctx: AudioContext | null): void {
    if (!ctx) {
      this.activeVoices.clear();
      return;
    }
    for (const id of Array.from(this.activeVoices.keys())) {
      this.mute(ctx, id, 0.95);
    }
  }
}
