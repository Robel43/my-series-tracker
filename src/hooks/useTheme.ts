import { useState, useEffect, useCallback } from 'react';
import {
  ACCENT_PRESETS,
  applyAccent,
  getAccentPreset,
  type AccentKey,
} from '@/lib/themePresets';

type Theme = 'light' | 'dark' | 'system';

const KEY_MODE = 'st-theme';
const KEY_ACCENT = 'st-accent';
const KEY_OLED = 'st-oled';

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

  // Apply mode + accent + oled together so they always stay in sync.
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = resolveDark(theme);
      root.classList.toggle('dark', dark);
      root.classList.toggle('oled', dark && oled);
      applyAccent(getAccentPreset(accent), dark);
    };
    apply();
    localStorage.setItem(KEY_MODE, theme);
    localStorage.setItem(KEY_ACCENT, accent);
    localStorage.setItem(KEY_OLED, oled ? '1' : '0');

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme, accent, oled]);

  const setAccent = useCallback((k: AccentKey) => setAccentState(k), []);
  const setOled = useCallback((v: boolean) => setOledState(v), []);

  return {
    theme,
    setTheme: setThemeState,
    accent,
    setAccent,
    oled,
    setOled,
    presets: ACCENT_PRESETS,
    isDark: resolveDark(theme),
  };
}
