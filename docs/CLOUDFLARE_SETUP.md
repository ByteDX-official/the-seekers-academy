# Cloudflare setup for the owner

Perform this only after approving an HTTPS staging or production rollout. Choose the correct account and stay on Workers Free.

1. Open the Cloudflare dashboard and search for **D1 SQL Database**. Create a separate staging database for fictional records, or use the production name `seekers-academy-db` when approved. Copy the database UUID from its details. [Dashboard](https://dash.cloudflare.com/) · [D1 setup](https://developers.cloudflare.com/d1/get-started/)
2. Set `d1_databases[0].database_id` and the intended Workers HTTPS `APP_ORIGIN` in your deployment configuration. Keep the binding as `DB`. Confirm the `workers.dev` origin before onboarding devices. [SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) · [React Worker](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/)
3. Use `npx.cmd wrangler login` and `npx.cmd wrangler whoami` for interactive CLI access. If you choose CI later, scope its API token to the intended account and only the permissions needed for Workers and D1. Keep CI credentials in CI secrets. [Account ID](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)
4. Set the fresh temporary `OWNER_SETUP_TOKEN` and production `VAPID_PRIVATE_KEY` as Worker secrets. Wrangler carries nonsecret vars such as the VAPID public key and subject. Confirm the D1 binding in the Worker’s dashboard. [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
5. Confirm the configured UTC Cron expression in the Worker’s Triggers page. Keep the configuration as the source of truth and use the scheduled staging tests before enabling live alerts. [Cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
6. Compare latency, D1 rows written, Worker CPU and subrequests against current free limits. The local emulator verifies behavior only. [Worker limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [Local D1](https://developers.cloudflare.com/d1/best-practices/local-development/)

Dashboard labels may vary. The links are official references. No Cloudflare account or dashboard was used during local implementation.

## Configuration for the pre-deployment branch

No new service or binding is needed for shared profiles, school diary or custom messages. Use the existing Worker, Assets binding, D1 binding and Cron. The platform should serve the built assets and same-origin API on the exact HTTPS origin configured for passkeys. Apply the additive migration only after the Owner authorizes the environment and verifies its private backup.

| Variable | Local and eventual staging use |
| --- | --- |
| `APP_ENV` | `development` locally. Use `production` with the authorized HTTPS staging or production origin to require secure cookies. |
| `APP_ORIGIN` | Keep `http://localhost:5173` for the laptop pilot. Supply the exact HTTPS origin for the eventual environment. |
| `ACADEMY_TIMEZONE` | Keep `Asia/Karachi` for Academy reporting and billing dates. |
| `OWNER_SETUP_TOKEN` | One-time bootstrap secret for a new environment. Existing activated checkouts keep their configuration and passkeys. |
| `PUSH_ENABLED` | `false` for local in-app testing. Set `true` only where opted-in device testing has been authorized and VAPID is configured. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Persist a stable key pair per environment and set a valid HTTPS or `mailto:` subject. Store private key material as a secret and keep it out of Git. |
| `DB` and `ASSETS` | Keep the local D1 placeholder configuration on this branch. An owner-authorized environment binds its own D1 database and serves the existing build assets. |

Review current Worker and D1 free-tier limits and measure the expected audience, attachment traffic, scheduled work, and Worker requests during staging. Check [the physical-device and restore gates](PRE_DEPLOYMENT_CHECKLIST.md) before enabling Web Push for real users.
