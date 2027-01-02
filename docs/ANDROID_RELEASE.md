# Android APK release and verification

The Android wrapper is a Trusted Web Activity generated with the open-source Bubblewrap toolchain. The released package is `pk.bytedx.seekersacademy` and launches `https://the-seekers-academy.bytedx-official.workers.dev/portal`. It uses the Academy website and its browser-provided storage. The launcher accepts HTTPS App Links only for Academy activation, portal paths and notification opening. The APK has a branded launcher and notification badge, requests Android notification permission when its compatible browser provider delegates the request, and uses Custom Tabs if trusted full-screen mode cannot start. It has no WebView fallback or separate account system.

Chrome's menu and install event are unnecessary to install the APK. Launching the website from the APK still needs a compatible browser provider. A managed Android device may also block APK sideloading. The build declares Android 7 (API 24) as its package minimum. Actual support additionally depends on the browser, Web Push and device security capabilities.

## Build and sign on Windows PowerShell

The current first-release and Windows automation commands are in the [Owner Android release runbook](PRODUCTION_ANDROID_RELEASE.md). The [update architecture](ANDROID_UPDATES.md) explains version checks, Wi-Fi downloads and Play-channel separation. The manual command sequence below remains a fallback.

Install Node.js 24, a full JDK 21 and Android Studio or the Android SDK Command-line Tools. Install SDK Platform 36 and Build-Tools 36.0.0. Set `JAVA_HOME` to the JDK, add its `bin` to PATH, set `ANDROID_HOME` to your SDK, and accept the Android SDK licenses. Run in a reviewed checkout, keeping tools, generated projects, unsigned builds and keys outside Git.

```powershell
$ErrorActionPreference = 'Stop'
$env:JAVA_HOME = (Resolve-Path (Read-Host 'Full path to JDK 21')).Path
$env:Path = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:Path
$env:ANDROID_HOME = (Resolve-Path (Read-Host 'Full path to Android SDK')).Path
$sdkManager = Join-Path $env:ANDROID_HOME 'cmdline-tools\latest\bin\sdkmanager.bat'
& $sdkManager 'platforms;android-36' 'build-tools;36.0.0' 'platform-tools'
if ($LASTEXITCODE -ne 0) { throw 'Android SDK installation failed.' }
& $sdkManager --licenses
if ($LASTEXITCODE -ne 0) { throw 'Accept the Android SDK licenses first.' }
$repo = (Get-Location).Path
$buildRoot = Join-Path (Split-Path -Parent $repo) ('academy-android-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
$tools = Join-Path $buildRoot 'tools'
$project = Join-Path $buildRoot 'release'
npm.cmd install --prefix $tools --save-exact @bubblewrap/cli@1.24.1 @bubblewrap/core@1.28.1
if ($LASTEXITCODE -ne 0) { throw 'Bubblewrap install failed.' }
node scripts/android-generate.mjs $tools $project release 1 1.0.0
if ($LASTEXITCODE -ne 0) { throw 'Could not generate the Android project.' }
Push-Location $project
try {
    .\gradlew.bat --no-daemon assembleRelease
    if ($LASTEXITCODE -ne 0) { throw 'Android build failed.' }
} finally {
    Pop-Location
}
```

Use the existing signing keystore for updates. On the first public release only, create a PKCS12 signing key in an existing, access-restricted encrypted directory outside Git. Both `keytool` and `apksigner` prompt interactively. Store the password separately in an access-controlled password manager. Make independently restorable encrypted key backups before distribution. Loss of the signing key prevents normal in-place updates to the sideloaded release.

```powershell
$vault = (Resolve-Path (Read-Host 'Path to encrypted signing-key folder outside Git')).Path
$key = Join-Path $vault 'academy-release.p12'
if (-not (Test-Path -LiteralPath $key)) {
    & (Join-Path $env:JAVA_HOME 'bin\keytool.exe') -genkeypair -keystore $key -storetype PKCS12 -alias academy-release -keyalg RSA -keysize 3072 -validity 10950 -dname 'CN=The Seeker Academy Android Release'
    if ($LASTEXITCODE -ne 0) { throw 'Signing key creation failed.' }
}
$bt = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0'
$unsigned = Join-Path $project 'app\build\outputs\apk\release\app-release-unsigned.apk'
$aligned = Join-Path $buildRoot 'academy-aligned.apk'
$signed = Join-Path $buildRoot 'seekers-academy-release.apk'
& (Join-Path $bt 'zipalign.exe') -P 16 -f 4 $unsigned $aligned
if ($LASTEXITCODE -ne 0) { throw 'APK alignment failed.' }
& (Join-Path $bt 'apksigner.bat') sign --ks $key --ks-key-alias academy-release --out $signed $aligned
if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
& (Join-Path $bt 'apksigner.bat') verify --verbose --print-certs $signed
if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
Get-FileHash -Algorithm SHA256 -LiteralPath $signed
```

On later releases increment the generator's numeric version code and update the version name. Pass the previous verified descriptor through the release helper so the stager can validate signing continuity. Compare the package ID and signer SHA-256 fingerprint with the previous release. Preserve the existing key and package ID. Test installing the new APK over the old one. Choose `pilot` instead of `release` for a disposable test build with a different package ID. Keep pilot builds off the public download path.

## Stage and validate the release

From the approved **release worktree** only, run the stager before the web build. It checks the APK package, launcher activity and signature, records the certificate fingerprint and APK checksum, then copies the APK and release descriptor to ignored `public/downloads`. Review its printed fingerprint against the Owner's release certificate. Keep APKs and release descriptors outside Git history.

```powershell
Set-Location $repo
node scripts/android-stage.mjs $signed
if ($LASTEXITCODE -ne 0) { throw 'Signed APK staging failed.' }
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
```

The Worker produces the required public `/.well-known/assetlinks.json` from the actual verified staging descriptor. Its single statement uses `delegate_permission/common.handle_all_urls`, namespace `android_app`, package `pk.bytedx.seekersacademy` and the signed APK's colon-delimited SHA-256 certificate fingerprint. The Worker also checks the statically staged APK response. With no valid signed release staged, it returns a JSON 404 for both association and download, and the PWA's release API returns `release: null`. It preserves the website's manifest identity.

Use the private production configuration changes and backup steps in the [production update runbook](DEPLOYMENT.md) for any approved release. When the Owner has separately approved and deployed the web assets, verify the association over HTTPS before sharing download instructions.

```powershell
$origin = 'https://the-seekers-academy.bytedx-official.workers.dev'
curl.exe --fail --silent --show-error --include --max-redirs 0 "$origin/.well-known/assetlinks.json"
if ($LASTEXITCODE -ne 0) { throw 'Digital Asset Links endpoint is unavailable.' }
$published = Join-Path $buildRoot 'published.apk'
curl.exe --fail --silent --show-error --max-redirs 0 "$origin/downloads/academy.apk" --output $published
if ($LASTEXITCODE -ne 0) { throw 'Could not download the Academy release.' }
if ((Get-FileHash $signed).Hash -ne (Get-FileHash $published).Hash) { throw 'Published APK checksum differs.' }
& (Join-Path $bt 'apksigner.bat') verify --verbose --print-certs $published
if ($LASTEXITCODE -ne 0) { throw 'Published APK signature differs or fails verification.' }
& (Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe') shell pm get-app-links pk.bytedx.seekersacademy
```

Expect HTTP 200 and JSON with the exact package and fingerprint, plus a verified host on Android 12 or later after installation and re-verification. Publish the direct Academy HTTPS URL and SHA-256 through an established Academy channel. Android may ask the user to allow APK installation for the browser or file manager opening the file. They can turn this per-source permission off after installing. Keep Play Protect on. Use the normal website if device policy prevents installation.

## Device verification

On an affected phone, open the PWA diagnostics before testing the APK. For an Owner-signed package, check full-screen trust, invitation and notification link routing, session continuity after relaunch, and switching independent family profiles. Check that an untrusted association falls back to browser controls and that no invitation information appears in system logs or diagnostics.

Session sharing is expected only when both contexts use the same compatible browser provider and profile. A different browser or Android work profile may require its own authorized invitation. TWA Web Push uses the website's existing subscription and the provider's supported notification delegation. On Android 13 and later, check both the site permission and the Android app permission when applicable. Check delivery with the screen locked and deep-link routing with two authorized profiles. The Owner can continue using the established browser for passkeys. Test the browser provider's WebAuthn support on real hardware before relying on Owner authentication in the wrapper. A signed pilot can test package installation and browser launch without a live association. A verified release and a real device are required for trusted full-screen mode, reliable link routing and OS notification checks.
