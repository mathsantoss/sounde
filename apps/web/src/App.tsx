import { Suspense, lazy, useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { StringListPanel } from './components/StringListPanel';
import { StringStage } from './components/StringStage';
import { StringInspector } from './components/StringInspector';
import { MasterRack } from './components/MasterRack';
import { AutoAudioPanel } from './components/AutoAudioPanel';
import { MobileNav } from './components/MobileNav';
import { useStudioStore } from './store/useStudioStore';

// Lazy-load modal to keep initial bundle smaller (vercel-react-best-practices)
const PresetsModal = lazy(() =>
  import('./components/PresetsModal').then((m) => ({ default: m.PresetsModal })),
);

export default function App() {
  const initStudio = useStudioStore((s) => s.initStudio);
  const mobileTab = useStudioStore((s) => s.mobileTab);
  const leftPanelOpen = useStudioStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useStudioStore((s) => s.rightPanelOpen);
  const presetsOpen = useStudioStore((s) => s.presetsOpen);

  useEffect(() => {
    void initStudio();
  }, [initStudio]);

  // Global keyboard shortcuts: Space (toggle auto/strum), 1-9 (pluck string)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        const state = useStudioStore.getState();
        if (state.autoPlaying) {
          state.stopTrack();
        } else {
          state.strumAll('down');
        }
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

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#06070d] text-slate-100">
      <TopBar />

      {/* Desktop cockpit layout (lg+) */}
      <main className="hidden min-h-0 flex-1 overflow-hidden lg:flex">
        {leftPanelOpen ? <StringListPanel mode="combined" /> : null}
        <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <StringStage />
        </section>
        {rightPanelOpen ? <StringInspector /> : null}
      </main>

      {/* Mobile / Tablet tab-based layout (< lg) */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:hidden">
        <div
          className={`absolute inset-0 ${
            mobileTab === 'stage' ? 'flex flex-col' : 'pointer-events-none opacity-0'
          }`}
          aria-hidden={mobileTab !== 'stage'}
        >
          <StringStage />
        </div>

        {mobileTab === 'strings' ? (
          <div className="relative z-10 h-full w-full">
            <StringListPanel mode="strings-only" />
          </div>
        ) : null}

        {mobileTab === 'audio' ? (
          <div className="glass-panel relative z-10 h-full w-full border-0">
            <AutoAudioPanel />
          </div>
        ) : null}

        {mobileTab === 'inspector' ? (
          <div className="relative z-10 h-full w-full">
            <StringInspector />
          </div>
        ) : null}

        {mobileTab === 'fx' ? (
          <div className="relative z-10 h-full w-full">
            <MasterRack layout="panel" />
          </div>
        ) : null}
      </main>

      <MasterRack layout="bar" />
      <MobileNav />

      {presetsOpen ? (
        <Suspense fallback={null}>
          <PresetsModal />
        </Suspense>
      ) : null}
    </div>
  );
}
