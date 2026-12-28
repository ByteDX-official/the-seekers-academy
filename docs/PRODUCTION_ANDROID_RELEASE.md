# Owner Android release and existing Worker deployment

Use this only after approving the reviewed commit. Production already has migration 0010. This release adds no migration. Use the existing Worker, origin, D1 binding and VAPID credentials. Build and sign offline from the Academy platform. Use Cloudflare only for the approved deployment and public verification.

## Create a new detached release worktree on Windows

The previous directory is a detached worktree. Keep it and its configuration as a rollback reference. Use PowerShell 5.1 or newer with Git and Node.js 24. Enter the full approved GitHub commit when prompted.

```powershell
$ErrorActionPreference = 'Stop'
$old = 'D:\Projects\academy-release-20261228-123742'
$approved = (Read-Host 'Full approved 40-character Git SHA').Trim()
$sourceConfig = (Resolve-Path -LiteralPath (Read-Host 'Existing private production Wrangler config')).Path
$new = 'D:\Projects\academy-release-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
if (Test-Path -LiteralPath $new) { throw 'Choose a new worktree path.' }
git -C $old fetch origin refs/heads/development/academy-pwa
if ($LASTEXITCODE -ne 0) { throw 'Fetch failed.' }
$fetched = (git -C $old rev-parse FETCH_HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or $fetched -ne $approved) { throw 'The branch differs from the approved commit.' }
git -C $old worktree add --detach $new $approved
if ($LASTEXITCODE -ne 0) { throw 'Could not create the release worktree.' }
Set-Location -LiteralPath $new
$config = Join-Path $new 'wrangler.release.jsonc'
[System.IO.File]::WriteAllText($config, [System.IO.File]::ReadAllText($sourceConfig), [System.Text.UTF8Encoding]::new($false))
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
npm.cmd run deploy:check -- $config
if ($LASTEXITCODE -ne 0) { throw 'Production configuration check failed.' }
```

For later worktrees, the same operation is available through [Prepare-AcademyRelease.ps1](../scripts/Prepare-AcademyRelease.ps1) from this reviewed checkout. Pass `-ExistingCheckout`, `-ApprovedCommit`, `-ProductionConfig` and a new `-Destination`. The helper writes the private configuration as UTF-8 without a BOM. It leaves the previous detached worktree untouched.

## Build the first official signed APK

The official 1.0.0 signing identity already exists. For the 1.0.1 startup repair, follow the [in-place hotfix steps](ANDROID_STARTUP_HOTFIX.md#sign-and-test-the-repair-locally) with that key. The first-release commands are retained for reference.

Install a free JDK 21, Android SDK Command-line Tools, SDK Platform 36 and Build Tools 36.0.0. The signing key belongs in a separate encrypted Owner directory. The first-release helper creates it only when explicitly requested and only at a new path. It prompts for the password through JDK/Android signing tools. Use a private console and keep the password in an access-controlled password manager.

```powershell
$jdk = (Resolve-Path -LiteralPath (Read-Host 'Full path to JDK 21')).Path
$sdk = (Resolve-Path -LiteralPath (Read-Host 'Full path to Android SDK')).Path
$env:JAVA_HOME = $jdk
$sdkManager = Join-Path $sdk 'cmdline-tools\latest\bin\sdkmanager.bat'
& $sdkManager 'platforms;android-36' 'build-tools;36.0.0' 'platform-tools'
if ($LASTEXITCODE -ne 0) { throw 'Android SDK installation failed.' }
& $sdkManager --licenses
if ($LASTEXITCODE -ne 0) { throw 'Accept the SDK licenses.' }
$vault = (Resolve-Path -LiteralPath (Read-Host 'Existing encrypted Owner key directory')).Path
$key = Join-Path $vault 'academy-release.p12'
$out = Join-Path (Split-Path -Parent $new) ('academy-android-1-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
.\scripts\Build-AcademyAndroid.ps1 -BuildRoot $out -JavaHome $jdk -AndroidHome $sdk -Keystore $key -InitializeSigningKey -VersionCode 1 -Version '1.0.0' -Notes 'First official Academy Android release.'
```

If the Owner already created the correct permanent key, use the same command without `-InitializeSigningKey`. The helper aligns and verifies the signed APK, generates the SHA-256 checksum and derives its signing certificate from APK verification. It stages `academy.apk` and the descriptor under ignored `public/downloads`. Retain `$out\academy.apk` and `$out\academy-release.json` together as the official source for subsequent deployments. Back up the signing key in at least two separately protected locations and test that a backup opens privately. Keep its password outside the backups. The Cloud fixtures and prior pilot use disposable keys.

## Repeatable release commands

For a new APK, increase the version code and pass the previous **published** descriptor. This validates signer continuity and a strictly newer code. Use a new output folder.

```powershell
$previous = (Resolve-Path -LiteralPath (Read-Host 'Previous published academy-release.json')).Path
$out = Join-Path (Split-Path -Parent $new) ('academy-android-2-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
.\scripts\Build-AcademyAndroid.ps1 -BuildRoot $out -JavaHome $jdk -AndroidHome $sdk -Keystore $key -PreviousDescriptor $previous -VersionCode 2 -Version '1.0.1' -Notes 'Fix Android startup and keep the Academy portal open.'
```

Optional is the default. Add `-Policy mandatory -MinimumVersionCode 2` only when the reviewed release genuinely requires minimum code 2. Devices already at or above the minimum remain eligible to continue. Use a new APK build only for Android-wrapper changes.

For a **web-only** deployment, restage the last approved APK and descriptor without rebuilding or resigning. This keeps the download and Digital Asset Links available in the new Worker asset set.

```powershell
$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
$env:Path = (Join-Path $jdk 'bin') + ';' + $env:Path
$existingApk = (Resolve-Path -LiteralPath (Read-Host 'Previous official academy.apk')).Path
$existingDescriptor = (Resolve-Path -LiteralPath (Read-Host 'Matching official academy-release.json')).Path
node scripts/android-stage.mjs $existingApk .\public\downloads --reuse $existingDescriptor
if ($LASTEXITCODE -ne 0) { throw 'The stager could not verify the approved APK and descriptor.' }
```

To build an unsigned AAB for future Play review, use `-Channel Play` without `-Keystore`. Check [Play signing requirements](ANDROID_UPDATES.md#google-play-path) before using an upload key.

## Approved deployment and verification

Confirm the private Wrangler copy points at the existing Worker and D1 database. It must retain `/api/*`, `/.well-known/assetlinks.json` and `/downloads/*` in `assets.run_worker_first`. Compare the database ID with the one shown in Cloudflare. Keep existing secrets on the Worker. Confirm the current serving Worker version and retain the previous release worktree and APK descriptor before deploying.

```powershell
$production = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
$db = @($production.d1_databases | Where-Object { $_.binding -eq 'DB' })
$existingD1Id = (Read-Host 'Existing seekers-academy-db ID from the Cloudflare dashboard').Trim()
if ($production.name -ne 'the-seekers-academy' -or
    $production.vars.APP_ORIGIN -ne 'https://the-seekers-academy.bytedx-official.workers.dev' -or
    $db.Count -ne 1 -or $db[0].database_name -ne 'seekers-academy-db' -or $db[0].database_id -ne $existingD1Id -or
    '/api/*' -notin $production.assets.run_worker_first -or
    '/.well-known/assetlinks.json' -notin $production.assets.run_worker_first -or
    '/downloads/*' -notin $production.assets.run_worker_first) {
    throw 'The private config differs from the existing production identity or approved assets routing.'
}
npx.cmd wrangler whoami
if ($LASTEXITCODE -ne 0) { throw 'Confirm the existing Cloudflare account.' }
npx.cmd wrangler deployments list --config $config
if ($LASTEXITCODE -ne 0) { throw 'Could not verify the existing Worker deployment.' }
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Web production build failed.' }
npx.cmd wrangler deploy --config $config --assets .\dist\client --dry-run
if ($LASTEXITCODE -ne 0) { throw 'Deployment validation failed.' }
# Run the next two lines only after Owner deployment approval
npx.cmd wrangler deploy --config $config --assets .\dist\client
if ($LASTEXITCODE -ne 0) { throw 'Review the deployment state before retrying.' }
```

Verify that all three URLs return HTTP 200 directly over HTTPS. Compare the public APK with the exact locally signed file and compare the certificate shown by `apksigner` with the association.

```powershell
$origin = 'https://the-seekers-academy.bytedx-official.workers.dev'
curl.exe -fsS -i --max-redirs 0 "$origin/.well-known/assetlinks.json"
if ($LASTEXITCODE -ne 0) { throw 'Association is unavailable.' }
curl.exe -fsS -i --max-redirs 0 "$origin/api/public/android-release"
if ($LASTEXITCODE -ne 0) { throw 'Release metadata is unavailable.' }
$check = Join-Path $env:TEMP ('academy-check-' + [Guid]::NewGuid().ToString() + '.apk')
curl.exe -fsS --max-redirs 0 -D - "$origin/downloads/academy.apk" --output $check
if ($LASTEXITCODE -ne 0) { throw 'APK download failed.' }
if ((Get-FileHash $check).Hash -ne (Get-FileHash .\public\downloads\academy.apk).Hash) { throw 'The published APK checksum differs.' }
& (Join-Path $sdk 'build-tools\36.0.0\apksigner.bat') verify --verbose --print-certs $check
if ($LASTEXITCODE -ne 0) { throw 'Published APK signature validation failed.' }
& (Join-Path $sdk 'platform-tools\adb.exe') shell pm get-app-links pk.bytedx.seekersacademy
```

Expect JSON for metadata and association, an Android package content type and attachment filename for the APK, and the exact signing certificate fingerprint in Digital Asset Links. Distribute only the verified Academy HTTPS URL and its SHA-256 through an established Academy channel.

### Rollback

For a web fault, roll back to the recorded previous Worker version with the private configuration and recheck existing portal access. This update adds no database changes.

```powershell
$previousWorker = Read-Host 'Previous working Worker version ID'
npx.cmd wrangler rollback $previousWorker --config $config
if ($LASTEXITCODE -ne 0) { throw 'Check the existing Worker deployment list.' }
```

A bad optional or mandatory release can be withdrawn by restoring the previous approved static APK and descriptor together, or deploying a reviewed web build without the staged APK. The native updater rechecks availability and fails open if a verified required release is unavailable. Keep the association available by restaging the previous approved APK when possible. Phones already on a higher code stay on that code. Ship a corrected APK with a greater version code and the same signing key for an in-place native fix. Database restore is outside this release procedure.
