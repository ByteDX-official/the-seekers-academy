# Acceptance report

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
