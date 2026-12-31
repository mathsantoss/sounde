import { useEffect, useState } from 'react';
import { Palette } from 'lucide-react';
import { THEME_OPTIONS, applyTheme, loadSavedTheme, type StudioTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<StudioTheme>(() => loadSavedTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  if (compact) {
    const cycle = () => {
      const idx = THEME_OPTIONS.findIndex((t) => t.id === theme);
      setTheme(THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length].id);
    };
    const current = THEME_OPTIONS.find((t) => t.id === theme) ?? THEME_OPTIONS[0];
    return (
      <button
        type="button"
        onClick={cycle}
        title={`Tema atual: ${current.label} (clique para alternar)`}
        aria-label={`Alternar tema (${current.label})`}
        className="flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2 text-[11px] font-medium text-slate-200 hover:bg-white/10"
      >
        <span className="size-2.5 rounded-full" style={{ backgroundColor: current.swatch }} />
        <Palette className="size-3" />
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
        <Palette className="size-3" />
        <span>Tema Visual</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {THEME_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            className={cn(
              'flex min-h-[38px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-medium transition-colors',
              theme === opt.id
                ? 'border-primary/60 bg-primary/18 text-white'
                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10 hover:text-slate-200',
            )}
          >
            <span className="size-2.5 rounded-full" style={{ backgroundColor: opt.swatch }} />
            <span className="truncate">{opt.label.split(' ')[0]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
