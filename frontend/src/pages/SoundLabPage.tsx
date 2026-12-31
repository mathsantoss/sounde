import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Play, Square, Waves } from 'lucide-react';
import { sharedAudioEngine } from '@sounde/audio-engine';
import { Button } from '@/components/ui/button';
import { AudioBoostControl } from '@/features/ar/components/AudioBoostControl';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

type LabTab = 'sampling' | 'waveforms' | 'fm' | 'beats';

function computeAliasHz(signalHz: number, sampleRate: number): number {
  const sr = Math.max(1, sampleRate);
  const nyquist = sr / 2;
  const mod = signalHz % sr;
  return mod <= nyquist ? mod : sr - mod;
}

export function SoundLabPage() {
  const [tab, setTab] = useState<LabTab>('sampling');
  const [playing, setPlaying] = useState(false);

  // Sampling state
  const [signalHz, setSignalHz] = useState(7650);
  const [sampleRate, setSampleRate] = useState(600);

  // Waveforms state
  const [waveType, setWaveType] = useState<OscillatorType>('sine');
  const [waveHz, setWaveHz] = useState(261.63);

  // FM Synthesis state
  const [carrierHz, setCarrierHz] = useState(220);
  const [modRatio, setModRatio] = useState(2.0);
  const [modIndex, setModIndex] = useState(4.0);

  // Beats state
  const [beatF1, setBeatF1] = useState(220);
  const [beatF2, setBeatF2] = useState(224);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectrumRef = useRef<HTMLCanvasElement | null>(null);
  const oscNodesRef = useRef<Array<{ stop: () => void; disconnect: () => void }>>([]);

  const master = useStudioStore((s) => s.master);
  const updateMaster = useStudioStore((s) => s.updateMaster);

  const nyquist = sampleRate / 2;
  const aliasHz = computeAliasHz(signalHz, sampleRate);
  const beatDiff = Math.abs(beatF1 - beatF2);

  const stopAudio = () => {
    for (const n of oscNodesRef.current) {
      try {
        n.stop();
        n.disconnect();
      } catch {
        // ignore
      }
    }
    oscNodesRef.current = [];
    setPlaying(false);
  };

  useEffect(() => () => stopAudio(), []);

  // Restart audio when tab changes while playing
  useEffect(() => {
    if (playing) stopAudio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const togglePlay = () => {
    if (playing) {
      stopAudio();
      return;
    }
    sharedAudioEngine.unlockSync(master);
    const ctx = sharedAudioEngine.getAudioContext();
    const tap = sharedAudioEngine.getRecordTapNode();
    if (!ctx || !tap) return;

    const now = ctx.currentTime;
    const nodes: Array<{ stop: () => void; disconnect: () => void }> = [];
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.05, master.volume * 0.28), now + 0.04);
    gain.connect(tap);

    if (tab === 'sampling') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      // Play the audible alias frequency so user literally hears aliasing!
      const audible = Math.max(40, Math.min(8000, aliasHz < 20 ? signalHz : aliasHz));
      osc.frequency.setValueAtTime(audible, now);
      osc.connect(gain);
      osc.start(now);
      nodes.push(osc);
    } else if (tab === 'waveforms') {
      const osc = ctx.createOscillator();
      osc.type = waveType;
      osc.frequency.setValueAtTime(waveHz, now);
      osc.connect(gain);
      osc.start(now);
      nodes.push(osc);
    } else if (tab === 'fm') {
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      carrier.type = 'sine';
      mod.type = 'sine';
      carrier.frequency.setValueAtTime(carrierHz, now);
      mod.frequency.setValueAtTime(carrierHz * modRatio, now);
      modGain.gain.setValueAtTime(carrierHz * modRatio * modIndex, now);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(gain);
      carrier.start(now);
      mod.start(now);
      nodes.push(carrier, mod);
    } else {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(beatF1, now);
      o2.frequency.setValueAtTime(beatF2, now);
      const g1 = ctx.createGain();
      g1.gain.value = 0.55;
      o1.connect(g1);
      o2.connect(g1);
      g1.connect(gain);
      o1.start(now);
      o2.start(now);
      nodes.push(o1, o2);
    }

    oscNodesRef.current = nodes;
    setPlaying(true);
  };

  // Draw primary interactive canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, rect.width);
    const h = Math.max(140, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const midY = h / 2;
    const amp = h * 0.36;

    // Axis
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    if (tab === 'sampling') {
      // Original high-frequency signal (amber)
      const windowSec = 0.0033;
      ctx.strokeStyle = 'rgba(255, 190, 11, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const t = (x / w) * windowSec;
        const y = midY - Math.sin(2 * Math.PI * signalHz * t) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Sample points (cyan vertical markers + dots)
      const dt = 1 / Math.max(50, sampleRate);
      const pts: Array<{ x: number; y: number }> = [];
      for (let t = 0; t <= windowSec; t += dt) {
        const x = (t / windowSec) * w;
        const y = midY - Math.sin(2 * Math.PI * signalHz * t) * amp;
        pts.push({ x, y });
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 8);
        ctx.lineTo(x, h - 8);
        ctx.stroke();
      }

      // Reconstructed alias wave (pink/magenta)
      ctx.strokeStyle = '#ff4da6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const t = (x / w) * windowSec;
        const phase = signalHz % sampleRate > nyquist ? -1 : 1;
        const y = midY - phase * Math.sin(2 * Math.PI * aliasHz * t) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      for (const p of pts) {
        ctx.fillStyle = '#00e5ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tab === 'waveforms') {
      const cycles = 3;
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let x = 0; x <= w; x++) {
        const p = (x / w) * cycles;
        const frac = p - Math.floor(p);
        let val = 0;
        if (waveType === 'sine') val = Math.sin(frac * Math.PI * 2);
        else if (waveType === 'square') val = frac < 0.5 ? 1 : -1;
        else if (waveType === 'sawtooth') val = 2 * frac - 1;
        else val = frac < 0.5 ? 4 * frac - 1 : 3 - 4 * frac;
        const y = midY - val * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (tab === 'fm') {
      const windowSec = 0.018;
      ctx.strokeStyle = '#b84dff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = 0; x <= w; x++) {
        const t = (x / w) * windowSec;
        const modVal = modIndex * Math.sin(2 * Math.PI * carrierHz * modRatio * t);
        const y = midY - Math.sin(2 * Math.PI * carrierHz * t + modVal) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      const windowSec = 0.5;
      ctx.strokeStyle = '#00f59b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let x = 0; x <= w; x++) {
        const t = (x / w) * windowSec;
        const v = 0.5 * (Math.sin(2 * Math.PI * beatF1 * t) + Math.sin(2 * Math.PI * beatF2 * t));
        const y = midY - v * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, [tab, signalHz, sampleRate, nyquist, aliasHz, waveType, waveHz, carrierHz, modRatio, modIndex, beatF1, beatF2]);

  // Draw Sampling Frequency Spectrum (0 .. 44.1 kHz)
  useEffect(() => {
    if (tab !== 'sampling') return;
    const canvas = spectrumRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, rect.width);
    const h = Math.max(80, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const maxFreq = 44100;
    const fx = (f: number) => (Math.min(maxFreq, Math.max(0, f)) / maxFreq) * w;

    // 20kHz audible limit line
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(148,163,184,0.45)';
    ctx.beginPath();
    ctx.moveTo(fx(20000), 8);
    ctx.lineTo(fx(20000), h - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    // Alias spectral copies
    ctx.strokeStyle = 'rgba(255, 77, 166, 0.35)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k * sampleRate < maxFreq; k++) {
      const f1 = Math.abs(k * sampleRate + signalHz);
      const f2 = Math.abs(k * sampleRate - signalHz);
      if (f1 < maxFreq) {
        ctx.beginPath();
        ctx.moveTo(fx(f1), 16);
        ctx.lineTo(fx(f1), h - 20);
        ctx.stroke();
      }
      if (f2 < maxFreq) {
        ctx.beginPath();
        ctx.moveTo(fx(f2), 16);
        ctx.lineTo(fx(f2), h - 20);
        ctx.stroke();
      }
    }

    // Highlighted Alias bar
    ctx.strokeStyle = '#ffbe0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx(aliasHz), 8);
    ctx.lineTo(fx(aliasHz), h - 20);
    ctx.stroke();

    // Highlighted Original signal bar
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx(signalHz), 8);
    ctx.lineTo(fx(signalHz), h - 20);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('0', 2, h - 4);
    ctx.fillText('20 kHz audível', fx(20000) - 34, h - 4);
    ctx.fillText('44.1k', w - 34, h - 4);
  }, [tab, signalHz, sampleRate, aliasHz]);

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="glass-panel flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-3 sm:px-4">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" asChild aria-label="Voltar ao Studio">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <Waves className="size-4 text-cyan-300" />
          <h1 className="font-display text-sm font-bold text-white">Sound Processing Lab</h1>
        </div>
        <Button
          variant={playing ? 'destructive' : 'glow'}
          size="sm"
          onClick={togglePlay}
        >
          {playing ? <Square className="fill-current" data-icon="inline-start" /> : <Play className="fill-current" data-icon="inline-start" />}
          {playing ? 'Parar' : 'Ouvir'}
        </Button>
      </header>

      <main className="studio-scroll flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-5">
          {/* Mode Tabs */}
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-black/35 p-1.5">
            {(
              [
                { id: 'sampling', label: 'Sampling & Aliasing' },
                { id: 'waveforms', label: 'Waveforms' },
                { id: 'fm', label: 'FM Synthesis' },
                { id: 'beats', label: 'Beats (Batimentos)' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
                  tab === t.id ? 'bg-primary/22 text-primary' : 'text-slate-400 hover:text-white',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Readouts + Controls */}
          <div className="grid gap-4 rounded-2xl border border-white/10 bg-black/35 p-4 md:grid-cols-3">
            {tab === 'sampling' ? (
              <>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-amber-300">Sinal (Signal)</span>
                    <span className="font-mono-tech text-white">{signalHz} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={100}
                    max={16000}
                    step={50}
                    value={signalHz}
                    style={{ '--slider-accent': '#ffbe0b' } as React.CSSProperties}
                    onChange={(e) => setSignalHz(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-cyan-300">Taxa (Sample Rate)</span>
                    <span className="font-mono-tech text-white">{sampleRate} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={200}
                    max={20000}
                    step={100}
                    value={sampleRate}
                    style={{ '--slider-accent': '#00e5ff' } as React.CSSProperties}
                    onChange={(e) => setSampleRate(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
                <div className="flex items-center justify-around rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="text-center">
                    <div className="font-mono-tech text-xl font-bold text-emerald-400">{Math.round(nyquist)} Hz</div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Nyquist</div>
                  </div>
                  <div className="text-center">
                    <div className="font-mono-tech text-xl font-bold text-pink-400">{Math.round(aliasHz)} Hz</div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Alias</div>
                  </div>
                </div>
              </>
            ) : tab === 'waveforms' ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['sine', 'triangle', 'sawtooth', 'square'] as const).map((wf) => (
                    <button
                      key={wf}
                      type="button"
                      onClick={() => setWaveType(wf)}
                      className={cn(
                        'cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold capitalize',
                        waveType === wf
                          ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10',
                      )}
                    >
                      {wf}
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Frequência</span>
                    <span className="font-mono-tech text-cyan-300">{waveHz.toFixed(1)} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={65}
                    max={1046}
                    step={1}
                    value={waveHz}
                    style={{ '--slider-accent': '#00e5ff' } as React.CSSProperties}
                    onChange={(e) => setWaveHz(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
                <AudioBoostControl
                  volume={master.volume}
                  onChangeVolume={(v) => updateMaster({ volume: v })}
                  accent="#00e5ff"
                />
              </>
            ) : tab === 'fm' ? (
              <>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Carrier</span>
                    <span className="font-mono-tech text-fuchsia-300">{carrierHz} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={880}
                    step={2}
                    value={carrierHz}
                    style={{ '--slider-accent': '#b84dff' } as React.CSSProperties}
                    onChange={(e) => setCarrierHz(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Ratio</span>
                    <span className="font-mono-tech text-cyan-300">{modRatio.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={6}
                    step={0.25}
                    value={modRatio}
                    style={{ '--slider-accent': '#00e5ff' } as React.CSSProperties}
                    onChange={(e) => setModRatio(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Mod Index</span>
                    <span className="font-mono-tech text-amber-300">{modIndex.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={0.2}
                    value={modIndex}
                    style={{ '--slider-accent': '#ffbe0b' } as React.CSSProperties}
                    onChange={(e) => setModIndex(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Tom 1 (f1)</span>
                    <span className="font-mono-tech text-emerald-300">{beatF1} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={110}
                    max={660}
                    step={1}
                    value={beatF1}
                    style={{ '--slider-accent': '#00f59b' } as React.CSSProperties}
                    onChange={(e) => setBeatF1(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Tom 2 (f2)</span>
                    <span className="font-mono-tech text-cyan-300">{beatF2} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={110}
                    max={660}
                    step={1}
                    value={beatF2}
                    style={{ '--slider-accent': '#00e5ff' } as React.CSSProperties}
                    onChange={(e) => setBeatF2(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
                <div className="flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] p-2 text-center">
                  <div>
                    <div className="font-mono-tech text-xl font-bold text-emerald-400">
                      {beatDiff.toFixed(1)} Hz
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Batimento |f1 − f2|
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Primary Waveform Canvas */}
          <div className="rounded-2xl border border-white/10 bg-black/50 p-3">
            <canvas ref={canvasRef} className="h-56 w-full sm:h-64" />
          </div>

          {/* Sampling Frequency Spectrum */}
          {tab === 'sampling' ? (
            <div className="rounded-2xl border border-white/10 bg-black/50 p-3">
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                <span>Frequency Spectrum (0 – 44.1 kHz)</span>
                <span className="font-mono-tech text-amber-300">
                  {signalHz} Hz · Nyquist {Math.round(nyquist)} Hz · alias at {Math.round(aliasHz)} Hz
                </span>
              </div>
              <canvas ref={spectrumRef} className="h-28 w-full" />
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
