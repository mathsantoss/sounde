import { ListMusic, Music2, SlidersHorizontal, Waves, Wrench } from 'lucide-react';
import { useStudioStore, type MobileTab } from '../store/useStudioStore';

const NAV_ITEMS: Array<{ id: MobileTab; label: string; icon: typeof Waves }> = [
  { id: 'stage', label: 'Palco', icon: Waves },
  { id: 'strings', label: 'Cordas', icon: ListMusic },
  { id: 'audio', label: 'Áudios', icon: Music2 },
  { id: 'inspector', label: 'Ajustes', icon: Wrench },
  { id: 'fx', label: 'FX', icon: SlidersHorizontal },
];

export function MobileNav() {
  const mobileTab = useStudioStore((s) => s.mobileTab);
  const setMobileTab = useStudioStore((s) => s.setMobileTab);
  const autoPlaying = useStudioStore((s) => s.autoPlaying);

  return (
    <nav
      aria-label="Navegação principal"
      className="glass-panel flex shrink-0 items-center justify-around border-x-0 border-b-0 px-1 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
        const active = mobileTab === id;
        const showDot = id === 'audio' && autoPlaying;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setMobileTab(id)}
            aria-current={active ? 'page' : undefined}
            className={`relative flex min-h-[44px] min-w-[56px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[10px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
              active
                ? 'bg-cyan-400/14 text-cyan-200'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
            {showDot ? (
              <span className="absolute top-1.5 right-3 h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
