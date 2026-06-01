// Accent color presets. Each preset defines HSL triplets (space-separated, no
// `hsl()` wrapper — Tailwind's hsl(var(--x)) consumes the raw values) for the
// primary palette in both light and dark mode. The hook applies these as
// inline CSS variables on :root at runtime so they override index.css.

export type AccentKey =
  | 'purple'
  | 'blue'
  | 'teal'
  | 'rose'
  | 'amber'
  | 'crimson';

export interface AccentVars {
  primary: string;
  primaryFg: string;
  ring: string;
  secondary: string;
  secondaryFg: string;
  accent: string;
  accentFg: string;
}

export interface AccentPreset {
  key: AccentKey;
  label: string;
  // Swatch for the settings UI — uses dark-mode primary for a vibrant chip.
  swatch: string;
  light: AccentVars;
  dark: AccentVars;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    key: 'purple',
    label: 'Purple',
    swatch: 'hsl(250 60% 62%)',
    light: {
      primary: '250 60% 52%',
      primaryFg: '0 0% 100%',
      ring: '250 60% 52%',
      secondary: '250 25% 93%',
      secondaryFg: '250 40% 30%',
      accent: '250 25% 93%',
      accentFg: '250 40% 30%',
    },
    dark: {
      primary: '250 60% 62%',
      primaryFg: '0 0% 100%',
      ring: '250 60% 62%',
      secondary: '230 15% 18%',
      secondaryFg: '210 20% 85%',
      accent: '230 15% 18%',
      accentFg: '210 20% 85%',
    },
  },
  {
    key: 'blue',
    label: 'Blue',
    swatch: 'hsl(217 91% 60%)',
    light: {
      primary: '217 91% 52%',
      primaryFg: '0 0% 100%',
      ring: '217 91% 52%',
      secondary: '217 30% 93%',
      secondaryFg: '217 50% 25%',
      accent: '217 30% 93%',
      accentFg: '217 50% 25%',
    },
    dark: {
      primary: '217 91% 60%',
      primaryFg: '0 0% 100%',
      ring: '217 91% 60%',
      secondary: '217 20% 18%',
      secondaryFg: '210 20% 85%',
      accent: '217 20% 18%',
      accentFg: '210 20% 85%',
    },
  },
  {
    key: 'teal',
    label: 'Teal',
    swatch: 'hsl(173 70% 45%)',
    light: {
      primary: '173 70% 38%',
      primaryFg: '0 0% 100%',
      ring: '173 70% 38%',
      secondary: '173 30% 92%',
      secondaryFg: '173 50% 22%',
      accent: '173 30% 92%',
      accentFg: '173 50% 22%',
    },
    dark: {
      primary: '173 70% 45%',
      primaryFg: '0 0% 100%',
      ring: '173 70% 45%',
      secondary: '180 18% 18%',
      secondaryFg: '180 20% 85%',
      accent: '180 18% 18%',
      accentFg: '180 20% 85%',
    },
  },
  {
    key: 'rose',
    label: 'Rose',
    swatch: 'hsl(340 75% 60%)',
    light: {
      primary: '340 75% 52%',
      primaryFg: '0 0% 100%',
      ring: '340 75% 52%',
      secondary: '340 35% 94%',
      secondaryFg: '340 50% 28%',
      accent: '340 35% 94%',
      accentFg: '340 50% 28%',
    },
    dark: {
      primary: '340 75% 62%',
      primaryFg: '0 0% 100%',
      ring: '340 75% 62%',
      secondary: '335 18% 18%',
      secondaryFg: '335 20% 85%',
      accent: '335 18% 18%',
      accentFg: '335 20% 85%',
    },
  },
  {
    key: 'amber',
    label: 'Amber',
    swatch: 'hsl(38 92% 55%)',
    light: {
      primary: '32 95% 48%',
      primaryFg: '0 0% 100%',
      ring: '32 95% 48%',
      secondary: '38 60% 92%',
      secondaryFg: '30 60% 25%',
      accent: '38 60% 92%',
      accentFg: '30 60% 25%',
    },
    dark: {
      primary: '38 92% 55%',
      primaryFg: '20 30% 10%',
      ring: '38 92% 55%',
      secondary: '30 15% 18%',
      secondaryFg: '30 20% 85%',
      accent: '30 15% 18%',
      accentFg: '30 20% 85%',
    },
  },
  {
    key: 'crimson',
    label: 'Crimson',
    swatch: 'hsl(0 75% 55%)',
    light: {
      primary: '0 72% 48%',
      primaryFg: '0 0% 100%',
      ring: '0 72% 48%',
      secondary: '0 35% 94%',
      secondaryFg: '0 50% 28%',
      accent: '0 35% 94%',
      accentFg: '0 50% 28%',
    },
    dark: {
      primary: '0 75% 58%',
      primaryFg: '0 0% 100%',
      ring: '0 75% 58%',
      secondary: '0 18% 18%',
      secondaryFg: '0 20% 85%',
      accent: '0 18% 18%',
      accentFg: '0 20% 85%',
    },
  },
];

export function getAccentPreset(key: string | null | undefined): AccentPreset {
  return ACCENT_PRESETS.find(p => p.key === key) ?? ACCENT_PRESETS[0];
}

export function applyAccent(preset: AccentPreset, isDark: boolean) {
  const vars = isDark ? preset.dark : preset.light;
  const root = document.documentElement;
  root.style.setProperty('--primary', vars.primary);
  root.style.setProperty('--primary-foreground', vars.primaryFg);
  root.style.setProperty('--ring', vars.ring);
  root.style.setProperty('--secondary', vars.secondary);
  root.style.setProperty('--secondary-foreground', vars.secondaryFg);
  root.style.setProperty('--accent', vars.accent);
  root.style.setProperty('--accent-foreground', vars.accentFg);
}