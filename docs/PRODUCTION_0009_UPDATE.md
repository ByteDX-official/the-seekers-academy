# Owner runbook for the existing production deployment

These commands are for the Owner to run after approving the reviewed development commit. They update the existing Worker and its existing D1 database. Keep the same URL, database ID, production config values, passkeys, secrets, VAPID keys and push subscriptions. Use a quiet time for the backup, migration, deployment and smoke checks.

## Prepare a separate release worktree

Run from the existing checkout in Windows PowerShell with Node 24 and Git. The original checkout can retain local edits and configuration. Enter the absolute path of the configuration used for the current production deployment. If it is the original checkout's Wrangler file, use that file. The copy below is private and stays in a detached worktree.

```powershell
$ErrorActionPreference = 'Stop'
$sourceConfig = (Resolve-Path (Read-Host 'Full path to the existing production Wrangler configuration')).Path
$release = Join-Path (Split-Path -Parent (Get-Location).Path) ('academy-release-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
git fetch origin development/academy-pwa
if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the reviewed branch.' }
git log -1 --oneline FETCH_HEAD
$reviewedCommit = Read-Host 'Enter the full commit SHA approved in draft PR #1'
$actualCommit = (git rev-parse FETCH_HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or $actualCommit -ne $reviewedCommit) { throw 'The branch head differs from the reviewed commit.' }
git worktree add --detach $release $reviewedCommit
if ($LASTEXITCODE -ne 0) { throw 'Could not create the release worktree.' }
Set-Location $release
$config = Join-Path $release 'wrangler.release.jsonc'
Copy-Item -LiteralPath $sourceConfig -Destination $config -ErrorAction Stop
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
npm.cmd run deploy:check -- $config
if ($LASTEXITCODE -ne 0) { throw 'Check the private release configuration before continuing.' }
$production = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
$db = @($production.d1_databases | Where-Object { $_.binding -eq 'DB' })
$knownDatabaseId = Read-Host 'Enter the existing production D1 ID from the Cloudflare dashboard'
if ($production.name -ne 'the-seekers-academy' -or
    $production.vars.APP_ORIGIN -ne 'https://the-seekers-academy.bytedx-official.workers.dev' -or
    $db.Count -ne 1 -or $db[0].database_id -ne $knownDatabaseId) {
    throw 'The Worker name, URL, binding or database ID does not match production.'
}
$databaseName = $db[0].database_name
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
npx.cmd wrangler deploy --config $config --assets .\dist\client --dry-run
if ($LASTEXITCODE -ne 0) { throw 'Release build validation failed.' }
```

The scripts expect the project's flat production Wrangler format with a JSON-compatible body. If the current config uses comments, remove them from the **release copy only** in an editor. Review the private copy for file paths that need to be resolved relative to the release worktree. If the existing service was deployed with a Wrangler named environment, confirm its existing Worker, binding and secrets in the dashboard and use the matching configuration before proceeding. Choose the production account and verify its identity in `wrangler whoami`.

## Back up, migrate and deploy

Keep backups in an encrypted folder **outside both Git worktrees**. Database exports and Time Travel backups contain real records and credential metadata. Restrict access. Save the Cloudflare deployment version ID and the pre-migration Time Travel bookmark with the backup. The version ID is a Cloudflare identifier and differs from the Git commit SHA.

```powershell
npx.cmd wrangler whoami
if ($LASTEXITCODE -ne 0) { throw 'Sign in to the existing Cloudflare account first.' }
npx.cmd wrangler deployments list --config $config
if ($LASTEXITCODE -ne 0) { throw 'Could not list current deployments.' }
$backupRoot = (Resolve-Path (Read-Host 'Full path to an existing encrypted backup directory outside Git')).Path
$backup = Join-Path $backupRoot ('before-0009-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $backup -ErrorAction Stop | Out-Null
npx.cmd wrangler d1 time-travel info $databaseName --config $config | Tee-Object -FilePath (Join-Path $backup 'd1-bookmark.txt')
if ($LASTEXITCODE -ne 0) { throw 'Could not record a Time Travel bookmark.' }
npx.cmd wrangler d1 export $databaseName --remote --config $config --output (Join-Path $backup 'academy-production.sql')
if ($LASTEXITCODE -ne 0 -or (Get-Item (Join-Path $backup 'academy-production.sql')).Length -eq 0) {
    throw 'Backup failed. Stop before migration.'
}
npx.cmd wrangler d1 migrations list $databaseName --remote --config $config
if ($LASTEXITCODE -ne 0) { throw 'Could not read the production migration status.' }
```

The pending migration should be **0009_catalogue_lifecycle.sql** only. An unexpected database or migration list is a reason to stop and investigate. After verifying the backup and matching target, run:

```powershell
npx.cmd wrangler d1 migrations apply $databaseName --remote --config $config
if ($LASTEXITCODE -ne 0) { throw 'Migration failed. Keep the backup and inspect D1 before deploying.' }
npx.cmd wrangler deploy --config $config --assets .\dist\client --keep-vars
if ($LASTEXITCODE -ne 0) { throw 'Deployment failed. The prior Worker remains the rollback target.' }
```

Existing Worker secrets remain in Cloudflare. Continue using the existing production settings and keys. Verify Owner sign-in with the original passkey, an existing authorized family device and an existing receipt. Review the new catalogue's unresolved-mapping list before editing assignments. Use designated fictional staging accounts for new enrollments, withdrawals or payment tests. Check the update banner and installed shell without clearing browser data.

## Rollback

1. A code rollback is the first recovery option. In Cloudflare, open the existing Worker’s **Deployments** tab and roll back to the saved pre-update deployment version. Keep migration 0009 and subsequent records in place. The previous Worker preserves the old tables and ignores the new metadata. It cannot interpret temporary pauses or the Master Subject catalogue. If the new workflows have been used, prefer a forward fix or keep routine operations paused until the active code and lifecycle state are reconciled.
2. Use a database restore only for verified data corruption or an explicitly approved recovery. Stop writes, capture a new Time Travel bookmark and encrypted export, and reconcile any successful writes after the target bookmark before approving restore. D1 Time Travel in the dashboard can restore the existing database in place. Restoring a bookmark can remove newer records or restore obsolete sessions and invitations, so verify Owner access and revoke only affected devices after the restore. The SQL export is an additional recovery artifact. Never import it over a database actively receiving writes.
3. Recheck the production URL, D1 binding, recent receipts, family boundaries and existing push subscriptions. Reopen normal operations after the Owner confirms the smoke checks.

An Owner who chooses a CLI code rollback can use the saved version ID in the same release shell. Review the target in Wrangler’s confirmation prompt.

```powershell
$priorVersion = Read-Host 'Saved Cloudflare Worker version ID before the update'
npx.cmd wrangler rollback $priorVersion --config $config --name the-seekers-academy --message 'Owner-approved code rollback'
if ($LASTEXITCODE -ne 0) { throw 'Rollback failed. Inspect the existing Worker deployment in the dashboard.' }
```

[Manual device checks](DEVICE_TESTING.md) · [Cloudflare D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
