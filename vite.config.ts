import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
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
        globPatterns: ['index.html', 'assets/*.js', 'assets/*.css', 'icons/*.png', 'manifest.webmanifest', 'assets/branding/academy-mark.webp', 'assets/*latin-wght*.woff2', 'assets/noto-sans-arabic-*.woff2'],
        globIgnores: ['**/Cap-*.js', '**/MarksChart-*.js'],
        maximumFileSizeToCacheInBytes: 1800000,
      },
    }),
  ],
})
