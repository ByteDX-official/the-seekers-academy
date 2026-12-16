# Post-implementation acceptance report

Draft PR #1 was audited clause by clause against the original Master Development Specification v1.0. The audit remains on `development/academy-pwa` for the owner’s local pilot. The [compliance matrix](COMPLIANCE_MATRIX.md) records 108 requirements, with 91 PASS, 12 PARTIAL, 5 UNVERIFIED and 0 MISSING.

## Local verification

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

## Fixes and regressions covered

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

## Still open before production

| Priority | Check or limit |
| --- | --- |
| Before release | Owner verifies the [PowerShell instructions](../README.md) on the laptop. The audit ran on Linux Chromium. |
| Before release | On an approved HTTPS staging origin, verify physical Android and iPhone installation, iOS Home Screen activation and permissions, real Push subscription and delivery, platform passkeys and an installed-app update. Provider responses in the audit were simulated. |
| Before release | Measure free-tier Worker CPU, subrequests, D1 query/write pressure, and representative phone LCP, INP, CLS and 3D performance. Inspect actual WhatsApp/bank details and verify the chosen production origin. |
| Before release | Rehearse a full encrypted backup restore with owner passkeys and confirm Urdu receipt print shaping on the target laptop. The local rehearsal verified a copied fictional D1 store. |
| Remaining local limits | Some owner form details and validation/native browser strings still use English fallback. Several secondary administration lists remain bounded. Automated axe scans do not establish full manual WCAG 2.2 conformance. |

The [scope matrix](COMPLIANCE_MATRIX.md), [screen captures](SCREENSHOTS.md) and [Windows instructions](../README.md) are the review handoff. Start the local owner setup at http://localhost:5173/setup.
