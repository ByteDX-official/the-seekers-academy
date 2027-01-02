# Android updates and signed releases

The Academy uses the same authenticated website in its PWA and its Trusted Web Activity. A Worker deployment changes web features independently of Android. The official direct APK is `pk.bytedx.seekersacademy` with hotfix version name `1.0.1`, version code `2`, minimum Android API 24, target SDK 36 and start URL `https://the-seekers-academy.bytedx-official.workers.dev/portal`. The project generator uses Bubblewrap with JDK 21. Windows instructions are in the [release runbook](PRODUCTION_ANDROID_RELEASE.md). For the 1.0.0 startup incident and in-place device checks, use the [startup hotfix guide](ANDROID_STARTUP_HOTFIX.md).

## Web updates

The website registers the root service worker with revalidation and checks on startup, visibility and reconnection. A waiting worker asks all open Academy tabs whether they can reload. The client monitors mutation requests, forms being saved, edits and open dialogs. An invitation or recovery screen also defers updates to protect one-time data. Active form work postpones the reload. An inline notice appears only if the worker has been waiting. Old tabs that predate this protocol fall back to the browser's ordinary service-worker lifecycle. Close old Academy tabs after saving their work if an older build stays active. The compiled web revision is available in installation diagnostics, the public web-version endpoint and Owner Settings.

The previous service worker can still serve the shell offline. Deploy backend contract changes additively so old open tabs and new assets can coexist during a rollout. Web updates do not require an APK rebuild.

## Direct APK updates

Long-press the installed Academy launcher icon and select **Application Updates**. On Android 7.0, which predates launcher shortcuts, the settings screen opens from the launcher and has an **Open Academy** action. The label is available in English, Urdu and Roman Urdu. The native screen reads its own installed version and certificate from Android Package Manager. The server exposes only the signed release information. Ordinary browser and PWA sessions never receive an installed Android version or an update gate. The app stores device-wide preferences in its private Android preferences and sends no installed-version telemetry.

Checks run at launch, on native foreground return and when the compatible TWA provider signals that its tab has returned to view. Android network callbacks and scheduled jobs check again on eligible reconnects. Browser providers control whether the tab event arrives. Scheduled checks and the launcher shortcut remain available. Android controls background timing. Periodic work runs at approximately six-hour intervals when Android allows it and is rescheduled when the APK is opened after reboot.

Automatic downloads default to Wi-Fi only. The download socket is bound to the chosen Android network. A lost Wi-Fi connection stops the transfer instead of switching an automatic Wi-Fi download to cellular. Downloads are bounded to the declared file size with progress, storage checks and bounded network operations. An interrupted download discards its partial file and retries from the start. Manual downloads on a non-Wi-Fi connection require confirmation. The website itself remains usable on mobile data.

The wrapper fetches metadata and the APK through fixed same-origin HTTPS endpoints with redirects disabled. It checks the checksum and size, inspects package ID and version, and compares the archive signer against both the installed APK and official metadata. The Android installer verifies the package again. Verified packages are kept in private cache storage and exposed to the installer through a time-limited URI grant. The app can offer **Install update** in its native screen or an Android notification. Android requires user consent and may require installation permission for the Academy app. Keep Play Protect enabled. Android's notification permission controls whether progress completion appears in the notification tray. The native screen always shows progress and status.

**Optional** releases can be postponed per version. **Mandatory** releases require an explicit minimum version code above one and no higher than the published version. The native entry screen blocks opening the wrapped site only while below the minimum and holding a verified APK with a recent successful check and connectivity. An unavailable server, invalid artifact or offline state leaves a way into the existing app. **Check for updates** retries. **Continue in browser** is always available. The app never downgrades native version codes and never announces installation success from a downloaded file.

## Owner release status

Owner Settings shows the current web revision and the latest official Android version, minimum native version code, release availability, policy, date, notes and verification state. Release publication is read-only in the portal. It requires a signed APK and a matching staged descriptor, with the certificate fingerprint generated by Android signing verification. Each deployment includes both the APK bytes and descriptor together. Cloudflare's individual static asset limit is 25 MiB. The desktop release script checks this limit before staging.

## Google Play path

Generate with channel `play` to build an AAB for the same application ID. This variant excludes direct-download jobs, the installer permission and the direct update screen. Let Google Play manage updates for that channel. Future publication should:

1. Choose Google Play App Signing with a compatible app signing identity before submitting the first bundle. If an official direct APK has already shipped and must be upgradeable in place, arrange to import the same signing key during Play enrollment. A different app signing key cannot update those installations in place.
2. Keep the **app signing key** for package identity and upgrades separate from the **Play upload key** used to authenticate bundle submissions. Store both under Owner control. An upload certificate is never a substitute for the installed app signing certificate in Digital Asset Links.
3. Set a higher unused version code than existing APKs. Sign the AAB with the approved upload key and verify packaging, permissions, target policy, App Links and notification consent in a Play test track after separate approval.
4. Verify Play policy, account and signing requirements before publication. No Play account, fees or upload are needed to build the unsigned AAB in this branch.

The [physical device checklist](DEVICE_TESTING.md#android-release-and-update-device-checklist) covers foreground resume, Wi-Fi and metered networks, cancellations, unsupported settings and delegated notifications.
