# Manual phone and installation checks

Use fictional accounts on an approved HTTPS staging origin. A phone needs a real origin and a browser with service-worker support. Browser emulation covers the application instructions and mocked prompt states.

| Device or case | What to verify |
| --- | --- |
| Chrome on Android | Open a complete invitation from the system browser. Confirm the account opens and survives an app restart. Use **Install Academy App** if Chrome offers a prompt. Otherwise open Chrome’s menu and look for **Install app** or **Add to Home screen**. Test declining and reopening help. |
| Samsung Internet | Confirm that the browser-specific guide is shown. Check **Menu → Add page to → Home screen** on the installed version available to you. If the browser declines, continue using it normally. |
| iPhone Safari | Open **Share → Add to Home Screen**. Open the icon and check whether the original browser session is available. If that iOS version separates storage, install first before using an unredeemed invitation in the installed app, or ask the Owner for a fresh invitation specifically for it. |
| Older or unsupported browser | Check whether the public and family app open. If Owner passkeys are unavailable, verify the capability message. Test a phone with a screen lock and access to its existing passkey. |
| WhatsApp and embedded browsers | Open an invitation, copy it or use **Open in browser** from the chat menu, and paste the full link in Chrome or Safari if necessary. Verify a link without its fragment shows the invitation-entry flow instead of creating a session. |
| Broken connection | Begin an activation with a fictional link, interrupt the response, and retry in the same tab within five minutes. Check that the same account and device are recovered. A link already used in another tab correctly requests the original browser or a replacement invitation. |
| Expired invitation | Confirm that the diagnostic remains non-sensitive. Ask the Owner to create a new invitation or cancel earlier unused links. Existing activated siblings and the already-authorized browser should keep working. |
| Shared phone and updates | Authorize distinct Parent and Student profiles, switch between them in two tabs, and confirm revoked profiles cannot reopen private records. Accept a waiting app update without clearing storage. |
| Installed app notifications | On real Android and iOS, use Enable notifications in onboarding or Profile. Check safe text, tapping to an authorized profile, and the OS badge where supported. Test denial and confirm in-app updates still work. |
| Accessibility and display | Check 320 px equivalent or a small phone, 200% browser or system text scaling where available, a keyboard, and the bottom safe area. Check Urdu RTL and Roman Urdu LTR, including long student names and syllabus subjects. |

If activation is blocked, report the displayed diagnostic code, approximate time, OS version, browser/version, and whether the link opened from a chat. Share those details privately with the Academy. Invitation links, cookies and passkey or recovery values are private.

## Installation and notification follow-up

Use a fictional account on an approved test origin where applicable. For a deployed production release, keep copied diagnostics and any screenshots private. Confirm behavior on at least one previously affected Android phone and one Android phone with native installation.

1. From system Chrome, open the welcome page and an unredeemed invitation. Tap **Installation diagnostics**, copy the report and confirm the manifest, icons, service worker scope, build, secure context and native event. Never send the invitation or browser site data with the report. Browser-reported versions can be reduced for privacy. Record the actual browser and OS versions from their Settings screens separately when needed.
2. Check the three-dot menu and **Install Academy App**. Dismiss a native prompt once. Reopen the portal and test completion when Chrome offers installation. Check installed mode, relaunch, authentication and **Continue in browser**. Repeat in Samsung Internet, an Android chat app, and iPhone Safari.
3. Open the activation page at a narrow viewport in English, Urdu and Roman Urdu. Check the Academy name and language selector before activation. Install through Safari's Home Screen flow on iOS and open that installed copy.
4. With a verified Owner-signed APK, check downloaded checksum, install with Play Protect enabled, and verify the production host through Android App Links. Check notification and invitation deep links and an in-place APK update signed with the same key. Check browser fallback when trust is missing.
5. On a fresh activated profile and on a previously installed profile, check the onboarding card. Try **Not now**, granting permission, denying permission and enabling it in system settings later. Check that onboarding appears after activation when needed and that the confirmation follows backend registration. Verify portal access and in-app notices in every permission state.
6. With prior grant and a missing or expired subscription, reopen the portal and check repair and Owner readiness. Repeat with two authorized profiles on one phone. Confirm explicit consent for a newly added profile, one notification per shared device, correct profile on tap, and continued delivery to the other profile after one opts out.
7. On Android PWA, Android APK and iPhone Home Screen, send a real privacy-safe notification from a separate device. Check app/site permission, lock-screen presentation, actual delivery, tapping and in-app history. Repeat while briefly offline and after reconnecting. Test Owner passkeys in the regular browser and separately on the TWA provider if needed. Compare sessions only within the same device browser provider/profile.

A build or synthetic push event verifies application code. Device push, Android trust, WebAuthn support and the affected phones' browser eligibility each need direct observation.

## Android release and update device checklist

Use a signed test pair with the same test signer and version codes 1 and 2 on an approved test origin or isolated emulator. Use fictional data for photos and screenshots.

1. Open the 1.0.0 wrapper and verify that Android shows code 1. The first release offers no update to itself. Open **Application Updates** via the launcher shortcut. Check English, Urdu RTL, Roman Urdu, and accessible controls. Reopen after changing preferences and confirm profile switching leaves the device-level preferences intact.
2. Activate fictional Parent and Student profiles and switch between them. Repeat after installing an in-place update. Confirm web authentication, saved language, invitations and notification deep links.
3. Offer a newer optional APK on an approved isolated origin. Check launch and foreground return, Wi-Fi reconnect, progress, notification and interrupted download retry. On cellular verify website access, Wi-Fi-only auto download waiting, and consent before a manual download.
4. Disable automatic downloads and postpone one version. Check that the same offer stays dismissed. Tap **Check for updates** and **Install update**. Cancel installation, then retry. Test Android's per-source installation permission with Play Protect enabled. Verify that the version changes only after success.
5. Test limited storage, unavailable metadata, missing APK, checksum mismatch and a different signing certificate. Verify retry and ordinary app access. Test below a mandatory minimum with a verified package, then withdraw the release and verify recovery. Repeat in airplane mode and in the ordinary PWA.
6. Open multiple web tabs. Leave an active fee, attendance, admission or settings operation in one tab and deploy a compatible test web revision. Check that the update waits for the work to finish. Verify offline shell behavior afterwards.
7. On actual Android, test full-screen Digital Asset Links, shared Chrome storage, Android installer behavior, notifications and passkeys. Compare square, circular and rounded launcher masks. On iPhone, check installation, the Home Screen icon and live Web Push.

Cloud build checks and host simulations do not establish physical installation, background scheduling, actual Android Package Installer confirmation or live push delivery.
