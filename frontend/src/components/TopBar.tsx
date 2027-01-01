import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AUTO_AUDIO_TRACKS, formatFrequency } from '@sounde/shared';
import {
  Activity,
  Camera,
  Check,
  Circle,
  FolderOpen,
  Guitar,
  ListMusic,
  Maximize2,
  Menu,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Square,
  Volume2,
  Waves,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { useStudioStore } from '@/store/useStudioStore';

export interface TopBarProps {
  recording: boolean;
  onToggleRecord: () => void;
  shareCopied: boolean;
  onShare: () => void;
  onEnterZen: () => void;
}

export function TopBar({
  recording,
  onToggleRecord,
  shareCopied,
  onShare,
  onEnterZen,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
  const toggleAutoPlay = useStudioStore((s) => s.toggleAutoPlay);
  const toggleLeftPanel = useStudioStore((s) => s.toggleLeftPanel);
  const toggleRightPanel = useStudioStore((s) => s.toggleRightPanel);

  const activeTrack = AUTO_AUDIO_TRACKS.find((t) => t.id === activeTrackId);

  return (
    <header className="glass-panel flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-2.5 pt-[env(safe-area-inset-top)] sm:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={toggleLeftPanel}
          aria-label={leftPanelOpen ? 'Ocultar painel esquerdo' : 'Mostrar painel esquerdo'}
          className="hidden lg:inline-flex"
        >
          <PanelLeft />
        </Button>

        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400/25 via-fuchsia-500/25 to-emerald-400/20 shadow-[0_0_16px_rgba(0,229,255,0.28)] ring-1 ring-cyan-400/40">
          <Waves className="size-4 text-cyan-300" />
        </div>
        <div className="min-w-0">
          <h1 className="font-display truncate text-sm font-bold leading-none tracking-wide text-white">
            SOUNDE <span className="hidden font-normal text-cyan-300/90 sm:inline">Studio</span>
          </h1>
          <p className="mt-0.5 hidden truncate text-[11px] leading-none text-muted-foreground sm:block">
            {activeSceneName} · <span className="font-mono-tech text-slate-300">{stringCount}</span>
          </p>
        </div>
      </div>

      {/* Live readout HUD (fixed min-width to prevent shift) */}
      <div className="hidden min-w-[240px] items-center justify-center gap-2 rounded-full border border-border bg-black/35 px-3 py-1.5 2xl:flex">
        <Activity
          className="size-3.5 shrink-0"
          style={{ color: lastPluckedInfo?.color ?? '#64748b' }}
        />
        {lastPluckedInfo ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="max-w-[110px] truncate font-medium text-slate-200">
              {lastPluckedInfo.label}
            </span>
            <span className="font-mono-tech font-semibold" style={{ color: lastPluckedInfo.color }}>
              {formatFrequency(lastPluckedInfo.frequency)}
            </span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[10px] text-slate-200">
              {lastPluckedInfo.note}
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            Toque, arraste ou use 1–9 / Espaço / Z
          </span>
        )}
      </div>

      {/* Actions — compact on mobile (overflow drawer) so ZERO buttons clip */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        {/* Desktop-only quick links & tools */}
        <div className="hidden items-center gap-1.5 lg:flex">
          <div
            title={
              apiOnline
                ? `Sincronização em nuvem ativa${apiLatencyMs !== null ? ` (${apiLatencyMs} ms)` : ''}`
                : 'Suas cenas estão sendo salvas neste dispositivo'
            }
            className={`hidden min-w-[88px] items-center justify-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-medium xl:flex ${
              apiOnline
                ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
                : 'border-amber-400/25 bg-amber-400/10 text-amber-300'
            }`}
          >
            {apiOnline ? <Wifi className="size-3 shrink-0" /> : <WifiOff className="size-3 shrink-0" />}
            <span>{apiOnline ? 'API' : 'Local'}</span>
            {apiOnline && apiLatencyMs !== null ? (
              <span className="font-mono-tech text-emerald-200/85">· {apiLatencyMs}ms</span>
            ) : null}
          </div>

          <Button
            variant="outline"
            size="sm"
            asChild
            className="border-emerald-400/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/22"
          >
            <Link to="/composer" title="Composer: Criar e editar músicas + Import/Export .mid">
              <ListMusic data-icon="inline-start" />
              <span>Composer</span>
            </Link>
          </Button>

          <Button
            variant="outline"
            size="sm"
            asChild
            className="border-cyan-400/35 bg-cyan-500/12 text-cyan-200 hover:bg-cyan-500/22"
          >
            <Link to="/lab" title="Sound Lab: Sampling, Waveforms, FM e Beats">
              <Activity data-icon="inline-start" />
              <span>Lab</span>
            </Link>
          </Button>

          <Button
            variant="outline"
            size="sm"
            asChild
            className="border-amber-400/35 bg-amber-400/12 text-amber-200 hover:bg-amber-400/22"
          >
            <Link to="/instrumentos" title="Instrumentos: Guitarra, Violão e Baixo">
              <Guitar data-icon="inline-start" />
              <span>Instrumentos</span>
            </Link>
          </Button>

          <Button
            variant="outline"
            size="sm"
            asChild
            className="border-fuchsia-400/35 bg-fuchsia-500/12 text-fuchsia-200 hover:bg-fuchsia-500/22"
          >
            <Link to="/prism" title="Prism Synth: Voice Lines e Progressões de Acordes">
              <Sparkles data-icon="inline-start" />
              <span>Prism</span>
            </Link>
          </Button>

          <Button
            variant="outline"
            size="sm"
            asChild
            className="border-fuchsia-400/35 bg-fuchsia-500/12 text-fuchsia-200 hover:bg-fuchsia-500/22"
          >
            <Link to="/gestos" title="Estúdio de Gestos (Cordas, Synth e Bateria)">
              <Camera data-icon="inline-start" />
              <span>Gestos</span>
            </Link>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={onToggleRecord}
            aria-label={recording ? 'Parar gravação e baixar WAV' : 'Gravar sessão em WAV'}
            className={`min-w-[68px] ${
              recording
                ? 'animate-pulse border-rose-400/60 bg-rose-500/25 text-rose-200'
                : 'hover:border-rose-400/40 hover:text-rose-200'
            }`}
          >
            <Circle className={recording ? 'fill-rose-400 text-rose-400' : ''} data-icon="inline-start" />
            <span>{recording ? 'Parar' : 'REC'}</span>
          </Button>

          <Button variant="outline" size="icon-sm" onClick={onShare} aria-label="Compartilhar cena">
            {shareCopied ? <Check className="text-emerald-300" /> : <Share2 />}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void toggleAutoPlay()}
            title={activeTrack ? `Trilha: ${activeTrack.name}` : 'Áudio automático'}
            className={`min-w-[78px] ${
              autoPlaying
                ? 'border-emerald-400/50 bg-emerald-400/18 text-emerald-200'
                : 'hover:border-emerald-400/35'
            }`}
          >
            {autoPlaying ? (
              <Pause className="fill-current" data-icon="inline-start" />
            ) : (
              <Play className="fill-current text-emerald-300" data-icon="inline-start" />
            )}
            <span>{autoPlaying ? 'Pausar' : 'Auto'}</span>
          </Button>

          <Button variant="outline" size="sm" asChild>
            <Link to="/cenas" aria-label="Abrir biblioteca de cenas">
              <FolderOpen className="text-cyan-300" data-icon="inline-start" />
              <span>Cenas</span>
            </Link>
          </Button>

          <ThemeSwitcher compact />
        </div>

        {/* Always-visible primary actions (both mobile & desktop) */}
        <Button
          variant="glow"
          size="sm"
          onClick={() => strumAll('down')}
          title="Tocar todas as cordas em sequência"
          aria-label="Tocar todas as cordas"
        >
          <Waves data-icon="inline-start" />
          <span className="hidden sm:inline">Strum</span>
        </Button>

        <Button
          variant="outline"
          size="icon-sm"
          onClick={stopAll}
          title="Parar som"
          aria-label="Parar som"
          className="hidden sm:inline-flex hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
        >
          <Square className="fill-current" />
        </Button>

        <Button
          variant="outline"
          size="icon-sm"
          onClick={resetStudio}
          title="Restaurar padrão"
          aria-label="Restaurar padrão"
          className="hidden lg:inline-flex hover:border-amber-400/45 hover:bg-amber-400/15 hover:text-amber-200"
        >
          <RotateCcw />
        </Button>

        <Button
          variant="outline"
          size="icon-sm"
          onClick={onEnterZen}
          title="Modo Zen em tela cheia (atalho: Z)"
          aria-label="Modo Zen"
          className="hidden lg:inline-flex"
        >
          <Maximize2 />
        </Button>

        <Button
          variant={audioReady ? 'outline' : 'default'}
          size="icon-sm"
          onClick={() => void startAudio()}
          title={audioReady ? 'Áudio ativo' : 'Iniciar o som neste dispositivo'}
          aria-label={audioReady ? 'Áudio ativo' : 'Ativar áudio'}
          className={
            audioReady
              ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
              : 'shadow-[0_0_16px_rgba(0,229,255,0.4)]'
          }
        >
          <Volume2 />
        </Button>

        <Button
          variant="outline"
          size="icon-sm"
          onClick={toggleRightPanel}
          aria-label={rightPanelOpen ? 'Ocultar inspetor' : 'Mostrar inspetor'}
          className="hidden lg:inline-flex"
        >
          <PanelRight />
        </Button>

        {/* Mobile/Tablet overflow menu button */}
        <Button
          variant={mobileMenuOpen ? 'secondary' : 'outline'}
          size="icon-sm"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="Abrir menu completo"
          className="lg:hidden"
        >
          {mobileMenuOpen ? <X /> : <Menu />}
        </Button>
      </div>

      {/* Mobile Full Navigation & Actions Drawer (44px min tap targets!) */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 top-14 z-50 flex flex-col bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="glass-panel studio-scroll flex max-h-[calc(100dvh-70px)] flex-col gap-3 overflow-y-auto border-x-0 border-t-0 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/prism"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-fuchsia-400/35 bg-fuchsia-500/15 px-3 text-xs font-semibold text-fuchsia-100"
              >
                <Sparkles className="size-4" /> Prism Synth
              </Link>
              <Link
                to="/gestos"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-fuchsia-400/35 bg-fuchsia-500/15 px-3 text-xs font-semibold text-fuchsia-100"
              >
                <Camera className="size-4" /> Gestos AR
              </Link>
              <Link
                to="/composer"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-100"
              >
                <ListMusic className="size-4" /> Composer
              </Link>
              <Link
                to="/lab"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-100"
              >
                <Activity className="size-4" /> Sound Lab
              </Link>
              <Link
                to="/instrumentos"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/15 px-3 text-xs font-semibold text-amber-100"
              >
                <Guitar className="size-4" /> Instrumentos
              </Link>
              <Link
                to="/cenas"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-100"
              >
                <FolderOpen className="size-4 text-cyan-300" /> Cenas
              </Link>
              <button
                type="button"
                onClick={() => {
                  void toggleAutoPlay();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-100"
              >
                {autoPlaying ? <Pause className="size-4 text-emerald-300" /> : <Play className="size-4 text-emerald-300" />}
                {autoPlaying ? 'Pausar Auto' : 'Tocar Auto'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleRecord();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 text-xs font-semibold text-rose-100"
              >
                <Circle className={recording ? 'size-4 fill-current' : 'size-4'} />
                {recording ? 'Parar WAV' : 'Gravar WAV'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAll();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-100"
              >
                <Square className="size-4 fill-current" /> Parar Tudo
              </button>
              <button
                type="button"
                onClick={() => {
                  onShare();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-100"
              >
                <Share2 className="size-4" /> Compartilhar
              </button>
              <button
                type="button"
                onClick={() => {
                  resetStudio();
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-100"
              >
                <RotateCcw className="size-4 text-amber-300" /> Restaurar
              </button>
            </div>

            <div className="border-t border-white/10 pt-3">
              <ThemeSwitcher />
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
