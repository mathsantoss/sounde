import { useMemo } from 'react';
import type { PrismTheme } from '../chordParser';

const BLACK_KEY_CLASSES = new Set([1, 3, 6, 8, 10]);

export interface PrismPianoBarProps {
  activeMidis: number[];
  theme: PrismTheme;
  startMidi?: number;
  endMidi?: number;
}

/**
 * Glowing mini piano keyboard synchronized with the active chord's voice colors.
 */
export function PrismPianoBar({
  activeMidis,
  theme,
  startMidi = 48,
  endMidi = 84,
}: PrismPianoBarProps) {
  const colorMap = useMemo(() => {
    const map = new Map<number, string>();
    const sorted = [...activeMidis].sort((a, b) => a - b);
    sorted.forEach((m, idx) => {
      map.set(m, theme.voiceColors[idx % theme.voiceColors.length]);
    });
    return map;
  }, [activeMidis, theme]);

  const whiteKeys = useMemo(() => {
    const arr: number[] = [];
    for (let m = startMidi; m <= endMidi; m++) {
      if (!BLACK_KEY_CLASSES.has(m % 12)) arr.push(m);
    }
    return arr;
  }, [startMidi, endMidi]);

  const whiteCount = whiteKeys.length;

  return (
    <div
      className="relative flex h-14 w-full select-none overflow-hidden rounded-lg border border-white/10 bg-[#05070e]/90 sm:h-16"
      aria-label="Teclado Prism Synth"
    >
      {whiteKeys.map((midi) => {
        const glow = colorMap.get(midi);
        return (
          <div
            key={midi}
            className="relative h-full flex-1 border-r border-white/10 transition-[background-color,box-shadow] duration-150 last:border-r-0"
            style={
              glow
                ? {
                    background: `linear-gradient(180deg, ${glow} 0%, ${glow}99 58%, rgba(15,23,42,0.5) 100%)`,
                    boxShadow: `0 0 18px ${glow}99 inset, 0 0 14px ${glow}88`,
                  }
                : { backgroundColor: 'rgba(15, 23, 42, 0.52)' }
            }
          />
        );
      })}

      {/* Black keys layered cleanly */}
      {whiteKeys.map((midi, idx) => {
        const sharp = midi + 1;
        if (!BLACK_KEY_CLASSES.has(sharp % 12) || sharp > endMidi) return null;
        const glow = colorMap.get(sharp);
        const leftPct = ((idx + 0.68) / whiteCount) * 100;
        const widthPct = (0.64 / whiteCount) * 100;
        return (
          <div
            key={sharp}
            className="pointer-events-none absolute top-0 h-[62%] rounded-b-[3px] border border-white/10 transition-[background-color,box-shadow] duration-150"
            style={{
              left: `${leftPct}%`,
              width: `${widthPct}%`,
              ...(glow
                ? {
                    background: `linear-gradient(180deg, ${glow} 0%, ${glow}cc 80%)`,
                    boxShadow: `0 0 14px ${glow}`,
                  }
                : { backgroundColor: '#05060b' }),
            }}
          />
        );
      })}
    </div>
  );
}
