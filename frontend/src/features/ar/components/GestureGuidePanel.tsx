import { Hand } from 'lucide-react';
import { DraggablePanel } from '@/features/ar/components/DraggablePanel';
import { cn } from '@/lib/utils';

export interface GestureGuideStep {
  id: string;
  label: string;
  description: string;
  accent?: string;
  active?: boolean;
}

export interface GestureGuidePanelProps {
  title: string;
  visible: boolean;
  onClose: () => void;
  steps?: GestureGuideStep[];
  defaultClassName?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Reusable, standardized, freely draggable gesture guide card for BOTH
 * desktop and mobile AR pages. Supports show/hide and pointer dragging.
 */
export function GestureGuidePanel({
  title,
  visible,
  onClose,
  steps,
  defaultClassName = 'left-3 top-3',
  className,
  children,
}: GestureGuidePanelProps) {
  if (!visible) return null;

  return (
    <DraggablePanel
      title={title}
      onClose={onClose}
      defaultClassName={defaultClassName}
      className={cn('w-52 max-w-[calc(100vw-24px)] gap-1.5 bg-black/78 p-2.5 sm:w-56', className)}
    >
      {steps ? (
        <div className="flex flex-col gap-1.5">
          {steps.map((step) => {
            const accent = step.accent ?? '#00e5ff';
            return (
              <div
                key={step.id}
                style={
                  step.active
                    ? {
                        borderColor: `${accent}cc`,
                        backgroundColor: `${accent}26`,
                      }
                    : undefined
                }
                className={cn(
                  'rounded-lg border px-2 py-1.5 text-[10.5px] leading-snug transition-colors',
                  step.active
                    ? 'text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-300',
                )}
              >
                <span className="font-semibold" style={{ color: accent }}>
                  {step.label}:{' '}
                </span>
                <span>{step.description}</span>
              </div>
            );
          })}
        </div>
      ) : (
        children
      )}
      <div className="flex items-center gap-1 pt-0.5 text-[9.5px] text-slate-500">
        <Hand className="size-3 shrink-0" />
        <span>Arraste pelo título para mover</span>
      </div>
    </DraggablePanel>
  );
}
