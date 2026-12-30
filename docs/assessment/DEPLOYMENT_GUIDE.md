# Owner-approved release and rollback

Use this procedure only after accepting the assessment release. Keep production Worker `the-seekers-academy`, the current workers.dev origin, existing D1 binding and existing VAPID values. Use the established private production Wrangler config. The only new migration is `0011_assessment_engine.sql`. It creates assessment tables, indexes and final-paper integrity triggers.

## Local verification on Windows

```powershell
git fetch origin development/academy-pwa
$source = (git rev-parse origin/development/academy-pwa).Trim()
git worktree add --detach '..\academy-assessment-review' $source
Set-Location '..\academy-assessment-review'
npm.cmd ci
npm.cmd run setup:local
npm.cmd run db:migrate:local
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run dev
```

Use the printed local setup token on localhost. Optional fictional records can be seeded after local Owner setup using `npm.cmd run db:seed:demo`. Keep an existing worktree’s `.dev.vars` and D1 state for an in-place local upgrade. Back up that state while Wrangler is stopped.

## Production sequence

Follow the [existing Android and web runbook](../PRODUCTION_ANDROID_RELEASE.md) for config and verification. For this release reuse the official signed **1.0.1, versionCode 2** APK and its matching published descriptor. An Android build, signing operation and version bump are unnecessary. Keep those files outside Git. Use the original private production configuration and recorded baseline Worker version (Owner-reported `d41232e5-a91c-4f2c-a661-4760980bdd25`).

```powershell
# Set these paths to the Owner's approved release artifacts and production config.
$jdk = (Resolve-Path -LiteralPath (Read-Host 'Existing JDK 21 directory')).Path
$sdk = (Resolve-Path -LiteralPath (Read-Host 'Existing Android SDK directory')).Path
$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
$env:Path = (Join-Path $jdk 'bin') + ';' + $env:Path
$apk = 'D:\ReleaseArtifacts\academy.apk'
$descriptor = 'D:\ReleaseArtifacts\academy-release.json'
$config = 'D:\ReleaseSecrets\academy-wrangler.jsonc'
$backup = Join-Path 'D:\PrivateBackups' ("academy-before-0011-{0}.sql" -f (Get-Date -Format yyyyMMdd-HHmmss))
node .\scripts\android-stage.mjs $apk .\public\downloads --reuse $descriptor
if ($LASTEXITCODE -ne 0) { throw 'Official artifact verification failed.' }
npx.cmd wrangler d1 migrations list DB --remote --config $config
if ($LASTEXITCODE -ne 0) { throw 'Migration listing failed.' }
npx.cmd wrangler d1 export DB --remote --config $config --output $backup
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backup)) { throw 'Export failed.' }
Get-FileHash -Algorithm SHA256 $backup
```

Verify the database target, expected 0011-only pending migration, backup readability and existing media/archive security before proceeding. Record the pre-change Worker version and representative table counts privately. Confirm the private Wrangler file uses the same release paths as the [existing release runbook](../PRODUCTION_ANDROID_RELEASE.md).

```powershell
npx.cmd wrangler d1 migrations apply DB --remote --config $config
if ($LASTEXITCODE -ne 0) { throw 'Migration failed. Stop before deploying.' }
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
```

Run the existing runbook's Worker and D1 identity checks. Then use the validated private config:

```powershell
npx.cmd wrangler deploy --config $config --assets .\dist\client --dry-run
if ($LASTEXITCODE -ne 0) { throw 'Deployment validation failed.' }
# Run only after the Owner approves production deployment.
npx.cmd wrangler deploy --config $config --assets .\dist\client
if ($LASTEXITCODE -ne 0) { throw 'Check the existing deployment before retrying.' }
```

Afterward verify release metadata and Digital Asset Links against the unchanged signed APK and inspect published portals and Owner-only assessment access. Preserve the deployed version and backup hash in the Owner’s private release record.

If the Worker needs rollback, roll back to the recorded known-good Worker version using the existing runbook. The additive schema can stay in D1 and the previous Worker can continue serving existing routes. Keep new assessment records and the encrypted backup. Any exceptional restoration requires separate authorization and an incident-specific plan.

```powershell
$previousWorker = (Read-Host 'Recorded previous working Worker version ID').Trim()
npx.cmd wrangler rollback $previousWorker --config $config
if ($LASTEXITCODE -ne 0) { throw 'Check the existing Worker version and deployment status.' }
```
