import type { CapacitorConfig } from '@capacitor/cli';

const isDev = process.env.NODE_ENV === 'development';

const config: CapacitorConfig = {
  appId: 'app.lovable.c86ef8753f2c4bdc9e58a5134db86e2a',
  appName: 'SeriesTracker',
  webDir: 'dist',
  // ⚠️ DEV ONLY: The server block below enables hot-reload from the Lovable
  // sandbox during development. It must NEVER be present in release/production
  // builds. For release builds, Capacitor loads from the local `dist/` folder
  // specified by `webDir` above — which is what makes the app fully offline.
  ...(isDev && {
    server: {
      url: 'https://c86ef875-3f2c-4bdc-9e58-a5134db86e2a.lovableproject.com?forceHideBadge=true',
      cleartext: true,
    },
  }),
};

export default config;
