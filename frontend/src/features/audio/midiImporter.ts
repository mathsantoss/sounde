import { Midi } from '@tonejs/midi';
import type { AutoTrackStep, RealSongPreset } from '@sounde/shared';

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export function midiToFrequency(midi: number): number {
  return Number((440 * Math.pow(2, (midi - 69) / 12)).toFixed(2));
}

export function midiToLabel(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const oct = Math.floor(midi / 12) - 1;
  return `${name}${oct}`;
}

export function frequencyToMidi(freq: number): number {
  return Math.round(69 + 12 * Math.log2(Math.max(20, freq) / 440));
}

/**
 * Parses any uploaded .mid ArrayBuffer (including Google Magenta Maestro
 * classical piano recordings) into a SOUNDE RealSongPreset ready to play,
 * vibrate neon strings, and edit inside the Piano Roll Composer.
 */
export function parseMidiToRealSong(buffer: ArrayBuffer, fileName: string): RealSongPreset {
  const midi = new Midi(buffer);
  const rawBpm = midi.header.tempos[0]?.bpm ?? 112;
  const bpm = Math.max(40, Math.min(200, Math.round(rawBpm)));
  const beatsPerSec = bpm / 60;

  const collected: Array<{ step: AutoTrackStep; midi: number }> = [];
  for (const track of midi.tracks) {
    if (track.channel === 9) continue; // skip percussion channel
    for (const note of track.notes) {
      const freq = midiToFrequency(note.midi);
      if (freq < 55 || freq > 4200) continue;
      const pan = Math.max(-0.45, Math.min(0.45, ((note.midi - 60) / 36) * 0.4));
      collected.push({
        midi: note.midi,
        step: {
          beat: Number((note.time * beatsPerSec).toFixed(3)),
          frequency: freq,
          velocity: Math.max(0.25, Math.min(0.95, note.velocity || 0.72)),
          duration: Math.max(0.25, Math.min(5.0, note.duration || 1.2)),
          waveform: note.midi < 52 ? 'sine' : 'harmonic',
          pan: Number(pan.toFixed(2)),
        },
      });
    }
  }

  collected.sort((a, b) => a.step.beat - b.step.beat);
  const trimmed = collected.slice(0, 480);

  // Pick up to 10 most frequent distinct pitches for the stage's neon strings
  const counts = new Map<number, number>();
  for (const item of trimmed) {
    counts.set(item.midi, (counts.get(item.midi) ?? 0) + 1);
  }
  const topMidis = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([m]) => m)
    .sort((a, b) => a - b);

  const stringFrequencies = topMidis.map((m) => ({
    label: midiToLabel(m),
    frequency: midiToFrequency(m),
  }));

  const maxBeat = trimmed.reduce((acc, item) => Math.max(acc, item.step.beat + 1), 8);
  const loopBeats = Math.max(8, Math.ceil(maxBeat / 4) * 4);
  const cleanName = fileName.replace(/\.(mid|midi)$/i, '').replace(/[_-]+/g, ' ').trim() || 'MIDI Importado';

  return {
    id: `midi-${Date.now()}`,
    name: cleanName.slice(0, 36),
    composer: 'MIDI Importado',
    keySignature: midi.header.keySignatures[0]?.key ?? 'Auto',
    mood: 'MIDI',
    bpm,
    loopBeats,
    color: '#00e5ff',
    description: `${trimmed.length} notas importadas de ${fileName} (${bpm} BPM).`,
    ambience: 'none',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.42, delayMix: 0.14, lowpassCutoff: 14500 },
    stringFrequencies:
      stringFrequencies.length > 0
        ? stringFrequencies
        : [
            { label: 'C4', frequency: 261.63 },
            { label: 'E4', frequency: 329.63 },
            { label: 'G4', frequency: 392.0 },
          ],
    steps: trimmed.map((item) => item.step),
  };
}

/**
 * Exports any SOUNDE RealSongPreset / Composer song into a downloadable .mid
 * Blob compatible with FL Studio, Ableton, GarageBand, and MuseScore.
 */
export function exportRealSongToMidiBlob(song: RealSongPreset): Blob {
  const midi = new Midi();
  midi.header.setTempo(Math.max(40, Math.min(200, song.bpm)));
  const track = midi.addTrack();
  track.name = song.name;

  const secPerBeat = 60 / Math.max(40, song.bpm);
  for (const step of song.steps) {
    const midiNum = Math.max(24, Math.min(108, frequencyToMidi(step.frequency)));
    track.addNote({
      midi: midiNum,
      time: Math.max(0, step.beat * secPerBeat),
      duration: Math.max(0.12, step.duration * 0.45),
      velocity: Math.max(0.15, Math.min(1, step.velocity)),
    });
  }

  const bytes = midi.toArray();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'audio/midi' });
}
