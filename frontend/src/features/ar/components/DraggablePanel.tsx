import { useRef, useState } from 'react';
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
 * Reusable pointer-draggable floating panel for AR settings/controls.
 * Works with both mouse and touch, includes a drag handle header and a
 * one-click reset position button.
 */
export function DraggablePanel({
  title,
  onClose,
  className,
  defaultClassName = 'right-3 top-14',
  children,
}: DraggablePanelProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only drag from the header handle itself, not buttons inside it
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!startRef.current) return;
    const dx = e.clientX - startRef.current.px;
    const dy = e.clientY - startRef.current.py;
    setOffset({
      x: startRef.current.ox + dx,
      y: startRef.current.oy + dy,
    });
  };

  const onPointerUp = () => {
    startRef.current = null;
    setDragging(false);
  };

  const hasMoved = offset.x !== 0 || offset.y !== 0;

  return (
    <div
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
      className={cn(
        'pointer-events-auto absolute z-40 flex w-72 flex-col gap-3 rounded-2xl border border-white/15 bg-[#070b18]/92 p-3.5 shadow-2xl backdrop-blur-lg',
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
          'flex select-none items-center justify-between border-b border-white/10 pb-2 touch-none',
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
              className="cursor-pointer rounded p-1 text-slate-400 hover:bg-white/10 hover:text-cyan-200"
              aria-label="Resetar posição da janela"
              title="Voltar à posição inicial"
            >
              <RotateCcw className="size-3" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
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
