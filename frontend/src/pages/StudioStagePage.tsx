import { useCallback, useEffect, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import { toast } from 'sonner';
import { sharedAudioEngine, sharedWavRecorder } from '@sounde/audio-engine';
import { AutoAudioPanel } from '@/components/AutoAudioPanel';
import { MasterRack } from '@/components/MasterRack';
import { MobileNav } from '@/components/MobileNav';
import { StringInspector } from '@/components/StringInspector';
import { StringListPanel } from '@/components/StringListPanel';
import { StringStage } from '@/components/StringStage';
import { TopBar } from '@/components/TopBar';
import { buildShareUrl, parseSceneFromHash } from '@/modules/share/sceneUrl';
import { useStudioStore } from '@/store/useStudioStore';

export function StudioStagePage() {
  const initStudio = useStudioStore((s) => s.initStudio);
  const mobileTab = useStudioStore((s) => s.mobileTab);
  const leftPanelOpen = useStudioStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useStudioStore((s) => s.rightPanelOpen);

  const [zenMode, setZenMode] = useState(false);
  const [recording, setRecording] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    void initStudio();
    const shared = parseSceneFromHash(window.location.hash);
    if (shared) {
      useStudioStore.getState().loadScene({
        id: 'shared-url',
        name: shared.name,
        description: 'Cena carregada via link compartilhado',
        category: 'custom',
        strings: shared.strings,
        master: shared.master,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        builtIn: false,
      });
    }

    const unlockOnGesture = () => {
      const st = useStudioStore.getState();
      sharedAudioEngine.unlockSync(st.master);
      if (!st.audioReady) void st.startAudio();
      if (sharedAudioEngine.isReady()) {
        window.removeEventListener('touchstart', unlockOnGesture);
        window.removeEventListener('touchend', unlockOnGesture);
        window.removeEventListener('pointerdown', unlockOnGesture);
        window.removeEventListener('click', unlockOnGesture);
      }
    };

    window.addEventListener('touchstart', unlockOnGesture, { passive: true });
    window.addEventListener('touchend', unlockOnGesture, { passive: true });
    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('click', unlockOnGesture, { passive: true });

    return () => {
      window.removeEventListener('touchstart', unlockOnGesture);
      window.removeEventListener('touchend', unlockOnGesture);
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('click', unlockOnGesture);
    };
  }, [initStudio]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Escape') {
        setZenMode(false);
        return;
      }
      if (e.key === 'z' || e.key === 'Z') {
        setZenMode((prev) => !prev);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        const state = useStudioStore.getState();
        if (state.autoPlaying) state.stopTrack();
        else state.strumAll('down');
        return;
      }
      if (e.key >= '1' && e.key <= '9') {
        const index = Number(e.key) - 1;
        const state = useStudioStore.getState();
        const str = state.strings[index];
        if (str) {
          state.pluckString(str.id, 0.88, 0.5);
          state.selectString(str.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleRecord = useCallback(() => {
    const state = useStudioStore.getState();
    if (!recording) {
      sharedAudioEngine.unlockSync(state.master);
      const ctx = sharedAudioEngine.getAudioContext();
      const tap = sharedAudioEngine.getRecordTapNode();
      if (!ctx || !tap) {
        toast.error('Ative o áudio antes de iniciar a gravação.');
        return;
      }
      sharedWavRecorder.start(ctx, tap);
      setRecording(true);
      toast.info('Gravação WAV iniciada.');
    } else {
      const blob = sharedWavRecorder.stop();
      setRecording(false);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sounde-session-${Date.now()}.wav`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Sessão salva em WAV.');
      }
    }
  }, [recording]);

  const handleShare = useCallback(() => {
    const { activeSceneName, strings, master } = useStudioStore.getState();
    const url = buildShareUrl(activeSceneName, strings, master);
    void navigator.clipboard?.writeText(url);
    window.history.replaceState(null, '', url);
    setShareCopied(true);
    toast.success('Link da cena copiado.');
    window.setTimeout(() => setShareCopied(false), 1800);
  }, []);

  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-background text-foreground">
      {!zenMode ? (
        <TopBar
          recording={recording}
          onToggleRecord={handleToggleRecord}
          shareCopied={shareCopied}
          onShare={handleShare}
          onEnterZen={() => setZenMode(true)}
        />
      ) : null}

      {zenMode ? (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          aria-label="Sair do Modo Zen"
          className="glass-panel fixed right-3 top-3 z-40 flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-white"
        >
          <Minimize2 className="size-3.5 text-cyan-300" />
          Sair do Zen (Esc)
        </button>
      ) : null}

      <main className="hidden min-h-0 flex-1 overflow-hidden lg:flex">
        {!zenMode && leftPanelOpen ? <StringListPanel mode="combined" /> : null}
        <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <StringStage />
        </section>
        {!zenMode && rightPanelOpen ? <StringInspector /> : null}
      </main>

      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:hidden">
        <div
          className={`absolute inset-0 ${
            zenMode || mobileTab === 'stage' ? 'flex flex-col' : 'pointer-events-none opacity-0'
          }`}
          aria-hidden={!zenMode && mobileTab !== 'stage'}
        >
          <StringStage />
        </div>

        {!zenMode && mobileTab === 'strings' ? (
          <div className="relative z-10 h-full w-full">
            <StringListPanel mode="strings-only" />
          </div>
        ) : null}

        {!zenMode && mobileTab === 'audio' ? (
          <div className="glass-panel relative z-10 h-full w-full border-0">
            <AutoAudioPanel />
          </div>
        ) : null}

        {!zenMode && mobileTab === 'inspector' ? (
          <div className="relative z-10 h-full w-full">
            <StringInspector />
          </div>
        ) : null}

        {!zenMode && mobileTab === 'fx' ? (
          <div className="relative z-10 h-full w-full">
            <MasterRack layout="panel" />
          </div>
        ) : null}
      </main>

      {!zenMode ? <MasterRack layout="bar" /> : null}
      {!zenMode ? <MobileNav /> : null}
    </div>
  );
}
