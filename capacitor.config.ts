import type { CapacitorConfig } from '@capacitor/cli';

// Treat anything that is not an explicit production build as dev.
// `NODE_ENV` is set to "production" automatically by `vite build` /
// `cap sync` for release builds, so the dev server block below is
// stripped out of the native bundle and the app loads exclusively
// from the local `dist/` folder.
const isDev = process.env.NODE_ENV !== 'production';

const config: CapacitorConfig = {
  appId: 'app.lovable.c86ef8753f2c4bdc9e58a5134db86e2a',
  appName: 'SeriesTracker',
  webDir: 'dist',
  // ⚠️ DEV ONLY: the `server` block below enables hot-reload from the
  // Lovable sandbox while iterating. It must NEVER ship in release builds
  // — for production we want a fully offline installed app that loads from
  // the bundled `dist/` directory only.
  //
  // Build release with: `NODE_ENV=production npm run build && npx cap sync`.
  ...(isDev
    ? {
        server: {
          url: 'https://c86ef875-3f2c-4bdc-9e58-a5134db86e2a.lovableproject.com?forceHideBadge=true',
          cleartext: true,
        },
      }
    : {}),
};

export default config;
