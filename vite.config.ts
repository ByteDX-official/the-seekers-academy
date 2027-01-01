import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

function buildRevision() {
  try {
    const revision=execFileSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
    const status=execFileSync('git',['status','--porcelain','--untracked-files=normal'],{encoding:'utf8',stdio:['ignore','pipe','ignore']})
    return status.trim()?revision+'-worktree':revision
  } catch { return 'local-build' }
}

export default defineConfig({
  define:{ __ACADEMY_BUILD__:JSON.stringify(buildRevision()) },
  build: {assetsInlineLimit:file=>/\.(?:woff2?|ttf|otf)$/iu.test(file)?false:undefined},
  server: {
    port: 5173,
    fs: { deny: ['.env', '.env.*', '.dev.vars', '.dev.vars.*', '*.{crt,pem,key}',
      '**/.git/**', '**/.wrangler/**', '**/backups/**', '**/dist/the_seekers_academy/**'] },
  },
  plugins: [
    react(), tailwind(), cloudflare({persistState: process.env.ACADEMY_TEST_STATE ? {path:process.env.ACADEMY_TEST_STATE} : true}),
    VitePWA({
      strategies: 'injectManifest', srcDir: 'src', filename: 'sw.ts',
      injectRegister: false, manifest: false,
      injectManifest: {
        globPatterns: ['index.html', 'assets/*.js', 'assets/*.css', 'icons/*.png', 'pwa-init.js', 'assets/branding/academy-mark.webp', 'assets/*latin-wght*.woff2', 'assets/noto-sans-arabic-*.woff2'],
        globIgnores: ['**/Cap-*.js', '**/MarksChart-*.js', '**/pdf-print-*.js', '**/word-*.js', '**/es-*.js', 'icons/*.apk'],
        maximumFileSizeToCacheInBytes: 1800000,
      },
    }),
  ],
})
