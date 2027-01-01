import { useState } from 'react';
import { Hand, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface VirtualMenuItem {
  id: string;
  label: string;
  value: string;
  accent?: string;
  active?: boolean;
  onSelect: () => void;
}

export interface DualHandVirtualMenuProps {
  leftTitle: string;
  rightTitle: string;
  leftItems: VirtualMenuItem[];
  rightItems: VirtualMenuItem[];
  footer?: React.ReactNode;
}

/**
 * Independent Left & Right hand virtual menus for AR mode pages.
 * - Desktop / landscape: anchored glass rails on left and right edges.
 * - Mobile portrait: compact collapsible dual-tab bottom bar so the camera stays clear.
 */
export function DualHandVirtualMenu({
  leftTitle,
  rightTitle,
  leftItems,
  rightItems,
  footer,
}: DualHandVirtualMenuProps) {
  const [mobileOpen, setMobileOpen] = useState<'none' | 'left' | 'right'>('none');

  return (
    <>
      {/* Desktop Left Hand Menu */}
      <aside
        aria-label={leftTitle}
        className="pointer-events-auto absolute left-3 top-3 z-20 hidden w-44 flex-col gap-1.5 rounded-2xl border border-cyan-400/25 bg-black/72 p-2.5 backdrop-blur-md lg:flex"
      >
        <div className="flex items-center gap-1.5 border-b border-white/10 pb-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-cyan-300">
          <Hand className="size-3 -scale-x-100" />
          <span>{leftTitle}</span>
        </div>
        <div className="flex flex-col gap-1.5">
          {leftItems.map((item) => (
            <MenuActionButton key={item.id} item={item} />
          ))}
        </div>
      </aside>

      {/* Desktop Right Hand Menu */}
      <aside
        aria-label={rightTitle}
        className="pointer-events-auto absolute right-3 top-28 z-20 hidden w-44 flex-col gap-1.5 rounded-2xl border border-fuchsia-400/25 bg-black/72 p-2.5 backdrop-blur-md lg:flex"
      >
        <div className="flex items-center gap-1.5 border-b border-white/10 pb-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-fuchsia-300">
          <Hand className="size-3" />
          <span>{rightTitle}</span>
        </div>
        <div className="flex flex-col gap-1.5">
          {rightItems.map((item) => (
            <MenuActionButton key={item.id} item={item} />
          ))}
        </div>
        {footer ? <div className="border-t border-white/10 pt-2">{footer}</div> : null}
      </aside>

      {/* Mobile Portrait Bottom Sheet Controls */}
      <div className="pointer-events-auto fixed inset-x-0 bottom-0 z-30 flex flex-col gap-1.5 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        {mobileOpen !== 'none' ? (
          <div className="flex max-h-[45dvh] flex-col gap-2 overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-[#090d1b]/95 p-3 backdrop-blur-md">
            <div className="grid grid-cols-2 gap-1.5">
              {(mobileOpen === 'left' ? leftItems : rightItems).map((item) => (
                <MenuActionButton key={item.id} item={item} />
              ))}
            </div>
            {mobileOpen === 'right' && footer ? (
              <div className="border-t border-white/10 pt-2">{footer}</div>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen((cur) => (cur === 'left' ? 'none' : 'left'))}
            className={cn(
              'flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border px-3 text-xs font-semibold transition-colors active:scale-[0.98]',
              mobileOpen === 'left'
                ? 'border-cyan-400/55 bg-cyan-400/20 text-cyan-100'
                : 'border-white/15 bg-black/75 text-slate-200',
            )}
          >
            <span className="flex items-center gap-1.5">
              <Hand className="size-3.5 -scale-x-100 text-cyan-300" />
              Mão Esq.
            </span>
            {mobileOpen === 'left' ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((cur) => (cur === 'right' ? 'none' : 'right'))}
            className={cn(
              'flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border px-3 text-xs font-semibold transition-colors active:scale-[0.98]',
              mobileOpen === 'right'
                ? 'border-fuchsia-400/55 bg-fuchsia-400/20 text-fuchsia-100'
                : 'border-white/15 bg-black/75 text-slate-200',
            )}
          >
            <span className="flex items-center gap-1.5">
              <Hand className="size-3.5 text-fuchsia-300" />
              Mão Dir.
            </span>
            {mobileOpen === 'right' ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
          </button>
        </div>
      </div>
    </>
  );
}

function MenuActionButton({ item }: { item: VirtualMenuItem }) {
  const accent = item.accent ?? '#00e5ff';
  return (
    <button
      type="button"
      onClick={item.onSelect}
      className={cn(
        'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-[background-color,border-color,transform] duration-100 active:scale-[0.97]',
        item.active
          ? 'border-white/35 bg-white/15 text-white'
          : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10',
      )}
      style={item.active ? { borderColor: `${accent}88` } : undefined}
    >
      <span className="truncate font-medium">{item.label}</span>
      <span className="shrink-0 font-mono-tech text-[10px] font-bold" style={{ color: accent }}>
        {item.value}
      </span>
    </button>
  );
}
