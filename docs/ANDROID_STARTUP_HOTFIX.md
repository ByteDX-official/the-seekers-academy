# Android startup hotfix 1.0.1

## Confirmed cause

The deployed 1.0.0 gateway opened `TwaActivity` with a fresh explicit intent carrying no flags. Android Browser Helper 2.8.0 calls `restartInNewTask()` near the start of its launcher `onCreate()`. That method copies the same intent, adds `FLAG_ACTIVITY_NEW_TASK`, and starts the same component before the first instance finishes. An icon launch carries no URI or share payload. The second instance observes the first in Browser Helper's process-wide activity counter and exits through its duplicate guard. Both exits use `finish()` and occur before launcher metadata parsing, provider discovery, or dispatch to Chrome. The resulting sequence matches the reported two `TwaActivity` instances and empty crash buffer.

The exact branches were inspected in the pinned 2.8.0 AAR. Its provider picker queries generic HTTP browser activities and Custom Tabs services. The generated 1.0.0 Academy entry advertised HTTPS App Links for its own verified host. The observed second activity came from the helper copying its own explicit intent before provider selection.

## Corrected launch path

The exported gateway now hands off once to the private Browser Helper activity with a real `NEW_TASK` flag. A fresh explicit intent carries only a validated Academy link, when present. The gateway uses an empty task affinity, keeping Android's shortcut task flags away from the existing TWA task. Browser Helper still establishes the browser session and constructs the trusted intent. The final dispatch validates that the package can handle general HTTPS browsing and the Academy destination, excludes Academy itself, and preserves the trusted intent and its extras. The manifest exposes only the package visibility queries used for browser and Custom Tabs discovery.

The fallback uses an explicit external browser. If no suitable handler is visible, the private error screen tells the user to enable or update a browser and reopen the Academy or their invitation. The `AcademyLaunch` log tag records launch stages and the selected browser package. It never includes the URL, path, query, fragment, or credentials. The web origin, verified App Link routes, notification delegation and in-app update choices stay compatible. Direct and Play builds share the safe launch path. The Play build has no direct installation permission or updater.

## Sign and test the repair locally

Use a fresh detached release worktree at the approved hotfix commit. Prepare the JDK 21, Android SDK 36 and build output paths as in the [Windows runbook](PRODUCTION_ANDROID_RELEASE.md). Use the existing permanent Academy signing key and the archived descriptor from version 1.0.0. If the archive is unavailable, the public deployed release endpoint contains the descriptor fields under `release`. Save them locally and verify the package, version code 1 and certificate against the known v1.0.0 release before using that copy.

```powershell
$previous = (Resolve-Path -LiteralPath (Read-Host 'Verified 1.0.0 academy-release.json')).Path
$out = Join-Path (Split-Path -Parent (Get-Location).Path) ('academy-android-1.0.1-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
.\scripts\Build-AcademyAndroid.ps1 -BuildRoot $out -JavaHome $jdk -AndroidHome $sdk -Keystore $key -PreviousDescriptor $previous -VersionCode 2 -Version '1.0.1' -Notes 'Fix Android startup and keep the Academy portal open.'
$adb = Join-Path $sdk 'platform-tools\adb.exe'
& $adb install -r (Join-Path $out 'academy.apk')
if ($LASTEXITCODE -ne 0) { throw 'Check that the APK uses the existing installed signing certificate.' }
& $adb shell pm get-app-links pk.bytedx.seekersacademy
& $adb logcat -d -s AcademyLaunch:I
```

Sign and install in place on the affected Samsung Android 13 before distributing the replacement. Confirm that the normal icon reaches the portal in a cold launch, from an already running browser task, and after repeated launches. Confirm fullscreen trust, existing sign-in, and an authorized activation link and notification link opened from Android. Use **Application Updates** and return to the portal. On an isolated device, test the missing-browser screen, then re-enable the browser and reopen the app. Check Wi-Fi-only downloads and optional update preferences after the in-place update. Keep logs containing unredacted activity intents local.

The owner-signed replacement can be tested in place with the existing live origin and association before publishing a new APK. It uses the same package and signing identity. Cloud build signatures use disposable test keys and cannot upgrade an official installation.

## Reproduce the JVM regression tests

Generate a direct project from the hotfix source. With the SDK and JDK configured, run from the repository root on a machine with Gradle dependencies available.

```powershell
$repo = (Get-Location).Path
node scripts/android-generate.mjs $tools $project release 2 1.0.1
& (Join-Path $project 'gradlew.bat') -p $project --init-script (Join-Path $repo 'tests\android\startup\init.gradle') "-PacademyStartupSources=$repo\tests\android\startup" :app:testReleaseUnitTest
```

The regression executes the pinned Browser Helper against the generated Android source and merged manifest on a simulated Android 13 runtime. A device run is required for Android task management, live Chrome handoff, Digital Asset Links and browser-session continuity.
