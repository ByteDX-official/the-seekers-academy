# Owner review and approved web release

Review and approve the exact Git commit before using production commands. The intended Worker is `the-seekers-academy` at `https://the-seekers-academy.bytedx-official.workers.dev`. The release reuses the existing D1 database `seekers-academy-db`, binding `DB`, and signed Android **1.0.1, version code 2**. Migration `0011_assessment_engine.sql` creates assessment tables, indexes and final-paper integrity triggers. Check the pending list before deciding whether it must be applied.

## Review locally in Windows PowerShell

Use Node 24. Start in an existing Git checkout of the Academy repository. Enter the exact verified development SHA from the release report or PR.

```powershell
$ErrorActionPreference = 'Stop'
function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with code $LASTEXITCODE" }
}

Invoke-Checked git @('fetch','origin','development/academy-pwa')
$approved = (Read-Host 'Paste the approved 40-character commit SHA').Trim()
if ($approved -notmatch '^[0-9a-f]{40}$') { throw 'Enter the full reviewed commit SHA.' }
Invoke-Checked git @('merge-base','--is-ancestor',$approved,'origin/development/academy-pwa')
$repo = (& git rev-parse --show-toplevel).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Start inside the Academy repository.' }
$review = Join-Path (Split-Path -Parent $repo) ("academy-review-" + $approved.Substring(0,12))
Invoke-Checked git @('worktree','add','--detach',$review,$approved)
Set-Location -LiteralPath $review

Invoke-Checked npm.cmd @('ci')
if (-not (Test-Path -LiteralPath '.dev.vars')) { Invoke-Checked npm.cmd @('run','setup:local') }
Invoke-Checked npm.cmd @('run','config:check')
Invoke-Checked npm.cmd @('run','db:migrate:local')
Invoke-Checked npm.cmd @('run','typecheck')
Invoke-Checked npm.cmd @('run','lint')
Invoke-Checked npm.cmd @('test')
Invoke-Checked npm.cmd @('run','build')
Invoke-Checked npx.cmd @('playwright','install','chromium')
Invoke-Checked npm.cmd @('run','test:e2e')
Invoke-Checked node @('scripts/assessment-benchmark.mjs')
Invoke-Checked npm.cmd @('run','dev')
```

Open `http://localhost:5173/setup` with the private local setup token. The local browser suite uses fictional data. To add fictional practice records for manual review, run `npm.cmd run db:seed:demo` from this worktree after completing local Owner setup. Stop the local server with Ctrl+C before preparing production files. An existing worktree's `.dev.vars` and local D1 state should be backed up and retained if you choose to upgrade it in place.

In **Academics → Test Generator**, select **Class 10**, a subject and a title. Review the Mathematics 25-mark preset with Chapters 2 and 3, replace one question and export the separate MCQ key. Select all chapters for the 75-mark PECTAA paper. With English or Urdu, select one retained chapter and export with Compact A4. For a short Mathematics review, select Two copies per sheet and check both formats. Confirm the profile is the Owner and verify parent and student URLs cannot retrieve the bank or papers.

## Prepare the signed APK and private production config

Use the existing signed APK and the matching published descriptor from the previous release. The JDK and Android SDK are used here only to verify the existing signature. This step performs no Android build or signing. Supply your existing private Wrangler configuration and the current D1 database ID from the Cloudflare dashboard.

```powershell
$jdk = (Resolve-Path -LiteralPath (Read-Host 'Existing JDK 21 directory')).Path
$sdk = (Resolve-Path -LiteralPath (Read-Host 'Existing Android SDK directory')).Path
$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
$env:Path = (Join-Path $jdk 'bin') + ';' + $env:Path
$apk = (Resolve-Path -LiteralPath (Read-Host 'Existing official signed academy.apk')).Path
$descriptor = (Resolve-Path -LiteralPath (Read-Host 'Matching official academy-release.json')).Path
$config = (Resolve-Path -LiteralPath (Read-Host 'Existing private production Wrangler JSON/JSONC path')).Path
$release = Get-Content -LiteralPath $descriptor -Raw | ConvertFrom-Json
if ($release.version -ne '1.0.1' -or $release.versionCode -ne 2) {
    throw 'Select the approved 1.0.1 descriptor with version code 2.'
}
Invoke-Checked node @('scripts/android-stage.mjs',$apk,'.\public\downloads','--reuse',$descriptor)
Invoke-Checked npm.cmd @('run','build')

$production = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
$db = @($production.d1_databases | Where-Object { $_.binding -eq 'DB' })
$existingD1Id = (Read-Host 'Existing seekers-academy-db ID from the Cloudflare dashboard').Trim()
if ($production.name -ne 'the-seekers-academy' -or
    $production.vars.APP_ORIGIN -ne 'https://the-seekers-academy.bytedx-official.workers.dev' -or
    $db.Count -ne 1 -or $db[0].database_name -ne 'seekers-academy-db' -or
    $db[0].database_id -ne $existingD1Id -or
    '/api/*' -notin $production.assets.run_worker_first -or
    '/.well-known/assetlinks.json' -notin $production.assets.run_worker_first -or
    '/downloads/*' -notin $production.assets.run_worker_first) { throw 'The production identity differs.' }
Invoke-Checked node @('scripts/config.mjs','production',$config)
```

The production config must be strict JSON as used by the Academy preflight. Preserve the original private file and the existing Cloudflare secrets. Use a private generated config for the built Worker and release assets. The following commands set absolute build and migration paths and write BOM-free UTF-8 for Windows PowerShell 5.1.

```powershell
$privateFolder = Split-Path -Parent $config
$releaseConfig = Join-Path $privateFolder ("academy-assessment-" + $approved.Substring(0,12) + ".json")
if (Test-Path -LiteralPath $releaseConfig) { throw 'Choose a new private release-config filename.' }
$production.main = (Resolve-Path -LiteralPath '.\dist\the_seekers_academy\index.js').Path
$production.assets | Add-Member -Force -NotePropertyName directory -NotePropertyValue (Resolve-Path -LiteralPath '.\dist\client').Path
$db[0] | Add-Member -Force -NotePropertyName migrations_dir -NotePropertyValue (Resolve-Path -LiteralPath '.\migrations').Path
$production | Add-Member -Force -NotePropertyName no_bundle -NotePropertyValue $true
$rule = [pscustomobject]@{type='ESModule';globs=@('**/*.js')}
$production | Add-Member -Force -NotePropertyName rules -NotePropertyValue @($rule)
[System.IO.File]::WriteAllText($releaseConfig, ($production | ConvertTo-Json -Depth 50), (New-Object System.Text.UTF8Encoding($false)))
Invoke-Checked node @('scripts/config.mjs','production',$releaseConfig)
```

## Production backup, migration and deployment after approval

Run this section only with Owner production approval. Confirm the Cloudflare account and record the current serving Worker version for rollback. Review the pending list. Proceed if the only pending migration is 0011, or if 0011 is already applied and the list is empty. If the list differs, stop and reconcile the schema with the previous release record.

```powershell
Invoke-Checked npx.cmd @('wrangler','whoami')
Invoke-Checked npx.cmd @('wrangler','deployments','list','--config',$releaseConfig)
$previousWorker = (Read-Host 'Record the current serving Worker version UUID for rollback').Trim()
if ($previousWorker -notmatch '^[0-9a-f-]{36}$') { throw 'Record the current Worker version UUID.' }
Invoke-Checked npx.cmd @('wrangler','d1','migrations','list','DB','--remote','--config',$releaseConfig)
Invoke-Checked npx.cmd @('wrangler','deploy','--config',$releaseConfig,'--dry-run')

$protected = (Resolve-Path -LiteralPath (Read-Host 'Existing encrypted private backup folder outside Git')).Path
$backup = Join-Path $protected ("academy-before-assessment-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".sql")
if (Test-Path -LiteralPath $backup) { throw 'The intended backup already exists.' }
Invoke-Checked npx.cmd @('wrangler','d1','export','DB','--remote','--config',$releaseConfig,'--output',$backup)
if (-not (Test-Path -LiteralPath $backup) -or (Get-Item -LiteralPath $backup).Length -eq 0) {
    throw 'The backup is missing or empty.'
}
Get-FileHash -LiteralPath $backup -Algorithm SHA256
```

Verify the backup opens in your private review location, record its hash, confirm the database identity, and record representative production counts without copying student records into the release checkout. After the Owner approves that backup, select the matching migration state below. Applying migrations uses the existing production database.

```powershell
if ((Read-Host 'Type APPROVED BACKUP after verifying the production backup') -cne 'APPROVED BACKUP') { throw 'Production migration approval required.' }
$schemaState = Read-Host 'Type ONLY 0011 PENDING or 0011 ALREADY APPLIED, as shown in the migration list'
if ($schemaState -ceq 'ONLY 0011 PENDING') {
    Invoke-Checked npx.cmd @('wrangler','d1','migrations','apply','DB','--remote','--config',$releaseConfig)
} elseif ($schemaState -cne '0011 ALREADY APPLIED') {
    throw 'Reconcile the pending migration list before proceeding.'
}
Invoke-Checked npx.cmd @('wrangler','d1','migrations','list','DB','--remote','--config',$releaseConfig)
if ((Read-Host 'After confirming the migration list is empty, type APPROVED DEPLOYMENT') -cne 'APPROVED DEPLOYMENT') { throw 'Owner deployment approval required.' }
Invoke-Checked npx.cmd @('wrangler','deploy','--config',$releaseConfig)
```

Use the [existing Android and web runbook](../PRODUCTION_ANDROID_RELEASE.md#approved-deployment-and-verification) to compare the deployed APK checksum, signing certificate and Digital Asset Links. Verify existing Owner login, a previously activated device, a previous student record and push settings. Generate the 75-mark Mathematics paper and confirm actual Worker CPU and D1 metrics against the free-tier limits. Check PDF and Word downloads on the signed Android installation and print the two-copy sample on A4.

If the Worker needs rollback, use the recorded version and the same production config. The additive assessment schema stays in place during rollback. Retain the backup and the previous APK descriptor.

```powershell
Invoke-Checked npx.cmd @('wrangler','rollback',$previousWorker,'--config',$releaseConfig)
Invoke-Checked npx.cmd @('wrangler','deployments','list','--config',$releaseConfig)
```

Verify access and signed APK availability again after rollback. Any database restoration requires separate authorization and an incident-specific procedure.
