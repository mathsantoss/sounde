import { useEffect, useRef, useState } from 'react';
import { GripHorizontal, RotateCcw, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DraggablePanelProps {
  title: string;
  onClose: () => void;
  className?: string;
  defaultClassName?: string;
  children: React.ReactNode;
}

/**
 * Pure helper to clamp a draggable panel offset so it can never be dragged
 * off-screen on small mobile viewports or after window resize.
 */
export function clampPanelOffset(
  offset: { x: number; y: number },
  baseRect: { left: number; top: number; width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
): { x: number; y: number } {
  const minX = margin - baseRect.left;
  const maxX = Math.max(minX, viewport.width - margin - baseRect.width - baseRect.left);
  const minY = margin - baseRect.top;
  const maxY = Math.max(minY, viewport.height - margin - Math.min(baseRect.height, 120) - baseRect.top);
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, offset.x))),
    y: Math.round(Math.max(minY, Math.min(maxY, offset.y))),
  };
}

/**
 * Reusable pointer-draggable floating panel for AR settings/controls.
 * Works with both mouse and touch, clamps to the visible viewport, and
 * includes a drag handle header + one-click reset position button.
 */
export function DraggablePanel({
  title,
  onClose,
  className,
  defaultClassName = 'right-3 top-14',
  children,
}: DraggablePanelProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const onResize = () => {
      const el = panelRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setOffset((prev) =>
        clampPanelOffset(
          prev,
          { left: rect.left - prev.x, top: rect.top - prev.y, width: rect.width, height: rect.height },
          { width: window.innerWidth, height: window.innerHeight },
        ),
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!startRef.current) return;
    const dx = e.clientX - startRef.current.px;
    const dy = e.clientY - startRef.current.py;
    const raw = { x: startRef.current.ox + dx, y: startRef.current.oy + dy };
    const el = panelRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      setOffset(
        clampPanelOffset(
          raw,
          { left: rect.left - offset.x, top: rect.top - offset.y, width: rect.width, height: rect.height },
          { width: window.innerWidth, height: window.innerHeight },
        ),
      );
    } else {
      setOffset(raw);
    }
  };

  const onPointerUp = () => {
    startRef.current = null;
    setDragging(false);
  };

  const hasMoved = offset.x !== 0 || offset.y !== 0;

  return (
    <div
      ref={panelRef}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
      className={cn(
        'pointer-events-auto absolute z-40 flex max-h-[calc(100dvh-132px)] w-72 max-w-[calc(100vw-16px)] flex-col gap-3 overflow-y-auto rounded-2xl border border-white/15 bg-[#070b18]/94 p-3.5 shadow-2xl backdrop-blur-lg studio-scroll',
        dragging && 'ring-1 ring-cyan-400/50',
        defaultClassName,
        className,
      )}
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={cn(
          'sticky top-0 z-10 -mx-1 flex select-none items-center justify-between border-b border-white/10 bg-[#070b18]/90 px-1 pb-2 touch-none',
          dragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
        title="Arraste para mover esta janela"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <GripHorizontal className="size-3.5 shrink-0 text-slate-400" />
          <span className="truncate font-display text-xs font-bold uppercase tracking-wider text-white">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          {hasMoved ? (
            <button
              type="button"
              onClick={() => setOffset({ x: 0, y: 0 })}
              className="cursor-pointer rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-cyan-200"
              aria-label="Resetar posição da janela"
              title="Voltar à posição inicial"
            >
              <RotateCcw className="size-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Fechar janela"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {children}
    </div>
  );
}
