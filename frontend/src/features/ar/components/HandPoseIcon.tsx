import { cn } from '@/lib/utils';

export type HandPoseType =
  | 'fist'
  | 'one'
  | 'two'
  | 'three'
  | 'four'
  | 'open'
  | 'rock'
  | 'ily'
  | 'pinch'
  | 'thumb'
  | 'tilt'
  | 'height';

export interface HandPoseIconProps {
  pose: HandPoseType;
  label?: string;
  sublabel?: string;
  color?: string;
  mirror?: boolean;
  active?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Custom organized SVG hand-pose illustrations for Gesture Synth & AR guides.
 * Supports left/right mirroring and live `active` highlight state.
 */
export function HandPoseIcon({
  pose,
  label,
  sublabel,
  color = '#00e5ff',
  mirror = false,
  active = false,
  compact = false,
  className,
}: HandPoseIconProps) {
  const isUp = (id: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky') => {
    switch (pose) {
      case 'one':
        return id === 'index';
      case 'two':
        return id === 'index' || id === 'middle';
      case 'three':
        return id === 'index' || id === 'middle' || id === 'ring';
      case 'four':
        return id !== 'thumb';
      case 'open':
      case 'height':
      case 'tilt':
        return true;
      case 'rock':
        return id === 'index' || id === 'pinky';
      case 'ily':
        return id === 'thumb' || id === 'index' || id === 'pinky';
      case 'thumb':
        return id === 'thumb';
      case 'pinch':
        return id === 'middle' || id === 'ring' || id === 'pinky';
      case 'fist':
      default:
        return false;
    }
  };

  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg border px-1.5 py-1 transition-[background-color,border-color,transform] duration-100',
        active
          ? 'border-white/50 bg-white/15 scale-[1.03]'
          : 'border-transparent bg-transparent',
        className,
      )}
      style={active ? { borderColor: `${color}aa`, boxShadow: `0 0 12px ${color}33` } : undefined}
    >
      <svg
        viewBox="0 0 48 52"
        className={cn(compact ? 'size-6' : 'size-8', 'shrink-0', mirror && '-scale-x-100')}
        fill="none"
        aria-hidden="true"
      >
        <g transform={pose === 'tilt' ? 'rotate(-16 24 28)' : undefined}>
          {/* Palm */}
          <rect
            x="13"
            y="22"
            width="22"
            height="20"
            rx="7"
            fill={`${color}${active ? '44' : '20'}`}
            stroke={color}
            strokeWidth="2"
          />

          {/* Thumb */}
          {pose === 'pinch' ? (
            <path
              d="M13 31 C8 27, 11 19, 19 18"
              stroke="#ffbe0b"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          ) : (
            <line
              x1="13"
              y1="30"
              x2={isUp('thumb') ? 5 : 12}
              y2={isUp('thumb') ? 21 : 27}
              stroke={isUp('thumb') ? color : `${color}45`}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          )}

          {/* Index */}
          {pose === 'pinch' ? (
            <path
              d="M18 22 C17 15, 22 14, 21 18"
              stroke="#ffbe0b"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          ) : (
            <line
              x1="18"
              y1="22"
              x2="18"
              y2={isUp('index') ? 6 : 18}
              stroke={isUp('index') ? color : `${color}40`}
              strokeWidth="3.4"
              strokeLinecap="round"
            />
          )}

          {/* Middle */}
          <line
            x1="23.5"
            y1="22"
            x2="23.5"
            y2={isUp('middle') ? 5 : 18}
            stroke={isUp('middle') ? color : `${color}40`}
            strokeWidth="3.4"
            strokeLinecap="round"
          />

          {/* Ring */}
          <line
            x1="29"
            y1="22"
            x2="29"
            y2={isUp('ring') ? 7 : 18}
            stroke={isUp('ring') ? color : `${color}40`}
            strokeWidth="3.4"
            strokeLinecap="round"
          />

          {/* Pinky */}
          <line
            x1="34"
            y1="24"
            x2="34"
            y2={isUp('pinky') ? 10 : 20}
            stroke={isUp('pinky') ? color : `${color}40`}
            strokeWidth="3"
            strokeLinecap="round"
          />

          {pose === 'pinch' ? <circle cx="20" cy="18" r="3" fill="#ffbe0b" /> : null}
        </g>

        {pose === 'height' ? (
          <path
            d="M42 12 L42 36 M39 15 L42 12 L45 15 M39 33 L42 36 L45 33"
            stroke="#ffbe0b"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {pose === 'tilt' ? (
          <path
            d="M10 10 Q24 2 38 10"
            stroke="#ffbe0b"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeDasharray="2 2"
          />
        ) : null}
      </svg>

      {label ? (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[11px] font-semibold text-white">{label}</div>
          {sublabel ? (
            <div className="truncate text-[9.5px] text-slate-400">{sublabel}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
