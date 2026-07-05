import { useState, useEffect, useCallback } from 'react';
import {
  ACCENT_PRESETS,
  applyAccent,
  getAccentPreset,
  buildCustomPreset,
  type AccentKey,
} from '@/lib/themePresets';

type Theme = 'light' | 'dark' | 'system';

const KEY_MODE = 'st-theme';
const KEY_ACCENT = 'st-accent';
const KEY_OLED = 'st-oled';
const KEY_CUSTOM = 'st-accent-custom';
const DEFAULT_CUSTOM = '#8b5cf6';

function isSystemDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveDark(mode: Theme) {
  return mode === 'system' ? isSystemDark() : mode === 'dark';
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(
    () => (localStorage.getItem(KEY_MODE) as Theme) || 'system'
  );
  const [accent, setAccentState] = useState<AccentKey>(
    () => (localStorage.getItem(KEY_ACCENT) as AccentKey) || 'purple'
  );
  const [oled, setOledState] = useState<boolean>(
    () => localStorage.getItem(KEY_OLED) === '1'
  );
  const [customHex, setCustomHexState] = useState<string>(
    () => localStorage.getItem(KEY_CUSTOM) || DEFAULT_CUSTOM
  );

  // Apply mode + accent + oled together so they always stay in sync.
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = resolveDark(theme);
      root.classList.toggle('dark', dark);
      root.classList.toggle('oled', dark && oled);
      const preset = accent === 'custom'
        ? buildCustomPreset(customHex)
        : getAccentPreset(accent);
      applyAccent(preset, dark);
    };
    apply();
    localStorage.setItem(KEY_MODE, theme);
    localStorage.setItem(KEY_ACCENT, accent);
    localStorage.setItem(KEY_OLED, oled ? '1' : '0');
    localStorage.setItem(KEY_CUSTOM, customHex);

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme, accent, oled, customHex]);

  const setAccent = useCallback((k: AccentKey) => setAccentState(k), []);
  const setOled = useCallback((v: boolean) => setOledState(v), []);
  const setCustomHex = useCallback((v: string) => setCustomHexState(v), []);

  return {
    theme,
    setTheme: setThemeState,
    accent,
    setAccent,
    oled,
    setOled,
    customHex,
    setCustomHex,
    presets: ACCENT_PRESETS,
    isDark: resolveDark(theme),
  };
}
