/**
 * Lightweight real PCM 16-bit stereo .wav recorder tapping directly into Web Audio API.
 * Produces universal uncompressed .wav files playable on any OS or DAW.
 */

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function encodeWavPcm16(
  leftChunks: Float32Array[],
  rightChunks: Float32Array[],
  sampleRate: number,
): Blob {
  let totalFrames = 0;
  for (let i = 0; i < leftChunks.length; i++) {
    totalFrames += leftChunks[i].length;
  }

  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = totalFrames * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let c = 0; c < leftChunks.length; c++) {
    const l = leftChunks[c];
    const r = rightChunks[c];
    for (let i = 0; i < l.length; i++) {
      const sL = Math.max(-1, Math.min(1, l[i]));
      const sR = Math.max(-1, Math.min(1, r[i]));
      view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7fff, true);
      view.setInt16(offset + 2, sR < 0 ? sR * 0x8000 : sR * 0x7fff, true);
      offset += 4;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export class MasterWavRecorder {
  private ctx: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private tap: AudioNode | null = null;
  private leftChunks: Float32Array[] = [];
  private rightChunks: Float32Array[] = [];
  private recording = false;

  start(ctx: AudioContext, tapNode: AudioNode): void {
    if (this.recording) return;
    this.ctx = ctx;
    this.tap = tapNode;
    this.leftChunks = [];
    this.rightChunks = [];

    const processor = ctx.createScriptProcessor(4096, 2, 2);
    processor.onaudioprocess = (event) => {
      if (!this.recording) return;
      const inL = event.inputBuffer.getChannelData(0);
      const inR =
        event.inputBuffer.numberOfChannels > 1 ? event.inputBuffer.getChannelData(1) : inL;
      this.leftChunks.push(new Float32Array(inL));
      this.rightChunks.push(new Float32Array(inR));
    };

    tapNode.connect(processor);
    // Keep ScriptProcessor alive without adding dry audio twice (zero output)
    processor.connect(ctx.destination);
    this.processor = processor;
    this.recording = true;
  }

  stop(): Blob | null {
    if (!this.recording || !this.ctx) return null;
    this.recording = false;
    try {
      if (this.tap && this.processor) {
        this.tap.disconnect(this.processor);
        this.processor.disconnect();
      }
    } catch {
      // ignore disconnect race
    }
    const blob = encodeWavPcm16(this.leftChunks, this.rightChunks, this.ctx.sampleRate);
    this.leftChunks = [];
    this.rightChunks = [];
    this.processor = null;
    return blob;
  }

  isRecording(): boolean {
    return this.recording;
  }
}

export const sharedWavRecorder = new MasterWavRecorder();
