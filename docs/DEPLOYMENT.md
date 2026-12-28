# Deployment and rollback

For the current production service, follow the [Android and web release runbook](PRODUCTION_ANDROID_RELEASE.md). For history, see the [0010 update runbook](PRODUCTION_0010_UPDATE.md). It preserves the current Worker, D1 ID and secrets. The provisioning notes below apply to a separate first-time environment.

Local evaluation uses a placeholder D1 UUID and localhost origin. The guarded npm remote scripts reject that configuration before contacting Cloudflare. The user owns the later staging and production decisions.

For approved rollout, choose a stable HTTPS origin and independent D1 databases for staging and production, as described in [Cloudflare setup](CLOUDFLARE_SETUP.md). Generate new secrets outside this repository. Populate the production template privately if using Wrangler’s secrets file. Otherwise configure secrets through the Worker secret panel. Keep the configuration on Workers Free.

```powershell
npm.cmd run deploy:check
npx.cmd wrangler d1 export DB --remote --output .\backups\pre-migration.sql
npm.cmd run db:migrate:remote
npm.cmd run deploy -- --secrets-file .env.production
```

Before any remote migration, verify the target database and protect the latest backup with encryption. On rollback, stop traffic to the affected version through the owner’s Worker controls and choose the previous release if it still supports the migrated schema. If the data schema changed incompatibly, restore the verified backup to an owner-approved replacement D1 instance and repoint the compatible Worker. Check affected session and invitation state before reopening access.

After first owner bootstrap, delete the temporary setup secret. Complete physical-device install and push tests with fictional data and measure free-tier limits. Owner login, family activation and push subscriptions are origin-bound.
