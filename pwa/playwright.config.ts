import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir:'./tests', testMatch:'**/*.spec.ts', fullyParallel:true,
  reporter: 'line', timeout: 90000,
  use:{serviceWorkers:'allow',actionTimeout:12000,navigationTimeout:20000},
  projects:[
    {name:'chromium',use:{...devices['Desktop Chrome'],viewport:{width:390,height:844},...(process.env.SYSTEM_CHROMIUM?{launchOptions:{executablePath:process.env.SYSTEM_CHROMIUM}}:{})}},
    {name:'firefox',use:{...devices['Desktop Firefox']}},
    {name:'webkit',use:{...devices['Desktop Safari'],viewport:{width:390,height:844}}}
  ]
});
