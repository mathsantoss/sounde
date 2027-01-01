import { Link } from 'react-router-dom';
import { ArrowLeft, Camera } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ArPageShellProps {
  title: string;
  activeMode: 'cordas' | 'acordes' | 'bateria';
  delegate: 'GPU' | 'CPU' | null;
  phase: 'idle' | 'camera' | 'loading-model' | 'ready' | 'error';
  error?: string;
  extraActions?: React.ReactNode;
  children: React.ReactNode;
}

const MODE_LINKS = [
  { id: 'cordas', label: 'Cordas', to: '/gestos/cordas' },
  { id: 'acordes', label: 'Synth', to: '/gestos/synth' },
  { id: 'bateria', label: 'Bateria', to: '/gestos/bateria' },
] as const;

export function ArPageShell({
  title,
  activeMode,
  delegate,
  phase,
  error,
  extraActions,
  children,
}: ArPageShellProps) {
  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-black text-foreground">
      <header className="glass-panel z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-2.5 pt-[env(safe-area-inset-top)] sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="outline" size="icon-sm" asChild aria-label="Voltar ao Hub de Gestos">
            <Link to="/gestos">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="flex min-w-0 items-center gap-1.5">
            <Camera className="size-4 shrink-0 text-fuchsia-300" />
            <span className="font-display truncate text-xs font-bold sm:text-sm">{title}</span>
          </div>
        </div>

        <nav
          aria-label="Recursos AR"
          className="hidden items-center gap-1 rounded-lg border border-border bg-black/45 p-0.5 sm:flex"
        >
          {MODE_LINKS.map((link) => (
            <Link
              key={link.id}
              to={link.to}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors',
                activeMode === link.id
                  ? 'bg-primary/20 text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <Badge
            variant={delegate ? 'success' : 'outline'}
            className="hidden min-w-[44px] justify-center font-mono-tech sm:inline-flex"
          >
            {delegate ?? '...'}
          </Badge>
          {extraActions}
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {children}

        {phase === 'loading-model' && !error ? (
          <div className="pointer-events-none absolute left-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-20 rounded-full border border-cyan-400/40 bg-black/75 px-3 py-1 font-mono-tech text-[11px] text-cyan-200 backdrop-blur-sm lg:bottom-14">
            Carregando tracking de mãos...
          </div>
        ) : null}

        {error ? (
          <div className="absolute inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-30 rounded-xl border border-rose-400/40 bg-black/85 p-3 text-center backdrop-blur-sm sm:inset-x-auto sm:left-4 sm:max-w-md sm:text-left lg:bottom-14">
            <p className="text-xs font-semibold text-rose-300">{error}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
