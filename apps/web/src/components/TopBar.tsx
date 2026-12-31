import { AUTO_AUDIO_TRACKS, formatFrequency } from '@sounde/shared';
import {
  Activity,
  FolderOpen,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Square,
  Volume2,
  Waves,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export function TopBar() {
  const audioReady = useStudioStore((s) => s.audioReady);
  const apiOnline = useStudioStore((s) => s.apiOnline);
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
  const setPresetsOpen = useStudioStore((s) => s.setPresetsOpen);
  const toggleAutoPlay = useStudioStore((s) => s.toggleAutoPlay);
  const toggleLeftPanel = useStudioStore((s) => s.toggleLeftPanel);
  const toggleRightPanel = useStudioStore((s) => s.toggleRightPanel);

  const activeTrack = AUTO_AUDIO_TRACKS.find((t) => t.id === activeTrackId);

  return (
    <header className="glass-panel flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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
            SOUNDE <span className="font-normal text-cyan-300/90">Studio</span>
          </h1>
          <p className="mt-0.5 truncate text-[11px] leading-none text-slate-400">
            {activeSceneName} · <span className="font-mono-tech text-slate-300">{stringCount}</span>
          </p>
        </div>
      </div>

      {/* Live readout HUD */}
      <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-black/35 px-3.5 py-1.5 xl:flex">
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
            Clique, arraste ou use 1–9 / Espaço
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div
          title={apiOnline ? 'Backend Hono conectado' : 'Modo local (fallback automático)'}
          className={`hidden items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-medium md:flex ${
            apiOnline
              ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
              : 'border-amber-400/25 bg-amber-400/10 text-amber-300'
          }`}
        >
          {apiOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          {apiOnline ? 'API' : 'Local'}
        </div>

        {/* Auto-audio quick toggle */}
        <button
          type="button"
          onClick={() => void toggleAutoPlay()}
          aria-label={autoPlaying ? 'Pausar trilha automática' : 'Tocar trilha automática'}
          title={activeTrack ? `Áudio pronto: ${activeTrack.name}` : 'Áudio automático'}
          className={`flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
            autoPlaying
              ? 'border-emerald-400/50 bg-emerald-400/18 text-emerald-200 shadow-[0_0_12px_rgba(52,211,153,0.28)]'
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
          className="flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <FolderOpen className="h-3.5 w-3.5 text-cyan-300" />
          <span className="hidden sm:inline">Cenas</span>
        </button>

        <button
          type="button"
          onClick={() => strumAll('down')}
          title="Dedilhar todas as cordas"
          aria-label="Dedilhar todas as cordas"
          className="flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/12 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/22 hover:shadow-[0_0_14px_rgba(0,229,255,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <Waves className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Strum</span>
        </button>

        <button
          type="button"
          onClick={stopAll}
          title="Parar áudio e drones"
          aria-label="Parar áudio e drones"
          className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
        >
          <Square className="h-3 w-3 fill-current" />
        </button>

        {!audioReady ? (
          <button
            type="button"
            onClick={() => void startAudio()}
            className="hidden cursor-pointer items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-[0_0_18px_rgba(0,229,255,0.4)] transition hover:brightness-110 sm:flex"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Ativar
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
