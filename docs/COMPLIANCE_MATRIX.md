# Master specification compliance matrix

Audit of [Master Development Specification v1.0](../The_Seekers_Academy_Codex_Master_Prompt.md), against draft PR #1. The line references refer to the original file. Compound clauses are split where their status differs.

**PASS** means the requirement is implemented, with the indicated test or inspection. **PARTIAL** identifies a concrete limitation. **MISSING** means the requested feature is absent. **UNVERIFIED** means independent evidence from the target environment, manual review or external provider is still required.

**Evidence abbreviations** — Browser is the [Playwright pilot](../tests/browser/portals.spec.ts). Unit is the [domain and cryptography suite](../tests/domain.test.ts). Business is the [billing/outbox suite](../tests/business.test.ts). Gallery is the [screen index](SCREENSHOTS.md). Inspect identifies code or artifacts examined directly. The [acceptance report](ACCEPTANCE_REPORT.md) records actual execution results.

## Android release and intelligent updates

| Requirement | Status | Evidence and limits |
| --- | --- | --- |
| Existing app, accounts, production origin and schema | PASS | Same Bubblewrap TWA and Worker. No migration or production changes. Existing portal regression with isolated D1. |
| Detect web updates and wait for safe reload | PASS locally | Waiting worker checks open tabs, form saves, unsaved edits and mutation requests. Chromium simulates the service-worker protocol while an edited form is open. Older tabs retain the browser lifecycle. |
| Native installed version and Owner status | PASS locally | Android Package Manager supplies installed version and certificate. Owner status is deployment-backed and read-only. Browser/PWA pages are outside native enforcement. |
| Release metadata, signing, DAL and same-origin download | PASS locally | Two aligned, signed direct test APKs and local HTTPS Worker verification. Nonexistent or invalid metadata produces no advertised release. |
| Device-wide auto download and recovery | PARTIAL | Android jobs and native controls compile. Host network policy and interruption tests pass. Scheduling, persistence, storage and automatic downloads on affected phones need device verification. |
| Optional, mandatory and cancellation behavior | PARTIAL | Host policy, checksum and signer tests pass. Native UI and installer cancellation require actual Android. |
| Play channel and AAB readiness | PASS locally | Separate AAB built without direct installer jobs or permissions. App Signing, upload and actual Play installs require separate approval and device verification. |
| 12-hour formatting and icon alignment | PASS locally | Unit boundary tests, localized browser scenarios, mask-safe geometry and before/after screenshots. Cached launcher icons refresh on the browser or OS schedule. |
| Windows official signing and release workflow | PARTIAL | Exact Windows commands and fail-safe helpers provided. Physical Windows signing, publication and device validation remain Owner checks. |

## Installability and notification follow-up

| Requirement | Status | Evidence and limits |
| --- | --- | --- |
| Early install event, SPA retention, existing identity and asset integrity | PASS | `public/pwa-init.js`, `src/InstallDiagnostics.tsx`, built Chromium manifest and icon checks and root service worker. |
| Private copied diagnostics, browser-controlled explanations and narrow activation header | PASS | Allowlisted fields, copy tests, 320 px viewport and localization checks in Playwright. |
| Signed Android fallback and conditional download | PASS | Bubblewrap, signed pilot and stable-ID local fixture, APK signature and actual Worker asset checks. The public option requires the Owner's signed release. |
| Production Digital Asset Links, affected-device installation and TWA behavior | UNVERIFIED | Local release association and byte-for-byte download verified. Live production assets, Android device verification, passkey and cookie-provider behavior need the device checklist. |
| Localized post-activation and returning-device onboarding | PASS | `NotificationSetup.tsx`, English, Urdu and Roman Urdu labels, Playwright capability and permission states, backend confirmation before success. |
| Readiness monitoring, shared device consent and expired subscription recovery | PASS | 0010, Owner devices and roster, Worker tests with real permission-report and subscription routes. |
| Additive upgrade preserving accounts and existing subscriptions | PASS | Fresh local Wrangler D1 and previous-schema fixtures with passkeys, sessions and shared subscription rows. |
| Live notification delivery and APK notification permissions on hardware | UNVERIFIED | Synthetic browser and provider tests. Device delivery and Chrome's notification delegation need real Android and iOS. |
| Production safety | PASS | No deployment, remote migration, signing key in Git, merge or paid integration. |

## Production-compatible follow-up

| Requirement | Status | Evidence and limits |
| --- | --- | --- |
| Preserve the existing stack, production secrets, passkeys, devices and data | PASS | Additive migration uses the same tables and bindings. Fictional previous-schema upgrade and existing-cookie test in `tests/business.test.ts`. |
| Reusable master names, class defaults, copy, search, select, remove or archive | PASS | `worker/subjects.ts`, `src/owner/SubjectCatalogue.tsx` and Playwright class assignment and registration workflows. |
| Preserve class-specific curricula and historical subject identity | PASS | `0009_catalogue_lifecycle.sql` links the original subject ID. D1 fixture preserves coverage, weights, chapters and exam marks. Ambiguous names are listed for manual mapping. |
| Student-specific subjects and diary-mode defaults | PASS | Student form preselects exam/combined defaults. Optional subjects and inline master creation preserve earlier registration fields. Diary-only starts unselected. |
| Responsive screens, long words, touch and layouts | PARTIAL | Playwright viewport sweeps and enlarged-text spot check, comparative screenshots and axe. Physical text scaling, mobile keyboards and installed safe areas need manual device validation. |
| Temporary pause, archive, restore and sibling security | PASS | Browser asserts paused reads, scoped attendance, fee resumption, revocation, restored eligibility and sibling access. Existing historical records stay with the Owner. |
| Permanent deletion of unused records | PASS | Recent Owner verification, exact reference and transactional dependency checks. Browser verifies wrong reference, blocked history and successful unused removal. |
| Simplified one-tap attendance | PASS | Present, Absent, Late and Approved Leave, duplicate protection, legacy timestamp preservation and existing daily close. Old live API modes are rejected. |
| Cross-device activation reliability and diagnostics | PARTIAL | Same-attempt replay, cookie check, replacement invites and localized embed/browser help verified locally. Physical device reports and actual browser capability still require follow-up. |
| Native install action and fallback | PASS | Playwright mocked prompt, cancellation and installed states. Local build verifies manifest and asset routes and tests browser guidance. |
| Real Android, iOS, production HTTPS assets and live push | UNVERIFIED | Local chromium/Workbox integration, offline routing and synthetic delivery evidence. Physical installation and provider outcomes are separate device checks. |
| Production migration, backup and controlled rollback | PASS | Local Wrangler fresh/upgrade tests. Owner-only PowerShell instructions, encrypted export and Time Travel rollback procedure. |
| Files, verification and handover | PASS | Acceptance report, before/after gallery, manual checklist and reviewed draft branch. |

## Final pre-deployment refinement

These rows apply the latest Owner instructions where they supersede the original specification. The older audit below records what was verified for those releases. See the [latest acceptance report](ACCEPTANCE_REPORT.md) for commands, test limits, and release gates.

| Requirement | Status | Implementation evidence and test coverage |
| --- | --- | --- |
| 1. Preserve stack, branding and historical data | PASS | Worker, React, original design, Cloudflare D1 and original media remain. Migration 0008 was rehearsed on a private D1 copy. Vitest compares preserved credential and history values. |
| 2. Simple responsive flows in all three languages | PARTIAL | Parent home is a scrollable summary. Student learning and Owner quick actions use existing components and themes. Browser checks cover 320–430 px layouts, keyboard semantics, axe, and RTL/LTR. Manual WCAG review and some inherited fallback strings remain. |
| 3. Separate Parent/Student activation and shared-phone profile selector | PASS | Exact invitation-to-account and installation-to-session bindings in `worker/auth.ts`. Playwright adds two independently authorized identities, switches across tabs, and checks scoped requests. Owner retains passkey access in a separate browser profile. |
| 3. Privacy, profile removal, stale state and revocation | PASS | HttpOnly cookies, server scope checks, in-memory query resets, cross-tab invalidation and no API service-worker caching. Tests cover mismatched scope, private receipt/child isolation, profile removal, Owner revocation and offline private views. |
| 4. Parent and family management | PASS | Registration accepts a verified parent with optional contact, or an existing authorized parent linked to a sibling in the selected family. Existing explicit links remain authoritative. Browser checks new and existing family onboarding. |
| 5. Exam, school diary and combined modes | PASS | `worker/school-diary.ts` and `worker/portal.ts` implement real diary states and mode-aware dashboards. Browser checks diary quick marking, visible mode-dependent data and preservation after mode changes. |
| 6. Read-only Parent portal | PASS | Parent home shows notices, siblings, attendance, learning, tests, fee status, receipt and contact. Parent/Student direct-request checks cover privacy. Preferences, document viewing and profile switching remain. |
| 7. Verified payments, receipts and legacy proof history | PASS | New Parent form and API submission removed. Owner quick payment defaults to the actual open invoice. Browser verifies partial collection, invoice allocation, payment notification, receipts and legacy reviews. Accounting unit tests cover advance billing and due dates. |
| 8. One-tap attendance, direct leave and existing holidays | PASS | Attendance keeps inline statuses, row conflicts, live timestamps and bulk safeguards. Browser checks one-tap marking and corrections, failed saves and disabled Parent leave submission. Legacy leaves remain reviewable. |
| 9. Daily Owner efficiency and publication controls | PASS | Quick fee collection, one-tap diary, family onboarding and composer supplement inline attendance, existing academics, homework and tests. Browser drives major operations and checks draft, confirmation and correction safeguards. |
| 10. Student learning portal and privacy | PASS | Dashboard presents mode-relevant diary, learning, attendance, homework, tests, material and authorized contact. Browser/API checks deny Parent finances and unrelated profiles. |
| 11. Private custom messages, role and audience intersection | PASS | `worker/messages.ts` stores audience snapshots, language variants and attachments. Composer provides templates, count, preview, history and idempotency. Browser verifies role/class, batch, family and individual matching, optional preferences and recipient access. |
| 12. OS notification branding, safe private delivery and shared profiles | PASS | Existing VAPID/Web Push, distinct icon and monochrome badge, manifest and private record resolver. Playwright exercises the compiled service worker against a simulated notification and click boundary. Node tests independently verify encryption, one shared-device job, opt-out, retry and expiry. |
| 12. Physical Android/iPhone and live provider delivery | UNVERIFIED | Requires approved HTTPS staging and physical devices. Fixture transport and simulated service-worker events provide local evidence. |
| 13. Brand, motion and mobile performance | PARTIAL | Preserved typography, posters and theme. Browser verifies widths, assets and a local timing sample. Affordable Android performance and platform installation require direct measurement. |
| 14. Additive migration and data preservation | PASS | Wrangler applied 0008 to new D1 and to a copy at 0007. Sorted legacy values and SQLite integrity were compared. Account/passkey fixture tests checked original values and migration defaults. |
| 15. Automated tests and accessibility | PASS | TypeScript, ESLint, production build, Vitest, Playwright, axe and synthetic images. See the acceptance report for the measured results. |
| 16. Docs and PowerShell instructions | PASS | README covers fresh install and database-safe updates. The [manual checklist](PRE_DEPLOYMENT_CHECKLIST.md) covers review from first launch through physical devices. Windows execution remains a laptop review gate. |
| 17. Project restrictions | PASS | Development branch and draft PR only. Local emulated database and fictional fixtures. Production setup remains subject to Owner authorization. |
| 18. Handover | PASS | Draft review, acceptance report, this matrix, reviewed screenshots and PowerShell commands. |


## 0–2. Delivery constraints, product and architecture

| ID | Spec | Requirement | Status | Implementation evidence and test coverage |
| --- | --- | --- | --- | --- |
| 0.01 | 0, L7 | Inspect workspace, preserve unrelated work, execute phases and use local emulation | PASS | Original spec preserved; [phases](DEVELOPMENT_PHASES.md), fresh D1 and Browser. |
| 0.02 | 0, L7 | No purchase, DNS, billing, deployment, production resources or real student records without approval | PASS | Local placeholder DB and [fictional fixture](../scripts/demo.mjs). Production preflight rejects local settings. |
| 0.03 | 0, L7 | Identify and preserve actual academy and Code Minor posters, colors and wordmarks | PASS | [Original assets and provenance](../assets/licenses/README.md); both original PNGs are preserved, Gallery. |
| 0.04 | 0, L7 | Reversible decisions and honest evidence in MEMORY and delivery report | PASS | [MEMORY](../MEMORY.md) and [Acceptance](ACCEPTANCE_REPORT.md). |
| 1.01 | 1, L11 | One responsive PWA, owner, guardian, student, limited public academy and Code Minor | PASS | [Router](../src/App.tsx), [manifest](../public/manifest.webmanifest), Browser/Gallery. Physical install is separately unverified. |
| 1.02 | 1, L11 | Single owner, configurable 15:15–19:00 session, standard/custom classes, batches, promotion and scalable schema | PASS | [Catalogue and enrollments](../worker/owner.ts), [D1](../migrations/0001_core.sql). Browser tests second-owner denial and promotion. |
| 1.03 | 1, L11 | English/Urdu, RTL, persistent preference, correct role defaults | PARTIAL | [i18next](../src/i18n.ts), [auth defaults](../worker/auth.ts), Browser verifies English LTR, Urdu RTL and the persisted Roman Urdu preference. Legacy Urdu coverage and browser/OS-controlled text can still use the platform language. |
| 1.04 | 1, L11 | Asia/Karachi, PKR and no required paid service | PASS | [Calendar](../shared/calendar.ts), [fees](../worker/fees.ts), Unit/Business. |
| 1.05 | 1, L13 | Flexible actual learning, never missing-subject lists, labels or quotas | PASS | [Diary and report](../worker/academics.ts), [portal DTO](../worker/portal.ts). Browser verifies empty and multiple-subject days. |
| 1.06 | 1, L13 | Actual homework, published assessments, cumulative coverage distinct from mastery, private plans, physical-only tests | PASS | [Academics](../worker/academics.ts), [family UI](../src/Family.tsx). Browser checks draft privacy and marked-zero versus absence. |
| 1.07 | 1, L13 | Leave and official WhatsApp, no member directory/contact exposure, peer chat or public comments | PASS | [Allowed routes](../worker/index.ts) and [family profile](../src/Family.tsx). Browser probes private scopes. |
| 2.01 | 2, L17 | Required framework, UI, motion, form, localization, chart and test stack with locked versions | PASS | [Dependencies](../package.json), [lockfile](../package-lock.json); Radix primitives, build, lint and tests. |
| 2.02 | 2, L17–19 | One same-origin Worker; official Vite plugin, Wrangler source of truth; no remote local bindings or Pages | PASS | [Build](../vite.config.ts), [Wrangler](../wrangler.jsonc); official v1 plugin pin preserves Wrangler compatibility. Browser uses built Worker/SPA. |
| 2.03 | 2, L19 | Exact Worker/D1 names, entry, compatibility date, SPA routing and Worker-first API, local UUID, migrations, workers.dev, cron, free settings | PASS | [Wrangler](../wrangler.jsonc). Inspect/build and seven local D1 migrations. |
| 2.04 | 2, L17 | Node LTS, npm lockfile, no CDN fonts, trackers or AI API | PASS | [Entry](../src/main.tsx), local fonts, locked build and clean install. |
| 2.05 | 2, L19–20 | Refuse placeholder production configuration; same-origin API, JSON errors, prepared SQL, server-derived roles and validation | PASS | [Config](../scripts/config.mjs), [Worker](../worker/index.ts), [core](../worker/core.ts). Browser checks JSON 404, origin and ACLs. |
| 2.06 | 2, L20 | DTOs, pagination and indexes throughout | PARTIAL | Main lists use cursors and explicit fields. Several bounded administrative/reference lists and duplicated frontend/backend shapes remain. [API](API_CONTRACTS.md). |
| 2.07 | 2, L21 | Private D1 chunk storage, 1 MiB and 128 KiB chunks, atomic write and complete reads | PASS | [Files](../worker/files.ts) and [schema](../migrations/0001_core.sql). Browser verifies full 1 MiB byte equality, incomplete-read denial and concurrent quota. |
| 2.08 | 2, L21 | JPEG/PNG/WebP/PDF allowlist, signature/type/size, image compression, safe filename/download and vetted HTTPS alternative | PASS | [Container checks](../worker/file-format.ts), [upload](../src/api.ts), [file routes](../worker/files.ts). Unit and Browser check malformed inputs and headers. Full file malware scanning is outside this baseline. |
| 2.09 | 2, L21 | Quota/orphan cleanup and actual free-tier storage CPU/query/memory budget | PARTIAL | Quota trigger, chunk size and scheduled cleanup inspected; Browser tests quota. Live resource budget remains unverified. |
| 2.10 | 2, L22 | Web Crypto/VAPID, egress allowlist, generic payload, bounded leases/retry/expiry and in-app alert first | PASS | [Outbox](../worker/alerts.ts); Unit independently decrypts and verifies VAPID; Business simulates transient and expired provider outcomes. |
| 2.11 | 2, L22 | Real provider acceptance/delivery and measured free-tier compute and subrequests | UNVERIFIED | Local send stub and RFC evidence exist. Live HTTPS staging is outside this audit. |

## 3. Authentication, privacy and security

| ID | Spec | Requirement | Status | Implementation evidence and test coverage |
| --- | --- | --- | --- | --- |
| 3.01 | 3, L26 | No family email/password/paid OTP or phone-only identity | PASS | [Activation](../worker/auth.ts), Browser role-bound link and paste flow. |
| 3.02 | 3, L26 | Owner verified WebAuthn, offline recovery and stronger access than family | PASS | [Owner auth](../worker/auth.ts). Browser virtual authenticator covers recovery, old code, prior session invalidation and stale reauth. |
| 3.03 | 3, L26 | High-entropy server-only bootstrap, atomically one owner and remove temporary secret after setup | PASS | [Auth and constraint](../worker/auth.ts), [README](../README.md). Browser rejects repeat bootstrap; owner removes token as documented. |
| 3.04 | 3, L26 | Specific verified role-bound ≥128-bit invitation, hash-only, expiry/revocation/rate limit, atomic consume, fragment cleanup and no logging | PASS | [Invite](../worker/owner.ts), [activation](../worker/auth.ts), [access UI](../src/Access.tsx). Browser covers concurrency, expiration, revoked/replayed invite and limiter. Numeric exchange is optional and unselected. |
| 3.05 | 3, L26 | Siblings and distinct verified guardian devices, no student invitation/elevation | PASS | [Links](../worker/owner.ts). Browser checks two distinct guardian profiles and cross-family/role denial. |
| 3.06 | 3, L28 | Opaque digest-only sessions, host-only HttpOnly/Strict and Secure HTTPS in production, rolling/absolute expiry and recent owner verification | PASS | [Session policy](../worker/auth.ts), [Security](SECURITY.md). Browser checks flags, restored cookie state and renewal. Physical HTTPS separate below. |
| 3.07 | 3, L28 | Direct dashboard, installed-context activation and no recurring login, recovery and revocation documentation | PARTIAL | Browser tests paste/direct flow and session persistence. Native iOS installed storage behavior unverified. [README](../README.md). |
| 3.08 | 3, L28 | Revocable device registry, cleanup push, active account and link checks, privacy/screen-lock advice | PASS | [Sessions](../worker/auth.ts), [owner revocation](../worker/owner.ts), [profile](../src/Family.tsx). Browser verifies revocation and final-link invalidation without resurrection. |
| 3.09 | 3, L30 | Role and record scoping, family-only fees/receipts, student own and general resources, approved public metadata | PASS | [Portal](../worker/portal.ts), [fees](../worker/fees.ts), [routing](../worker/index.ts). Browser checks partial sibling receipt and unrelated guardian denial. |
| 3.10 | 3, L30 | File ACL every request, scoped alerts, origin/CSRF/rate limits, schema/XSS and safe headers | PASS | [Files](../worker/files.ts), [alerts](../worker/alerts.ts), [Worker](../worker/index.ts), [headers](../public/_headers). Browser checks direct URLs, origin and limiter. |
| 3.11 | 3, L30 | Audit logs, private/no-store, no real PII in logs/tests/repo or public cache | PASS | [Audit helpers](../worker/core.ts), [fake records](../scripts/demo.mjs), Browser cache headers and role checks. |
| 3.12 | 3, L30 | Offline shell only, stale/privacy feedback, reconnect with same session | PASS | [SW](../src/sw.ts), [shell](../src/App.tsx). Browser checks absence of offline private records and reconnect. Optional private snapshot unselected. |
| 3.13 | 3, L30 | Owner/guardian consent for identifiable public content, no fake live history | PARTIAL | [Owner consent gate](../worker/content.ts), Browser checks refusal without a consent date. Dedicated photo publication requires explicit consent attestation; original consent documents are kept outside the app. |
| 3.14 | 3, L30 | Fresh owner passkey for backup, encrypted offline storage guidance | PASS | [Backup routes](../worker/index.ts), [README](../README.md); Browser rejects parent/stale owner export. Physical encrypted restore remains unverified. |

## 4. Owner operations, attendance, learning, fees and communications

| ID | Spec | Requirement | Status | Implementation evidence and test coverage |
| --- | --- | --- | --- | --- |
| 4.01 | 4.1, L35 | Setup wizard for academy/contact, calendar, thresholds, catalogue/subjects/exams, bank/QR and enrollment | PASS | [Settings wizard](../src/owner/Administration.tsx), [students](../src/owner/Students.tsx), Browser and Gallery. |
| 4.02 | 4.1, L36 | Historical migration, joining precision and effective enrollment, documented coverage/units/marks, paid-through, guardian and active/inactive | PASS | [Student creation/import](../worker/owner.ts). Browser verifies unknown and approximate dates, only exact duration, blank versus zero coverage, and timed enrollment. Owner refinements supersede compulsory exact dates. |
| 4.03 | 4.1, L36 | CSV preview, duplicates, validation and rollback, no public exposure and no invented histories | PASS | [Import](../worker/owner.ts). Browser verifies duplicate, invalid row, no preview commit, and no partial import. |
| 4.04 | 4.1, L36 | Archive/promotion preserve history, owner search, individual/bulk selection and reusable templates | PASS | [Roster and promotions](../worker/owner.ts), [diary templates](../worker/academics.ts). Browser/Gallery. |
| 4.05 | 4.1, L37 | Daily dashboard for attendance, learning, homework, syllabus, tests, fees, notices, leave, closing and jobs | PASS | [Owner dashboard](../src/Owner.tsx), [Academics](../src/owner/Academics.tsx); all routes in Gallery. |
| 4.06 | 4.2, L40 | Configurable hours/cutoff/review/holiday and no auto-absence; unmarked initial state and unique day/session records | PASS | [Attendance](../worker/attendance.ts), [schema](../migrations/0001_core.sql), Browser. |
| 4.07 | 4.2, L40 | Live arrival and optional checkout, one-tap individual status and corrections, bulk present without fake arrival | PASS | [Attendance transaction](../worker/attendance.ts). Browser verifies a one-tap save, row locking, stale versions, failed saves, null arrival and idempotent bulk marking. |
| 4.08 | 4.2, L40 | Correct status and denominator, working days, leave ranges and owner approval/rejection, dedup alerts/audit | PASS | [Attendance](../worker/attendance.ts) and [portal aggregate](../worker/portal.ts). Browser covers late, review, scope and correction. |
| 4.09 | 4.2, L40 | Immediate present/absent/late notifications; checkout and leave optional | PASS | In-app updates are synchronous; [attendance](../worker/attendance.ts) queues push when enabled. Separate Owner switches control optional checkout alerts and guardian push for a leave decision. Submitters receive in-app decisions. Actual delivery is a separate staging gate. |
| 4.10 | 4.3, L43 | Actual activity types, subject/topic/remarks/files, explicit individual/class/group selection with attending defaults and confirmed exceptions | PASS | [Diary](../worker/academics.ts) and [forms](../src/owner/Academics.tsx). Browser verifies multiple subjects and absent-student guard. |
| 4.11 | 4.3, L44 | Optional due date, verified statuses and remarks, student cannot write, no fabricated missing-homework indicator | PASS | [Homework API](../worker/academics.ts), [reports](../src/Family.tsx). Browser tests premature non-submission, owner check and student denial. |
| 4.12 | 4.3, L45 | Draft review, confirmed consolidation, versioned/idempotent corrections, neutral empty day, private notes, publish-only alerts | PASS | [Daily closing](../worker/academics.ts). Browser verifies empty selection, snapshot change and same-content retry. |
| 4.13 | 4.3, L45 | Dated homework/activities/coverage snapshot in parent view | PASS | [Report timeline and coverage](../src/Family.tsx). Browser reads published snapshot and Gallery shows learning screen. |
| 4.14 | 4.4, L48 | Assigned class/version/units/weights, known weights, estimated/weighted mode, valid 0–100, audit migration and timestamps | PASS | [Progress](../worker/academics.ts), [aggregate](../shared/domain.ts). Unit weighted unknowns and Browser mode change confirmation. |
| 4.15 | 4.4, L48 | Explicit bulk syllabus changes | PASS | [Owner bulk form](../src/owner/Academics.tsx) supports estimates or common curriculum units for explicitly selected learners. Browser exercises weighted-mode validation. |
| 4.16 | 4.4, L49 | Lifecycle and preserve 100%, separate revision, private targets, owner exam dates, no inferred baseline/scores | PASS | [Progress/revision](../worker/academics.ts), [catalogue](../worker/owner.ts). Browser verifies 100% through exam preparation. |
| 4.17 | 4.4, L50 | Physical test schedule, selected learners, marks constraints, statuses, remarks, private publication/corrections and weighted test chart | PASS | [Tests](../worker/academics.ts), [aggregate and paging](../worker/portal.ts), [chart](../src/MarksChart.tsx). Browser verifies zero, absent, drafts and correction. |
| 4.18 | 4.4, L50 | Optional test/revision reminders, no quiz or public ranking | PASS | Flagged test alerts and explicit student revision reminders use the PKT [Cron](../worker/fees.ts). |
| 4.19 | 4.5, L53 | Original billing anchor, month-end clamp, PKT dates, default ten days, advances and future invoices | PASS | [Calendar](../shared/calendar.ts), [invoice generation](../worker/fees.ts). Unit tests leap, 29/30/31 and year boundary. Browser allocates an advance. |
| 4.20 | 4.5, L53 | Idempotent manual/periodic generation, paid-through/opening balance, integer balances, amount snapshots and sibling discounts | PASS | [Fee ledger](../worker/fees.ts), Business checks snapshot stability and covered cycles; Browser repeats reconciliation. |
| 4.21 | 4.5, L53 | Partial/advance payment, family receipt with distinct allocations, confirmation/oldest-first, batch integrity, idempotency and reversal | PASS | [Payments and receipt](../worker/fees.ts), [migration constraints](../migrations/0006_audit_integrity.sql). Browser checks siblings, retry and reversal, and Business verifies due periods. |
| 4.22 | 4.5, L54 | Cash/verified transfer, verified owner bank and QR, proofs pending until manual confirmation, no gateway or bank integration | PASS | [Proof and ledger routes](../worker/fees.ts), [settings](../worker/owner.ts), Browser verifies pending state, Owner-only alert and review link, duplicate handling, cross-family denial and guardian outcomes after manual review. |
| 4.23 | 4.5, L54 | Unique dated receipt with method/allocations, PDF or honest browser print fallback | PASS | [Receipt](../src/Receipt.tsx), Browser and Gallery. Physical Urdu shaping in Windows print is unverified. |
| 4.24 | 4.5, L54 | -3/start/day-5/day-10/overdue configurable reminders, stop paid, partial outstanding, dedup and owner filters, no student alerts | PASS | [Cron](../worker/fees.ts), [Billing](../src/owner/Billing.tsx), Business tests true due date and paid suppression. Browser exercises emulator cron. |
| 4.25 | 4.6, L57 | Prominent pinned/newest notices, materials/files/safe links, read and acknowledgment | PASS | [Notices](../worker/content.ts), [Updates](../src/Updates.tsx). Browser checks publication, acknowledgment and archive. |
| 4.26 | 4.6, L57 | All/single/multiple class labels, community-wide feed and correctly targeted deduplicated account/device push, recipient preview | PASS | [Audience](../worker/content.ts), [outbox](../worker/alerts.ts). Browser comparison family, Business provider stub. |
| 4.27 | 4.6, L57 | Publish/unpublish/edit/pin/archive, marketing opt-in, in-app survives failures, distinct queued/attempted/accepted/failed/read states | PASS | [Owner notices](../worker/content.ts) and [delivery state](../worker/alerts.ts). Browser/Business check stale notices, acceptance vs unread and transient provider failure. |
| 4.28 | 4.6, L57 | User gesture, denial/unsupported help, rotation, cleanup, non-sensitive deep link, offline unread and official WhatsApp | PARTIAL | [Device controls](../src/Family.tsx), [generic worker push](../src/sw.ts); in-app tests and modeled cleanup. Actual browser provider subscription and iOS permission unverified. |
| 4.29 | 4.6, L58 | Public intro/director/offerings/contact/inquiry/share/verified achievement; Code Minor courses, original posters, dates/fees/availability/CTA | PASS | [Public UI](../src/Public.tsx), [public DTO and marketing](../worker/content.ts). Browser publishes a fictional test-only course and files inquiry. |
| 4.29a | 4.6, L58 | Owner-controlled public promotional posts | PASS | [Public promotion editor/API](../worker/content.ts) require confirmation before publication. Browser checks draft/private and public confirmation. |
| 4.30 | 4.6, L58 | Photos in optional consent-based public achievement showcase with verified historical results | PASS | [Photo publication](../worker/content.ts) requires a dedicated purpose, consent date and attestation. Browser checks denial without consent, metadata-safe image retrieval and unpublish. Historical result examples are not seeded. |

## 5–8. UI, data/API, configuration and handoff

| ID | Spec | Requirement | Status | Implementation evidence and test coverage |
| --- | --- | --- | --- | --- |
| 5.01 | 5, L62 | Custom academy and Code Minor palette, brand assets, local licensed heading/body/Arabic fonts | PASS | [Design system](DESIGN_SYSTEM.md), [styles](../src/styles.css), [provenance](../assets/licenses/README.md), Gallery. |
| 5.02 | 5, L62 | AA contrast/labels/focus/status, 48px when feasible, text scaling, logical RTL and numeral direction | PARTIAL | Broad local axe WCAG scans, mobile target styling and Urdu screenshots. Complete WCAG 2.2 manual and assistive-tech review unverified. |
| 5.03 | 5, L64–65 | All specified parent/student/owner screens, desktop and mobile nav, public surface and loading/empty/error/offline/permission states | PASS | [Shell](../src/App.tsx), [owner](../src/Owner.tsx), [family](../src/Family.tsx), Gallery and Browser. |
| 5.04 | 5, L66 | Reusable documented shell/buttons/dialog/sheet/forms/list/selector/banners/rings/timeline/results/receipt/feedback components | PASS | [Primitives](../src/ui.tsx) and [catalogue](DESIGN_SYSTEM.md). Radix dialogs present as sheets on narrow mobile. An independent draggable sheet is not required for these flows. |
| 5.05 | 5, L67 | Nonblocking welcome, procedural lazy 3D cap/books and course tilt/scroll, reduce motion/Lite/WebGL fallback and offscreen pause | PASS | [Cap](../src/Cap.tsx), [Public](../src/Public.tsx), build proves separate chunk. Gallery records public and static fallback. |
| 5.06 | 5, L67 | Subtle progress and navigation motion, accessible safe areas, device-adaptive experience | PARTIAL | Progress/hover motion, safe-area CSS, DPR cap and static fallback in code. Physical iPhone testing unverified. |
| 5.06a | 5, L67 | Brief branded app launch with no artificial delay | PASS | [Branded React fallback](../src/App.tsx) shows the supplied mark only while the actual route loads. Native installed launch appearance is platform controlled. |
| 5.07 | 5, L67 | LCP/INP/CLS goals, 60 fps and 320–430px portrait with Urdu RTL | PARTIAL | Local LCP/CLS measurements and browser viewport checks; representative phone INP/frame timing and iOS viewport unverified. [Acceptance](ACCEPTANCE_REPORT.md). |
| 6.01 | 6, L71 | All named relational entities, constraints, indexes, history, date-only vs timestamps and audit actors | PASS | [Migrations](../migrations), [schema reference](DATABASE_SCHEMA.md), fresh D1 migrate and transaction tests. |
| 6.02 | 6, L71–73 | Atomic batches and tested retry/race integrity, fake fixture isolation, route groups and role contract | PASS | [Routes](../worker/index.ts), [API contract](API_CONTRACTS.md); Browser races invite/quota, Business races outbox. |
| 6.03 | 6, L71–73 | Typed shared DTOs, cursor pagination and idempotency across critical routes, consistent JSON statuses, no production debug | PARTIAL | Main read histories scoped and paginated, payment/activation and publication idempotent. Bounded secondary lists and some independent DTOs remain. Debug scheduling only in local emulator. |
| 7.01 | 7, L77 | Example files, local path, ignored real secrets/backups, secure generation/verification/preservation, no secrets served | PASS | [Setup script](../scripts/config.mjs), [.gitignore](../.gitignore), Browser verifies fixture token unavailable via direct URL. |
| 7.02 | 7, L77–81 | Correct development/prod origin and DB contract, distinct VAPID, server-only setup, disabled by default, no JWT requirement | PASS | [Wrangler](../wrangler.jsonc), [templates](../.dev.vars.example), [preflight](../scripts/config.mjs). Local validation verified; final workers.dev name owner-controlled. |
| 7.03 | 7, L82–83 | Optional scoped CI only, owner bank/WhatsApp settings, production guards and rollback | PASS | [Cloudflare](CLOUDFLARE_SETUP.md), [deployment](DEPLOYMENT.md), [origin middleware](../worker/index.ts). Preflight rejects local inputs. |
| 8.01 | 8, L87–88 | Fresh checkout PowerShell, scripts, lockfile and local/production-like preview | PASS | [Windows guide](../README.md), clean install/build/migrations and browser built-Worker test. Physical Windows check separately unverified. |
| 8.02 | 8, L88 | Fictional-only optional demo, no production credentials, preview shares local D1 | PASS | [Demo guard](../scripts/demo.mjs), [local configuration](../wrangler.jsonc). Browser gets isolated fixture database. |
| 8.03 | 8, L88 | Owner-only remote scripts and safe deploy preflight | PASS | [Package scripts](../package.json), [config guard](../scripts/config.mjs). Local preflight rejection verified; live deployment intentionally unexercised. |
| 8.04 | 8, L88 | Bootstrap/activate/install/push, Windows troubleshooting, secure mobile setup and stable origin guidance | PASS | [README](../README.md), [notifications](NOTIFICATIONS.md). Browser exercises local flows. |
| 8.05 | 8, L88 | Backup export/restore procedure, owner checklist, separate staging data | PASS | [README](../README.md), [deployment](DEPLOYMENT.md). Backup role/reauth coverage. Live restore separate below. |
| 8.06 | 8, L90 | All required documentation, AGENTS/MEMORY, Roman Urdu guide, env, migrations, licenses and lockfile | PASS | [README](../README.md), [AGENTS](../AGENTS.md), [MEMORY](../MEMORY.md), [documentation](.). |

## 9–10. Verification gates and owner-only Cloudflare setup

| ID | Spec | Requirement | Status | Implementation evidence and test coverage |
| --- | --- | --- | --- | --- |
| 9.01 | 9, L94 | Shell/manifest/192/512/maskable, D1 migrations and safe same-origin bootstrap | PASS | Browser opens build and verifies routing, startup and manifest. |
| 9.02 | 9, L94 | Attachment feasibility and Worker-compatible Web Push cryptography | PASS | Browser D1 multichunk test; Unit independently verifies RFC payload and VAPID signature. |
| 9.03 | 9, L94 | Actual browser provider subscription behavior | UNVERIFIED | Local Chromium exercised in-app permission-disabled/test path; real provider subscription requires approved HTTPS. |
| 9.04 | 9, L95 | Setup/links/enrollment/attendance/leave, siblings/two guardians and no routine login | PASS | Browser simulates distinct guardian contexts, restart/cookie and scope tests. |
| 9.05 | 9, L95 | Atomic invitation, expiry/replay/limit, escalation, IDOR, revocation, logout/cache and CSRF | PASS | Browser checks direct denied API paths and isolated activation, archive/revocation and offline privacy paths. |
| 9.06 | 9, L96 | Arbitrary including zero activities, nobody reported absent without explicit exception, no missing-subject derived summaries | PASS | Browser explicit no-report, one/multiple activity, role and attendance tests. |
| 9.07 | 9, L96 | Verified 100% preserved, unknown coverage, mode, test zero/absent/correction and migration/promotion | PASS | Unit math and Browser data actions. |
| 9.08 | 9, L97 | Early/late/partial/sibling/duplicate, calendar month ends/leap years, due windows | PASS | Unit calendar boundaries; Business date-correct fee reminders; Browser advance/partial/reversal and retry. |
| 9.09 | 9, L97 | Cron UTC/PKT, settled suppression, retry idempotency and lock scope | PASS | Unit PKT boundary, Business fake provider and invoice reminder checks, Browser scheduled emulator. |
| 9.10 | 9, L97 | Attachment denial/oversize/malformed input, class target dedup versus general feed and in-app survives failure | PASS | Browser and Business. |
| 9.11 | 9, L98 | Public marketing, Code Minor, RTL/3D/lite, desktop/mobile screenshots, performance and build smoke | PASS | Local Browser, Gallery and reported warm-cache timings. Device performance remains separate. |
| 9.12 | 9, L98 | PWA install/update/offline/recovery | PARTIAL | Manifest, service worker, offline/reconnect and recovery locally checked. Native install and SW update across physical devices unverified. |
| 9.13 | 9, L98 | At least two fictional families and different learners, direct unauthorized URLs and only local DB | PASS | Browser uses isolated profiles and state. |
| 9.14 | 9, L98 | Pilot checklist and prioritized evidence | PASS | [Testing](TESTING.md), [Acceptance](ACCEPTANCE_REPORT.md) and [Windows instructions](../README.md). |
| 9.15 | 9, L98 | Real Android/iOS install and Web Push on approved HTTPS | UNVERIFIED | No staging created. Required owner/device gate. |
| 9.16 | 9, L98 | Live free-tier CPU/subrequest/attachment pressure and native mobile performance | UNVERIFIED | Local emulation and measured local Chromium only. |
| 9.17 | 8–9 | Real Windows PowerShell/laptop run and encrypted restore rehearsal | UNVERIFIED | Portable commands and procedure provided. Cloud checks ran on Linux. |
| 10.01 | 10, L102 | Owner Workers Free, D1 resource/UUID, account ID distinction, no custom zone required | PASS | [Cloudflare setup instructions](CLOUDFLARE_SETUP.md). |
| 10.02 | 10, L104 | Interactive CLI or dashboard, backup, real origin, secrets, triggers, least-privilege CI and no duplicate cron | PASS | [Cloudflare setup](CLOUDFLARE_SETUP.md) and [deployment](DEPLOYMENT.md). |
| 10.03 | 10, L106–118 | Verify official setup references and current dashboard labels | PARTIAL | Official canonical references included. Signed-in dashboard labels and actual account setup were not checked. |
| 10.04 | 10, L120 | Complete local handoff for owner review without deployment or merge | PASS | [Local handoff](../README.md), [acceptance](ACCEPTANCE_REPORT.md) and draft PR #1. |

## Owner acceptance refinements

| ID | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| OA.01 | Owner-only payment proof alert, pending indicator, unread polling, exact review and private push | PASS | [Fees](../worker/fees.ts), [scoped recipient queries](../worker/alerts.ts), [Owner dashboard](../src/Owner.tsx). Browser covers Push disabled, exact destination, retry, pending state and approval/rejection outcomes. Business exercises the enabled Owner outbox with a fixture provider. |
| OA.02 | Leave request alerts, direct review and guardian decisions | PASS | [Leave routes](../worker/attendance.ts). Browser covers the badge updating without reload, direct review, both decisions, repeated submissions and unrelated account denial. |
| OA.03 | One-tap attendance with per-row state and version conflicts | PASS | [Attendance UI](../src/owner/Attendance.tsx) and [Worker](../worker/attendance.ts). Browser covers one tap, rapid clicks, a stale version, save failure, correction and null arrival. |
| OA.04 | Roman Urdu across application copy, persistent preference and direction | PASS | [Roman Urdu](../src/locales/roman-urdu.ts), [locale configuration](../src/i18n.ts), [preferences](../worker/auth.ts). Browser reopens the guardian session in a separate context and checks Owner, Guardian, Student and public screens. Browser/OS-provided dialogs use the device language. |
| OA.05 | Flexible joining precision, operational dates, no fabricated history | PASS | [Migration](../migrations/0007_owner_acceptance.sql) and [student DTOs](../worker/portal.ts). Browser covers exact, approximate and unknown history, legacy CSV and promotion. Business checks in-place preservation. |
| OA.06 | Five-step registration, unknown coverage distinct from zero, guardian next actions | PASS | [Registration](../src/owner/Students.tsx). Browser creates a new family and joins an existing family, enters verified zero coverage, and adds or links guardians. |
| OA.07 | Fewer clicks for daily learning, homework, syllabus, tests and requests | PASS | [Academics](../src/owner/Academics.tsx) and [review UI](../src/owner/Billing.tsx). Existing publication and financial safeguards remain in the Worker. |
| OA.08 | Local in-place upgrade, fresh install, unchanged credentials and no deployment | PASS | [PowerShell upgrade](../README.md), [migration](../migrations/0007_owner_acceptance.sql), Business preservation test, local D1 copy rehearsal and fresh Browser database. |

## Assessment Engine

See the [assessment acceptance report](assessment/ACCEPTANCE_REPORT.md) for requirement-level statuses and the [PECTAA edition report](assessment/PECTAA_2027_EDITION_RELEASE.md) for syllabus, question and export evidence.
