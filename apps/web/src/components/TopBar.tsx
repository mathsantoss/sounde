import { AUTO_AUDIO_TRACKS, formatFrequency } from '@sounde/shared';
import {
  Activity,
  Camera,
  Check,
  Circle,
  FolderOpen,
  Guitar,
  Maximize2,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Square,
  Volume2,
  Waves,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export interface TopBarProps {
  recording: boolean;
  onToggleRecord: () => void;
  shareCopied: boolean;
  onShare: () => void;
  onEnterZen: () => void;
  arActive: boolean;
  arDelegate: 'GPU' | 'CPU' | null;
  onToggleAr: () => void;
  onOpenFretboard: () => void;
}

export function TopBar({
  recording,
  onToggleRecord,
  shareCopied,
  onShare,
  onEnterZen,
  arActive,
  arDelegate,
  onToggleAr,
  onOpenFretboard,
}: TopBarProps) {
  const audioReady = useStudioStore((s) => s.audioReady);
  const apiOnline = useStudioStore((s) => s.apiOnline);
  const apiLatencyMs = useStudioStore((s) => s.apiLatencyMs);
  const activeSceneName = useStudioStore((s) => s.activeSceneName);
  const lastPluckedInfo = useStudioStore((s) => s.lastPluckedInfo);
  const stringCount = useStudioStore((s) => s.strings.length);
  const autoPlaying = useStudioStore((s) => s.autoPlaying);
  const activeTrackId = useStudioStore((s) => s.activeTrackId);
  const leftPanelOpen = useStudioStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useStudioStore((s) => s.rightPanelOpen);

  const startAudio = useStudioStore((s) => s.startAudio);
  const strumAll = useStudioStore((s) => s.strumAll);
  const stopAll = useStudioStore((s) => s.stopAll);
  const resetStudio = useStudioStore((s) => s.resetStudio);
  const setPresetsOpen = useStudioStore((s) => s.setPresetsOpen);
  const toggleAutoPlay = useStudioStore((s) => s.toggleAutoPlay);
  const toggleLeftPanel = useStudioStore((s) => s.toggleLeftPanel);
  const toggleRightPanel = useStudioStore((s) => s.toggleRightPanel);

  const activeTrack = AUTO_AUDIO_TRACKS.find((t) => t.id === activeTrackId);

  return (
    <header className="glass-panel flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-2.5 sm:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={toggleLeftPanel}
          aria-label={leftPanelOpen ? 'Ocultar painel esquerdo' : 'Mostrar painel esquerdo'}
          className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 lg:flex"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400/25 via-fuchsia-500/25 to-emerald-400/20 ring-1 ring-cyan-400/40 shadow-[0_0_16px_rgba(0,229,255,0.28)]">
          <Waves className="h-4 w-4 text-cyan-300" />
        </div>
        <div className="min-w-0">
          <h1 className="font-display truncate text-sm font-bold leading-none tracking-wide text-white">
            SOUNDE <span className="hidden font-normal text-cyan-300/90 sm:inline">Studio</span>
          </h1>
          <p className="mt-0.5 hidden truncate text-[11px] leading-none text-slate-400 sm:block">
            {activeSceneName} · <span className="font-mono-tech text-slate-300">{stringCount}</span>
          </p>
        </div>
      </div>

      {/* Live readout HUD */}
      <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-black/35 px-3 py-1.5 2xl:flex">
        <Activity
          className="h-3.5 w-3.5"
          style={{ color: lastPluckedInfo?.color ?? '#64748b' }}
        />
        {lastPluckedInfo ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-slate-200">{lastPluckedInfo.label}</span>
            <span className="font-mono-tech font-semibold" style={{ color: lastPluckedInfo.color }}>
              {formatFrequency(lastPluckedInfo.frequency)}
            </span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[10px] text-slate-200">
              {lastPluckedInfo.note}
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">
            Clique, arraste ou use 1–9 / Espaço / Z
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <div
          title={
            apiOnline
              ? `Sincronização em nuvem ativa${apiLatencyMs !== null ? ` (${apiLatencyMs} ms)` : ''}`
              : 'Suas cenas estão sendo salvas neste dispositivo'
          }
          className={`hidden items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-medium xl:flex ${
            apiOnline
              ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
              : 'border-amber-400/25 bg-amber-400/10 text-amber-300'
          }`}
        >
          {apiOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          <span>{apiOnline ? 'API' : 'Local'}</span>
          {apiOnline && apiLatencyMs !== null ? (
            <span className="font-mono-tech text-emerald-200/85">· {apiLatencyMs} ms</span>
          ) : null}
        </div>

        {/* Fretboard (Guitoro-style Guitar / Acoustic / Bass view) */}
        <button
          type="button"
          onClick={onOpenFretboard}
          aria-label="Abrir braço de guitarra, violão e baixo"
          title="Abrir Guitarra, Violão e Baixo interativo"
          className="flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/12 px-2 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-400/22 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <Guitar className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Braço</span>
        </button>

        {/* Camera AR toggle */}
        <button
          type="button"
          onClick={onToggleAr}
          aria-label={arActive ? 'Desativar controle por câmera' : 'Ativar controle por câmera'}
          title={
            arActive
              ? `Câmera AR ativa (${arDelegate ?? '...'}) — clique para desligar`
              : 'Ativar controle por gestos com a câmera'
          }
          className={`flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
            arActive
              ? 'border-fuchsia-400/55 bg-fuchsia-500/20 text-fuchsia-200'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          <Camera className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">{arActive ? arDelegate ?? 'AR' : 'AR'}</span>
        </button>

        {/* WAV Recorder */}
        <button
          type="button"
          onClick={onToggleRecord}
          aria-label={recording ? 'Parar gravação e baixar WAV' : 'Gravar sessão em WAV'}
          title={recording ? 'Parar e baixar gravação .wav' : 'Gravar sessão em .wav'}
          className={`hidden min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition sm:flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
            recording
              ? 'border-rose-400/60 bg-rose-500/25 text-rose-200 animate-pulse'
              : 'border-white/10 bg-white/5 text-slate-300 hover:border-rose-400/40 hover:text-rose-200'
          }`}
        >
          <Circle className={`h-3 w-3 ${recording ? 'fill-rose-400 text-rose-400' : ''}`} />
          <span className="hidden lg:inline">{recording ? 'Parar' : 'REC'}</span>
        </button>

        {/* Share URL */}
        <button
          type="button"
          onClick={onShare}
          aria-label="Copiar link compartilhável da cena"
          title="Copiar link desta cena"
          className="hidden min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200 md:flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          {shareCopied ? (
            <Check className="h-3.5 w-3.5 text-emerald-300" />
          ) : (
            <Share2 className="h-3.5 w-3.5" />
          )}
        </button>

        {/* Auto-audio quick toggle */}
        <button
          type="button"
          onClick={() => void toggleAutoPlay()}
          aria-label={autoPlaying ? 'Pausar trilha automática' : 'Tocar trilha automática'}
          title={activeTrack ? `Trilha: ${activeTrack.name}` : 'Áudio automático'}
          className={`flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
            autoPlaying
              ? 'border-emerald-400/50 bg-emerald-400/18 text-emerald-200'
              : 'border-white/10 bg-white/5 text-slate-200 hover:border-emerald-400/35 hover:bg-white/10'
          }`}
        >
          {autoPlaying ? (
            <Pause className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current text-emerald-300" />
          )}
          <span className="hidden sm:inline">{autoPlaying ? 'Pausar' : 'Auto'}</span>
        </button>

        <button
          type="button"
          onClick={() => setPresetsOpen(true)}
          aria-label="Abrir biblioteca de cenas"
          className="flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <FolderOpen className="h-3.5 w-3.5 text-cyan-300" />
          <span className="hidden sm:inline">Cenas</span>
        </button>

        <button
          type="button"
          onClick={() => strumAll('down')}
          title="Tocar todas as cordas em sequência"
          aria-label="Tocar todas as cordas"
          className="flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/12 px-2 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/22 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <Waves className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Strum</span>
        </button>

        <button
          type="button"
          onClick={stopAll}
          title="Parar som (trilha automática, ambiente e sustentação)"
          aria-label="Parar som"
          className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
        >
          <Square className="h-3 w-3 fill-current" />
        </button>

        <button
          type="button"
          onClick={resetStudio}
          title="Restaurar tudo para o padrão"
          aria-label="Restaurar padrão"
          className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:border-amber-400/45 hover:bg-amber-400/15 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onEnterZen}
          title="Modo Zen em tela cheia (atalho: Z)"
          aria-label="Modo Zen"
          className="hidden min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200 sm:flex"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        {!audioReady ? (
          <button
            type="button"
            onClick={() => void startAudio()}
            title="Iniciar o som neste dispositivo"
            className="flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 shadow-[0_0_18px_rgba(0,229,255,0.4)] transition hover:brightness-110"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ativar</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={toggleRightPanel}
          aria-label={rightPanelOpen ? 'Ocultar inspetor' : 'Mostrar inspetor'}
          className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 lg:flex"
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
