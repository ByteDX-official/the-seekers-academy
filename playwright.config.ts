import { defineConfig } from '@playwright/test'
const state=process.env.ACADEMY_TEST_STATE
if(!state) throw new Error('Use npm run test:e2e to create an isolated development database.')
const testDir=JSON.stringify(state.replaceAll('\\','/'))
export default defineConfig({
  testDir:'tests/browser', fullyParallel:false, workers:1, timeout:110_000,
  use:{
    baseURL:'http://localhost:5173',
    launchOptions:{executablePath:process.env.ACADEMY_CHROMIUM||undefined},
    viewport:{width:1440,height:1000},
    screenshot:'off',actionTimeout:12_000,
  },
  webServer:{
    command:`node node_modules/wrangler/bin/wrangler.js dev --local --ip localhost --port 5173 --test-scheduled --config ${JSON.stringify(state.replaceAll('\\','/')+'/wrangler.json')} --persist-to ${testDir}`,
    url:'http://localhost:5173/api/auth/session',
    reuseExistingServer:false, timeout:40_000,
    stdout:'pipe',stderr:'pipe',
  },
})
