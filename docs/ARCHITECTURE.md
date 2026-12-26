# Architecture

The official Cloudflare Vite plugin bundles the Hono Worker and browser SPA. Wrangler `wrangler.jsonc` defines the local binding, Worker-first API routes, SPA fallback and UTC Cron. Workerd runs against local D1 state in both development and preview. React Router separates portal routes. TanStack Query keeps authenticated responses in memory only.

The Worker uses bound statements and explicit scoped reads. D1 batches make invite consumption, payment writes, report publication and attachment finalization atomic within a request. Constraints enforce database invariants when requests race. Date-only academic and billing rules are shared in `shared/domain.ts`. Server snapshots carry actual published records.

Workbox precaches the shell, static styles, icons and application bundles. Navigation fallback reserves the API, installation assets and Android release endpoints. The root manifest revalidates outside the precache. A document-head bootstrap retains the native install event across client routes. The private portal turns into an offline screen on disconnection and requests fresh data on reconnect. Three.js and Recharts are route-level dynamic imports. The local observer limits the 3D scene to visible pages. The static cap works with reduced motion, Lite mode and unavailable WebGL.

The optional Bubblewrap TWA launches the existing HTTPS portal in a compatible Android browser provider. The Worker serves release metadata, APK bytes and the package association only for a staged release. Push onboarding uses the same authenticated browser and service worker. D1 stores private readiness per device session with separate consent for each shared profile.
