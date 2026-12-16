import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'tests/browser', fullyParallel:false, workers:1, timeout:110_000,
  use:{
    baseURL:'http://localhost:5173',
    launchOptions:{executablePath:process.env.ACADEMY_CHROMIUM||undefined},
    viewport:{width:1440,height:1000},
    screenshot:'only-on-failure',
  },
  webServer:{
    command:'node node_modules/vite/bin/vite.js preview --host localhost --port 5173 --strictPort --bypass-lock',
    url:'http://localhost:5173/api/auth/session',
    reuseExistingServer:false, timeout:40_000,
    stdout:'pipe',stderr:'pipe',
  },
})
