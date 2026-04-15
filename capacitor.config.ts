import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lovable.c86ef8753f2c4bdc9e58a5134db86e2a',
  appName: 'SeriesTracker',
  webDir: 'dist',
  // DEV ONLY: Remove server.url for production builds to use local dist/
  // For production: delete the entire "server" block below
  server: {
    url: 'https://c86ef875-3f2c-4bdc-9e58-a5134db86e2a.lovableproject.com?forceHideBadge=true',
    cleartext: true,
  },
};

export default config;
