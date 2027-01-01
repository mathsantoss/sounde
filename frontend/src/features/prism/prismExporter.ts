import { Midi } from '@tonejs/midi';
import type { VoiceLineChord } from './voiceLineLayout';

/** Exports the active PrismSynth chord progression as a standard downloadable .mid file. */
export function exportProgressionToMidi(
  chords: VoiceLineChord[],
  bpm: number,
  fileName = 'prism-synth-progression.mid',
): void {
  const midi = new Midi();
  midi.header.setTempo(Math.max(40, Math.min(220, bpm)));

  const track = midi.addTrack();
  track.name = 'Prism Synth Voice Lines';
  const secPerBeat = 60 / Math.max(40, bpm);

  for (const ch of chords) {
    const time = ch.startBeat * secPerBeat;
    const duration = Math.max(0.2, (ch.endBeat - ch.startBeat) * secPerBeat * 0.96);
    for (let i = 0; i < ch.midis.length; i++) {
      track.addNote({
        midi: ch.midis[i],
        time,
        duration,
        velocity: i === 0 ? 0.78 : 0.66,
      });
    }
  }

  const bytes = midi.toArray();
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'audio/midi',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export interface VideoRecorderHandle {
  stop: () => Promise<Blob | null>;
}

/** Records the live Voice Lines canvas to a .webm video stream at 60 fps. */
export function startCanvasVideoRecording(
  canvas: HTMLCanvasElement,
): VideoRecorderHandle | null {
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    return null;
  }

  const stream = canvas.captureStream(60);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };
  recorder.start(100);

  return {
    stop: () =>
      new Promise<Blob | null>((resolve) => {
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(chunks.length > 0 ? new Blob(chunks, { type: mimeType }) : null);
        };
        recorder.stop();
      }),
  };
}
