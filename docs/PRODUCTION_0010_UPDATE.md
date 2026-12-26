# Owner runbook for update 0010

Run only after the Owner approves the reviewed commit and schedules the rollout. This upgrade uses the existing Worker, origin, D1, passkeys, sessions, credentials and VAPID keys. A signed APK is optional for the web update.

## Prepare the private release copy

From the current Windows checkout, follow the exact [release-worktree setup](PRODUCTION_0009_UPDATE.md#prepare-a-separate-release-worktree) through `npm.cmd ci`. Open the private `$config` copy in an editor and append `"/.well-known/assetlinks.json"` and `"/downloads/*"` to `assets.run_worker_first`. Preserve its existing values. Confirm the Worker name, origin and database ID before proceeding. The production configuration stays private. The reviewed project config uses SPA handling for ordinary page routes. The Worker routes Android download and association before that fallback.

Use the [Android release guide](ANDROID_RELEASE.md) to stage an Owner-signed APK only if it is approved for distribution. Do the web build after staging so the signed bytes and association metadata are part of the same asset deployment. If the web update goes out first, the APK UI stays hidden until separately approved release assets are ready.

```powershell
npm.cmd run deploy:check -- $config
if ($LASTEXITCODE -ne 0) { throw 'Invalid production configuration.' }
$production = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
$db = @($production.d1_databases | Where-Object { $_.binding -eq 'DB' })
$knownDatabaseId = Read-Host 'Existing production D1 ID from the Cloudflare dashboard'
if ($production.name -ne 'the-seekers-academy' -or
    $production.vars.APP_ORIGIN -ne 'https://the-seekers-academy.bytedx-official.workers.dev' -or
    $db.Count -ne 1 -or $db[0].database_id -ne $knownDatabaseId -or
    '/.well-known/assetlinks.json' -notin $production.assets.run_worker_first -or
    '/downloads/*' -notin $production.assets.run_worker_first) {
    throw 'Existing service identity or Academy Android asset routes do not match.'
}
$databaseName = $db[0].database_name
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
npx.cmd wrangler deploy --config $config --assets .\dist\client --dry-run
if ($LASTEXITCODE -ne 0) { throw 'Dry run failed.' }
```

## Back up, migrate and roll out after approval

Confirm the Cloudflare account and record the serving Worker version ID. Use an existing encrypted backup directory outside both Git worktrees. Record a D1 Time Travel bookmark and export a protected copy. Confirm the pending migration list before applying it. Migration 0010 adds readiness and short-lived invalidation tables. If earlier migrations are pending, review their respective runbooks before applying them.

```powershell
npx.cmd wrangler whoami
if ($LASTEXITCODE -ne 0) { throw 'Confirm the existing Cloudflare account.' }
npx.cmd wrangler deployments list --config $config
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect deployments.' }
$backupRoot = (Resolve-Path (Read-Host 'Existing encrypted backup directory outside Git')).Path
$backup = Join-Path $backupRoot ('before-0010-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $backup | Out-Null
npx.cmd wrangler d1 time-travel info $databaseName --config $config | Tee-Object -FilePath (Join-Path $backup 'd1-bookmark.txt')
if ($LASTEXITCODE -ne 0) { throw 'Could not preserve the D1 bookmark.' }
npx.cmd wrangler d1 export $databaseName --config $config --remote --output (Join-Path $backup 'academy-production.sql')
if ($LASTEXITCODE -ne 0 -or (Get-Item (Join-Path $backup 'academy-production.sql')).Length -eq 0) {
    throw 'Production backup failed.'
}
npx.cmd wrangler d1 migrations list $databaseName --remote --config $config
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect pending migrations.' }
```

With approval and the verified backup, run the following on the confirmed Worker and D1. Use the existing Worker secrets. Keep any secret upload or rotation a separate, explicitly approved operation.

```powershell
npx.cmd wrangler d1 migrations apply $databaseName --remote --config $config
if ($LASTEXITCODE -ne 0) { throw 'Migration failed. Inspect the existing service before deploying.' }
npx.cmd wrangler deploy --config $config --assets .\dist\client
if ($LASTEXITCODE -ne 0) { throw 'Deployment failed. Inspect deployments and the existing Worker.' }
```

Verify the live public manifest and icons, the Worker asset headers, existing sign-in, in-app notifications and the device checklist. For the APK, require HTTPS HTTP 200 for Digital Asset Links, compare the certificate fingerprint and checksum, and verify App Links on Android before distribution.

## Rollback

The previous Worker can use the upgraded database because migration 0010 is additive. Roll back the Worker version first and check the original session and core workflows. Use the pre-update Worker version ID recorded above.

```powershell
$previousVersion = Read-Host 'Recorded previous production Worker version ID'
npx.cmd wrangler rollback $previousVersion --config $config
if ($LASTEXITCODE -ne 0) { throw 'Rollback failed. Inspect the Cloudflare deployment dashboard.' }
```

Leave 0010 in place for a normal code rollback. Restore D1 only in an Owner-approved database incident. The [database recovery procedure](PRODUCTION_0009_UPDATE.md) describes Time Travel and protecting changes made after the backup. If an APK is already distributed, reserve a higher version code for any corrective APK with the same signing key and verify its link association.
