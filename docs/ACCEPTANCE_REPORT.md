# Acceptance report

## Android 1.0.1 startup hotfix

The confirmed cause was the direct APK's data-less handoff to Browser Helper without NEW_TASK. In 2.8.0 the helper copied the very same component with NEW_TASK, and the second instance finished because the first was still counted. The shipping sequence exited before provider discovery. The fix performs the first handoff explicitly with the required task flag and guards final dispatch to an external browser. The package identity, Academy origin and existing signing-key requirement remain in place.

| Local check | Result |
| --- | --- |
| Android 13 lifecycle and generated manifest | Seven Robolectric tests passed using Browser Helper 2.8.0 and the generated direct project. They reproduced the original double-finish sequence and covered the corrected cold, warm and repeated launches, App Links, trusted-intent extras, missing browser and update settings. |
| Android output | Built direct APK 1.0.1 (code 2) and Play AAB. The direct fixture was aligned, signed with an isolated test key and verified with v2/v3 signatures. The same test identity passed signer-continuity checks across 1.0.0 and 1.0.1. The signed hotfix fixture is 1,484,789 bytes. The Play manifest excludes the direct installer and update service. |
| Existing tests | TypeScript, ESLint, the web build, 24 Vitest tests, seven Playwright scenarios and 27 Java updater assertions passed. |

The updated APK has not been run on physical Android. The [startup hotfix guide](ANDROID_STARTUP_HOTFIX.md) contains the exact Windows steps to sign and install 1.0.1 in place with the existing permanent key and the Samsung Android 13 checks. Production data, the database schema and Cloudflare deployment were outside this verification.

## Android release, web updates and presentation

The update builds from the Owner's deployed 2272a2d6b2d3. No new migration is required. The production data, Worker, D1 binding and credentials were outside development and verification.

| Area | Verified evidence |
| --- | --- |
| Native identity and version | Actual direct 1.0.0 and 1.1.0 APKs built with JDK 21 and SDK 36. Android tooling reported the expected package, launcher, versions, SDK 24 minimum and SDK 36 target. The locally signed fixtures verified with v2/v3 signatures. |
| Release staging and delivery | The stager accepted a higher version under the same certificate and a verified unchanged web-only restage. It rejected a different signer. A local certificate-backed HTTPS Worker returned byte-identical APK contents, attachment and JSON MIME types, the matching Digital Asset Links fingerprint and mandatory policy. Fixture keys were disposable and the actual APKs were kept outside Git. |
| Native update policy and network | Twenty-seven host Java assertions cover first release, optional and mandatory policy, offline or missing/invalid release recovery, Wi-Fi default, separate cellular consent, mismatched checksum/package/version/signer, and bounded stream progress and interruption. Direct APK and Play-channel AAB compiled. The Play manifest excludes the job and direct-install permission. |
| Browser update and time | Existing portal regression and accessibility scans use isolated local D1. New Chromium scenarios exercise the service-worker update handshake with an unsaved form and browser/PWA exclusion from native controls. Karachi time tests cover midnight, noon, afternoon and UTC boundary conversion. Public, attendance and Owner displays use centralized formatting. Batch entries here use the Academy session rather than their own structured schedules. Date-only receipts stay date-only. |
| Icon alignment | Rebuilt 192px, 512px, maskable and Apple Touch icons from the original mark. The generator measures visible artwork and asserts center alignment and the maskable safe circle. Bubblewrap builds used the same source assets for adaptive launcher and splash. Existing browsers or launchers may cache an old icon. |
| Windows release workflow | PowerShell helpers pin the toolchain, create a detached worktree, write private JSON without a BOM, and verify alignment and signatures. The commands use analogues exercised in Cloud Linux. Windows PowerShell and an Owner-held signing key were unavailable in Cloud. |

TypeScript, ESLint, the production build, 24 Vitest tests, seven Playwright scenarios and 27 Java host assertions passed. The browser suite included the existing Owner and family journeys, accessibility checks, viewport sweeps, fees, attendance, passkey recovery, shared profiles, offline behavior and notification onboarding. The isolated release proof verified both signed artifact delivery and UTF-8 BOM handling in policy and descriptor files.

### Screens and remaining verification

- [Before and after icon masks](screenshots/releases/icon-alignment.png)
- [Attendance before](screenshots/post-deployment/attendance-after.png) and [attendance with 12-hour time](screenshots/releases/attendance-12-hour-mobile.png)
- [Public hours on mobile](screenshots/releases/public-12-hour-mobile.png)
- [Web update deferred by an active form](screenshots/releases/web-update-deferred.png)

The Cloud host lacks a configured Android emulator and hardware acceleration. Actual Android background scheduling, Wi-Fi changes under real radio conditions, installer confirmation and cancellation, existing browser cookie continuity, operating-system notification presentation and Play behavior still require device checks. No native screenshots are claimed. The official APK must be signed by the Owner on Windows and verified against the live origin after a separately approved deployment. See the [device checklist](DEVICE_TESTING.md#android-release-and-update-device-checklist) and [exact Windows commands](PRODUCTION_ANDROID_RELEASE.md).

## Installability, Android fallback and notification onboarding

The earlier listener lived in a React component. Events sent before hydration could be missed and component lifetime could discard an available prompt. The new document-head bootstrap captures and retains the event through SPA navigation. The manifest uses its existing identity, scope and start URL. Manifest requests bypass the precache and have explicit JSON and revalidation headers. The activation header wraps its language selector below the Academy name when space is limited. The previously tracked mobile screenshot reproduces the truncated brand name.

| Area | Verification |
| --- | --- |
| PWA and install diagnostics | Browser tests cover a prompt emitted from the head, navigation, native acceptance and cancellation, installed mode, safe copy, the built manifest and icon files, and root service worker activation. A regular Chromium profile reported zero installability errors through DevTools. Browser hints cover Android Chrome, Samsung Internet, embedded browsers and iPhone Safari. |
| Android build | Bubblewrap produced a signed 1.0.0 pilot with package `pk.bytedx.seekersacademy.pilot`. Android SDK tooling verified the v2/v3 signature, package, launcher and notification permission. A private stable-ID fixture passed signature staging. The real local Worker served byte-identical signed APK, the matching Digital Asset Links certificate, and the release descriptor. The same route returns JSON 404 when unstaged. |
| Permission onboarding | Local browser tests cover real D1 activation with simulated permission, failure before server confirmation, one-tap acceptance, automatic repair after reopen, denial, dismissal and unsupported capability. Worker tests exercise active-profile permission, missing/ready state, one shared subscription, independent opt-out and 410 renewal. Existing push tests cover scoped and privacy-safe in-app and service-worker behavior. |
| Upgrade | Migration 0010 is additive. Fresh local D1 applies it with the previous migrations. A private local Wrangler 0009→0010 upgrade preserved all 14 fixture records including passkeys, guardians, shared profiles, device sessions and both subscription types. SQLite integrity and foreign-key checks were clean. |
| Production boundary | The workspace proxy rejected anonymous production asset probes before reaching the origin. No new production screenshots were available in the workspace. The build and signatures were verified locally. Production was outside test execution. |

The pilot is suitable for package installation and browser launch checks. An Owner-signed release and a live HTTPS association are still required for verified full-screen TWA and Android App Links. Actual browser eligibility on the affected phones, Chrome Custom Tabs and managed-device restrictions, iPhone Home Screen installation, physical passkeys or session sharing through the TWA provider, and live Web Push still need the [device checklist](DEVICE_TESTING.md#installation-and-notification-follow-up). Chromium automated prompt tests simulate the event because the browser manages actual menu availability and engagement. Early capture resolves an application-side fault. It cannot establish why a specific phone's menu lacks installation.

TypeScript checking, ESLint, the production build and 20 Vitest tests passed. Five Playwright scenarios passed. The browser suite includes the three portal journeys, accessibility checks, localized activation, Android and iOS installation guidance, onboarding, and synthetic service-worker notification delivery.

The checked-in captures show fictional records only. [Before activation header](screenshots/public-activate-mobile.png), [after on mobile](screenshots/installability/activation-install-diagnostics-mobile.png), [after on desktop](screenshots/installability/activation-install-diagnostics-desktop.png), [Roman Urdu on mobile](screenshots/installability/activation-diagnostics-roman-urdu-mobile.png) and [notification onboarding](screenshots/installability/notification-onboarding-mobile.png).

Use the [production upgrade and rollback runbook](PRODUCTION_0010_UPDATE.md) and [Owner Android build and signing guide](ANDROID_RELEASE.md). APK staging and signing outputs remain outside Git history.

## Production-compatible improvement after 533c0e2

The deployed revision was reproduced in local Wrangler using fictional fixtures. The mobile problem was visible there. The student action buttons, avatar and status shared a shrinking flex row with the student name. Global emergency text wrapping then broke names and references into fragments. The syllabus area had the same contention between subject details and editing controls. The refinement gives the identity and result their own row or column, keeps actions separate at narrow widths, and preserves normal word breaks and touch targets.

The previous invitation response could be lost after D1 consumed the link. Activation now binds a short retry to the original in-memory attempt and verifies a returned session against the browser’s accepted cookie. Safe diagnostic codes distinguish invalid, used, expired, unsupported and interrupted flows. Embedded browsers give clear copy/open guidance. Owner passkey requirements, origin, session lifetimes and credential storage are unchanged. The installation UI distinguishes native prompting, supported manual guidance and an installed display. It avoids disruptive prompts and keeps existing Web Push configuration.

| Area | Local evidence |
| --- | --- |
| Master catalogue | Legacy matching folds ASCII case and whitespace. Duplicate normalized names within a class stay visible for manual review. Class assignments retain original IDs and curriculum. The browser covers creation, duplicate rejection, class copying, optional and inline student subjects, removal and class-specific weighted progress. |
| Lifecycle and attendance | The Owner has a default active filter, dated pauses, reactivation, withdrawal, restoration and guarded deletion. Paused accounts retain historical reads and existing balances. Automatic invoice generation resumes prospectively. Former live attendance controls were retired while historical timestamps and report publication remain. |
| Production-compatible data | Wrangler applied 0009 to a private 0008 fixture with 46 existing rows across 70 tables. All legacy rows matched, with no foreign-key or SQLite integrity failures. Records included passkeys, device sessions, both subscription tables, enrollment, test results, attendance timestamps, finance and notification recipients. The independently checked Owner cookie still worked after upgrade. |
| Authentication and installation | The browser exercises exact activation retry, used and expired links, replacement links, shared-phone scope and stale tabs. A separate test exercises a simulated native prompt, cancellation, installed mode and Android Chrome, Samsung Internet, iOS Safari and embedded instructions. |
| Environment and restrictions | Local development and before/after captures used isolated fictional D1. A read-only check of public production assets was blocked by the environment's network proxy. Production migrations, deployment and production credentials were outside the verification. |

### Final local evidence

- TypeScript, ESLint, the Vite/Workbox production build and 15 Vitest tests passed.
- The three Playwright tests passed in 3.4 minutes on Chromium 156 and Node 24. The browser journey applied all nine migrations to a fresh local D1 store and used fictional records.
- The browser completed 61 axe scans with no reported violations. The screen sweep checked widths of 320, 360, 375, 390, 412, 430, 768, 1024 and 1440 pixels, with English, Urdu RTL and Roman Urdu coverage. A 320 px syllabus spot check at 125% root text size checked long subject words for unwanted line breaks.
- The before/after evidence includes 15 mobile captures. The warm local public page measured 53 ms navigation, 396 ms LCP and zero CLS. The gzipped entry script was 173.98 kB. Measurements reflect the local test configuration.
- The staged diff and screenshot paths were checked for production configuration, database exports and credential patterns. All screenshots use the fictional browser fixture.

Review the [before/after gallery](POST_DEPLOYMENT_SCREENSHOTS.md), the [requirement matrix](COMPLIANCE_MATRIX.md), the [phone checklist](DEVICE_TESTING.md) and the [production update and rollback runbook](PRODUCTION_0009_UPDATE.md). Physical Android and iPhone installations, live push, passkeys under the Owner’s actual Windows/phone configuration, and free-tier production performance still require device and staging evidence. Some inherited secondary UI strings retain English fallback. Browser-managed storage policies can require an additional authorized invitation when the installed shell uses separate storage.

## Final pre-deployment refinement

This release follows the latest Owner workflow requirements on `development/academy-pwa`. Parents now use the app to read attendance, learning, tests, fees, receipts and announcements. The Owner verifies transfers independently and records payment. Parents arrange leave through the Academy contact and the Owner records Approved leave on the attendance roster. Older proof and leave records stay available for Owner review.

| Check | Result and evidence |
| --- | --- |
| Shared phones and identity | Independently activated Parent and Student accounts, one-tap profile selection, isolated stale-tab state, authorized notification routing, and individual or whole-installation revocation. The Owner keeps passkey authentication. |
| Study modes | Examination preparation, School diary support and Combined preparation. The Owner marks a real dated diary entry inline. Student and Parent views reflect the assigned mode. Old entries and fee data are preserved. |
| Billing and attendance | Direct Owner review and receipt generation, including partial allocation; disabled new Parent proof, leave and upload requests; existing one-tap attendance and audit safeguards. |
| Private messages | Owner preview, audience count, optional language text and approved associations. Recipient checks cover role, class, batch, learner and family filters. Service worker uses the Academy icon and Android status-bar badge and sends the user through an authorized in-app destination. |
| Additive D1 upgrade | Applied 0008 to a backed-up local copy at 0007, and to a populated fictional copy. Compared the existing values in 65 tables and 30 rows on the populated copy. The copied records included an existing fictional transfer, allocation and receipt. SQLite integrity and foreign-key checks passed. A separate test loaded previously issued fictional Owner and Parent cookies through the upgraded Worker. |
| Automated evidence | Local configuration validation, TypeScript, ESLint, Vitest, the production build and built-application browser runs. See the final results below. |
| Privacy limits of the test | Browser and provider checks use fictional records, virtual passkeys, simulated transport and a synthetic service-worker event. Device delivery, lock-screen behavior and timing depend on each OS and permission. |

### Final verification results

| Check | Measured result |
| --- | --- |
| Local configuration, code checks and build | `config:check`, strict TypeScript, ESLint and the production Vite/Workbox build passed. `deploy:check` rejected the placeholder local configuration as intended. |
| Vitest | 14 tests passed across two files. Coverage includes old sessions and passkey records, D1 migration, date and payment rules, attachment signatures, RFC Web Push encryption, one push job per shared device, and simulated retry and expiry. |
| Playwright | Both tests passed in 5.4 minutes on Debian Linux, Node 24.22.3 and Chromium 156.0.8078.79. The portal journey applied all eight migrations to fresh D1 with `PUSH_ENABLED=false`. It covered activation, cross-tab scope, family privacy, study modes, quick collection, inbox targeting, legacy records, receipt access, language persistence, offline behavior and Owner recovery. The separate case calls the compiled service-worker handlers at a simulated OS boundary and checks the routed application request in Chromium. |
| Accessibility and screenshots | The suite completed 58 axe scans with no reported violations. Gallery routes were checked at 320, 390 and 430 px. The gallery contains 62 verified desktop/mobile pairs, including editable school diary, shared profiles, Roman Urdu and the composer. |
| Local browser performance | Sample warm public-page navigation was 99 ms with 456 ms LCP and 0 CLS. Gzipped entry JavaScript was 165.98 kB. The optional separately loaded cap and chart were 246.63 kB and 115.42 kB. These are local measurements. |

### Laptop and release gates

Follow the [preserving PowerShell update commands](../README.md#update-an-existing-checkout) and the [manual owner checklist](PRE_DEPLOYMENT_CHECKLIST.md). Physical Android installation, iPhone Safari Home Screen installation, production-class passkeys, real HTTPS Web Push, notification badges, permission handling and device update behavior remain open. Measure Worker/D1 free-tier limits and performance on an affordable device, and rehearse an encrypted restore using the target laptop. Some inherited secondary administration and native browser validation strings can still use English. Some Owner rosters and composer catalogues use bounded lists. Large push audiences can drain over several scheduled runs. App-icon unread counts reflect the active profile while the app is open. Automated axe coverage is a supplement to manual accessibility review.

The [compliance matrix](COMPLIANCE_MATRIX.md) includes the superseding requirements. The [screenshot gallery](SCREENSHOTS.md) shows the tested fictional application. Production deployment and merge remain pending Owner approval.

## Final Owner acceptance refinements

Historical results from the previous release follow. The latest refinement retires new proof and leave submissions.

The owner confirmed the existing branding, general interface, family portals and in-app updates in a laptop pilot. This round focused on incoming Owner review alerts, faster daily work, Roman Urdu, and enrollment data entry.

| Area | Result and evidence |
| --- | --- |
| Missing Owner alert | Reproduced against `8178c63`. A fictional proof returned success and the Owner's in-app feed had no corresponding alert. Both proof and leave submissions now include an Owner-only event in the same transaction. |
| Privacy and manual review | Owner links open the exact proof or leave request. A bank transfer remains pending until an Owner records the verified payment or rejects the proof. The guardian receives one decision. The current outbox uses generic push content and the authenticated Updates screen. |
| Attendance | Inline Present, Late, Absent, Approved leave and Holiday buttons use the row's saved version. Loading, confirmed success and errors appear on the affected row. Live actions and bulk confirmation remain available. |
| Daily academic work | Quick diary entry, inline homework checks, inline owner-estimated coverage and inline test result entry retain explicit publication and correction safeguards. |
| Language and joining history | Roman Urdu uses Latin script and LTR. Account preferences persist. Exact history retains exact dates. Approximate and unknown history are shown at the recorded precision. Concrete dates for operational enrollment and fee rules are separate. |
| Local migration rehearsal | Backed up and upgraded a private copy from 0006 to 0007. The before/after comparison preserved record counts and prior dates and found no foreign-key errors. The source state and configuration were untouched. An automated fixture also verifies passkey/session values, enrollments and fee plans. |
| Build and automated checks | Local configuration validation, ESLint, strict TypeScript, the build, and 12 Vitest tests passed. The Playwright journey passed in 2.7 minutes on Debian Linux, Node 24.22.3 and Chromium 156.0.8078.79. It applied all seven migrations to a fresh isolated D1 store. |
| Accessibility and screens | Axe reported zero violations across 50 automated scans. Portal screens were checked for overflow at 320, 390 and 430 px. The [gallery](SCREENSHOTS.md) includes 54 desktop/mobile pairs with one-tap attendance, registration, proof review, and Roman Urdu screens. |
| Local performance sample | The production entry script is 161.34 kB gzip. The separately loaded 3D cap and chart are 246.63 kB and 115.42 kB gzip, respectively. Warm local Chromium navigation to the public academy profile recorded 174 ms navigation duration, 552 ms LCP and 0 CLS. |
| Release limits | Browser and OS dialogs follow the device language. Older Urdu secondary administration strings can fall back to English. The existing staging gates for live delivery, physical phones, runtime limits and encrypted restore remain open. |

Install the tested update using [the existing-checkout PowerShell instructions](../README.md#update-an-existing-checkout). Draft PR #1 is the review branch. Cloudflare deployment and production approval remain with the owner.

## Prior specification audit

Draft PR #1 was audited clause by clause against the original Master Development Specification v1.0. The audit remains on `development/academy-pwa` for the owner’s local pilot. The [compliance matrix](COMPLIANCE_MATRIX.md) records 108 requirements, with 91 PASS, 12 PARTIAL, 5 UNVERIFIED and 0 MISSING.

### Local verification

| Check | Result and evidence |
| --- | --- |
| Environment | Codex Cloud Linux, Node 24.22.3, npm 11.19.1 and headless Chromium 156.0.8078.79. |
| Reproducible install | Clean npm ci from the existing lockfile succeeded in a separate directory. Local setup and configuration checks passed. |
| Local D1 | All six migrations applied to an empty database. Migration 0006 also applied in place on an existing database at 0005. The browser runner generated its own fixture token and served the built Worker and SPA. Both `npm run dev` and `npm run preview` served the app and session API at `http://localhost:5173`. |
| Build, lint and types | Vite/Workbox build, ESLint and strict TypeScript passed. The entry JavaScript is 140.71 kB gzip. The separately loaded cap and assessment chart are 246.62 kB and 115.42 kB gzip, respectively. |
| Automated tests | Nine Vitest tests passed across two suites, including independent Web Push decryption and VAPID signature validation, invoice calendars and reminders, and simulated delivery retry and expiry. One Playwright journey passed in 1.9 minutes across all three portals and the public screens using fictional data. |
| Accessibility and responsive evidence | The browser completed 43 axe scans with no reported violations and checked gallery routes for overflow at 320, 390 and 430 px. The gallery pairs 1440 px desktop and 390 px mobile captures for 45 screen variants, including the Urdu guardian screens. [Screenshot gallery](SCREENSHOTS.md). |
| Local performance sample | Warm local Chromium navigation to the public academy profile recorded 50 ms navigation duration, 400 ms LCP and 0.00623 CLS. Physical device and production network measurements are still open. |
| Backup rehearsal | Wrangler exported a disposable database containing a fictional row. Copying its local D1 state to a separate location restored the row. The Windows backup commands reflect Wrangler’s default persistence path. |
| Production preflight | The checked-in localhost/placeholder UUID configuration was rejected as expected. The audit used local D1 and made no Cloudflare deployment or resource changes. |

### Fixes and regressions covered

| Area | Change and verification |
| --- | --- |
| Session persistence and recovery | Browser checks restored cookie state, rolling idle renewal, absolute expiry, current authenticator, a separate recovery authenticator and stale owner reauthentication. Replacing an active device commits with the invite or credential transaction. |
| Family isolation | Removing the last active link revokes sessions and unredeemed invitations, and adding a link later cannot re-enable the old session. A guardian with one authorized sibling sees only that learner’s allocation on a shared receipt. Tested direct records, fees, invitations, proof paths and student access. |
| Fee accounting | Added an independent overdue reminder based on the actual invoice due date, separate from the cycle-offset reminders. Verified month-end/leap cycles, next-cycle prepayment, late partial sibling allocations, repeated requests, simultaneous allocation attempts and reversal. |
| Learning and syllabus | Historical subject selection follows the enrollment active on the record date. The migration workflow can capture dated documented test marks and weighted-unit baselines. Verified empty and multi-subject days, absent-selection validation, published homework status, coverage mode confirmation and a change from draft scores to a corrected result. Concurrent stale writes are rejected with transactional preconditions. |
| Attachments | Replaced header-only checks with bounded container and image dimension validation. Browser checks a valid 1 MiB file across chunks, a missing tail chunk, simultaneous quota reservation, unsupported media, safe download headers and private proof/report ACLs. Dedicated public achievement photos use owner and guardian consent, and unpublishing blocks subsequent reads. |
| Notifications | Old notice versions leave the current feed and cannot be sent by a queued job. Test alerts target the current device when push is enabled. Added explicit revision reminders and separate checkout/leave preferences. Tested in-app reads, audience deduplication, emulated cron and provider retry, acceptance and expiry with a stub. |
| Urdu and UI | Expanded parent-facing, navigation, public and common owner translations. Fixed the profile control’s visible-label mismatch, the assessment chart’s keyboard accessibility and unread indicator semantics. Added touch-size improvements, mobile dialog sheets, a branded loading state and a scoped notification-to-child link. |
| Operations | Added owner-controlled public promotions. Corrected the unsupported local D1 export flag and verified a fictional folder restore. |

### Still open before production

| Priority | Check or limit |
| --- | --- |
| Before release | Owner verifies the [PowerShell instructions](../README.md) on the laptop. The audit ran on Linux Chromium. |
| Before release | On an approved HTTPS staging origin, verify physical Android and iPhone installation, iOS Home Screen activation and permissions, real Push subscription and delivery, platform passkeys and an installed-app update. Provider responses in the audit were simulated. |
| Before release | Measure free-tier Worker CPU, subrequests, D1 query/write pressure, and representative phone LCP, INP, CLS and 3D performance. Inspect actual WhatsApp/bank details and verify the chosen production origin. |
| Before release | Rehearse a full encrypted backup restore with owner passkeys and confirm Urdu receipt print shaping on the target laptop. The local rehearsal verified a copied fictional D1 store. |
| Remaining local limits | Some owner form details and validation/native browser strings still use English fallback. Several secondary administration lists remain bounded. Automated axe scans do not establish full manual WCAG 2.2 conformance. |

The [scope matrix](COMPLIANCE_MATRIX.md), [screen captures](SCREENSHOTS.md) and [Windows instructions](../README.md) are the review handoff. Start the local owner setup at http://localhost:5173/setup.

## Assessment Engine

The current Grade 10 Mathematics edition uses the PECTAA revised 1266 board pattern with original questions. English and Urdu include original chapter and 75-mark practice within the edition rules. The [assessment acceptance report](assessment/ACCEPTANCE_REPORT.md) records the local evidence and remaining production checks.
