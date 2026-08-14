/**
 * 外观偏好（FRONTEND-SPEC §3.4 SettingsPage）：主题 / 字号 / 密度 / 对比。
 * 状态写回 <html> 的 data-* 属性，由 src/index.css 的四态 token 层消费；
 * 持久化到 localStorage，与 main.tsx 的首屏防闪烁注入保持同一组 key。
 */
import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark';
export type FontScale = 'normal' | 'large';
export type Density = 'normal' | 'compact';
export type Contrast = 'normal' | 'high';

interface UiState {
  theme: ThemeMode;
  fontscale: FontScale;
  density: Density;
  contrast: Contrast;
  setTheme: (value: ThemeMode) => void;
  toggleTheme: () => void;
  setFontScale: (value: FontScale) => void;
  setDensity: (value: Density) => void;
  setContrast: (value: Contrast) => void;
}

function read<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const value = localStorage.getItem(key) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function apply(key: string, value: string): void {
  if (typeof document !== 'undefined') document.documentElement.dataset[key] = value;
  try {
    localStorage.setItem(key, value);
  } catch {
    // 隐私模式下写入失败仅影响记忆偏好，不影响当前会话生效
  }
}

const prefersDark = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;

export const useUiStore = create<UiState>((set, get) => ({
  theme: read<ThemeMode>('theme', prefersDark() ? 'dark' : 'light', ['light', 'dark']),
  fontscale: read<FontScale>('fontscale', 'normal', ['normal', 'large']),
  density: read<Density>('density', 'normal', ['normal', 'compact']),
  contrast: read<Contrast>('contrast', 'normal', ['normal', 'high']),

  setTheme(value) {
    apply('theme', value);
    set({ theme: value });
  },
  toggleTheme() {
    get().setTheme(get().theme === 'dark' ? 'light' : 'dark');
  },
  setFontScale(value) {
    apply('fontscale', value);
    set({ fontscale: value });
  },
  setDensity(value) {
    apply('density', value);
    set({ density: value });
  },
  setContrast(value) {
    apply('contrast', value);
    set({ contrast: value });
  },
}));

/** 首帧把 store 里的偏好同步到 <html>（main.tsx 已做防闪烁注入，这里保证一致）。 */
export function syncUiAttributes(): void {
  const { theme, fontscale, density, contrast } = useUiStore.getState();
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.fontscale = fontscale;
  root.dataset.density = density;
  root.dataset.contrast = contrast;
}
