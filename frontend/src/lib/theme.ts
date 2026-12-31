export type StudioTheme = 'obsidian' | 'warm-analog' | 'studio-slate';

export interface ThemeOption {
  id: StudioTheme;
  label: string;
  swatch: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: 'obsidian', label: 'Obsidian Neon', swatch: '#00e5ff' },
  { id: 'warm-analog', label: 'Warm Analog', swatch: '#ff9f1c' },
  { id: 'studio-slate', label: 'Studio Slate', swatch: '#60a5fa' },
];

const THEME_STORAGE_KEY = 'sounde.theme.v1';

export function loadSavedTheme(): StudioTheme {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'warm-analog' || raw === 'studio-slate' || raw === 'obsidian') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'obsidian';
}

export function applyTheme(theme: StudioTheme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}
