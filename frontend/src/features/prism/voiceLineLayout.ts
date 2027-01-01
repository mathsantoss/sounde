import { applyVoiceLeading } from '@sounde/ar-engine';
import { midiToFrequency, midiToNoteName, type ParsedChord } from './chordParser.ts';

export interface VoiceLineChord {
  chord: ParsedChord;
  midis: number[];
  frequencies: number[];
  startBeat: number;
  endBeat: number;
}

export interface VoiceLineTrack {
  voiceIndex: number;
  /** MIDI pitch per chord index */
  midis: number[];
  /** Note label per chord index */
  labels: string[];
}

export interface PrismLayout {
  chords: VoiceLineChord[];
  voices: VoiceLineTrack[];
  minMidi: number;
  maxMidi: number;
  totalBeats: number;
}

function frequencyToMidi(freq: number): number {
  return Math.round(69 + 12 * Math.log2(Math.max(20, freq) / 440));
}

/**
 * Builds smooth, continuous voice-leading tracks across a chord progression,
 * reusing applyVoiceLeading() from @sounde/ar-engine so ribbons glide smoothly
 * between chords instead of jumping randomly across octaves.
 */
export function buildVoiceLineLayout(
  parsedChords: ParsedChord[],
  beatsPerChord: number,
  useVoiceLeading: boolean,
  transposeSemitones = 0,
  voiceOverrides?: Record<number, number[]>,
): PrismLayout {
  const safeBeats = Math.max(1, Math.min(16, beatsPerChord));
  if (parsedChords.length === 0) {
    return { chords: [], voices: [], minMidi: 48, maxMidi: 72, totalBeats: safeBeats };
  }

  const vlChords: VoiceLineChord[] = [];
  let prevFreqs: number[] = [];

  parsedChords.forEach((chord, idx) => {
    const overrideMidis = voiceOverrides?.[idx];
    let voicedMidis: number[];

    if (overrideMidis && overrideMidis.length > 0) {
      voicedMidis = Array.from(new Set(overrideMidis.map((m) => Math.max(32, Math.min(92, Math.round(m)))))).sort(
        (a, b) => a - b,
      );
    } else {
      const rawFreqs =
        transposeSemitones === 0
          ? chord.frequencies
          : chord.midis.map((m) => midiToFrequency(m + transposeSemitones));
      // Keep lowest bass note anchored while voice-leading upper voices smoothly
      let voicedFreqs: number[];
      if (useVoiceLeading && prevFreqs.length > 0 && rawFreqs.length > 1) {
        const bass = rawFreqs[0];
        const upper = applyVoiceLeading(prevFreqs.slice(1), rawFreqs.slice(1));
        voicedFreqs = [bass, ...upper];
      } else {
        voicedFreqs = rawFreqs;
      }
      voicedMidis = Array.from(new Set(voicedFreqs.map(frequencyToMidi))).sort((a, b) => a - b);
    }

    prevFreqs = voicedMidis.map(midiToFrequency);

    vlChords.push({
      chord,
      midis: voicedMidis,
      frequencies: prevFreqs,
      startBeat: idx * safeBeats,
      endBeat: (idx + 1) * safeBeats,
    });
  });

  // Determine the max polyphony across chords to build continuous ribbon tracks
  const maxVoices = Math.max(...vlChords.map((c) => c.midis.length), 1);
  const voices: VoiceLineTrack[] = [];

  for (let v = 0; v < maxVoices; v++) {
    const midis: number[] = [];
    const labels: string[] = [];
    for (const c of vlChords) {
      const m = c.midis[Math.min(v, c.midis.length - 1)];
      midis.push(m);
      labels.push(midiToNoteName(m, true));
    }
    voices.push({ voiceIndex: v, midis, labels });
  }

  const allMidis = vlChords.flatMap((c) => c.midis);
  const minMidi = Math.min(...allMidis) - 2;
  const maxMidi = Math.max(...allMidis) + 2;

  return {
    chords: vlChords,
    voices,
    minMidi,
    maxMidi,
    totalBeats: vlChords.length * safeBeats,
  };
}
