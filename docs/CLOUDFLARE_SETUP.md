# Cloudflare setup for the owner

Perform this only after approving an HTTPS staging or production rollout. Choose the correct account and stay on Workers Free.

1. Open the Cloudflare dashboard and search for **D1 SQL Database**. Create a separate staging database for fictional records, or use the production name `seekers-academy-db` when approved. Copy the database UUID from its details. [Dashboard](https://dash.cloudflare.com/) · [D1 setup](https://developers.cloudflare.com/d1/get-started/)
2. Set `d1_databases[0].database_id` and the intended Workers HTTPS `APP_ORIGIN` in your deployment configuration. Keep the binding as `DB`. Confirm the `workers.dev` origin before onboarding devices. [SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) · [React Worker](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/)
3. Use `npx.cmd wrangler login` and `npx.cmd wrangler whoami` for interactive CLI access. If you choose CI later, scope its API token to the intended account and only the permissions needed for Workers and D1. Keep CI credentials in CI secrets. [Account ID](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)
4. Set the fresh temporary `OWNER_SETUP_TOKEN` and production `VAPID_PRIVATE_KEY` as Worker secrets. Wrangler carries nonsecret vars such as the VAPID public key and subject. Confirm the D1 binding in the Worker’s dashboard. [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
5. Confirm the configured UTC Cron expression in the Worker’s Triggers page. Keep the configuration as the source of truth and use the scheduled staging tests before enabling live alerts. [Cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
6. Compare latency, D1 rows written, Worker CPU and subrequests against current free limits. The local emulator verifies behavior only. [Worker limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [Local D1](https://developers.cloudflare.com/d1/best-practices/local-development/)

Dashboard labels may vary. The links are official references. No Cloudflare account or dashboard was used during local implementation.
