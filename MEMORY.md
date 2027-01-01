# Development memory

- The repository started with a README, the master specification and two original PNGs. Their bytes are preserved under `public/assets/branding`. Code Minor is the square cyan/magenta poster. The academy is the portrait navy/gold poster with Sir Hamza.
- Local URL is `http://localhost:5173`. Wrangler migrations and Vite preview share `.wrangler/state`. Browser tests use a separate temporary D1 store.
- The official Cloudflare Vite plugin is pinned to the 1.x line to retain native Wrangler configuration support. Plugin 2.0.3 rejected the approved Wrangler-only configuration. The lockfile records all tested versions.
- Owner access uses WebAuthn with required user verification and a one-time high-entropy offline recovery code. Activation invitations use QR plus fragment links and an in-app paste flow for isolated installed browsers.
- Fees use a family-level receipt scoped down to authorized allocations for each guardian. Paid-through suppresses whole cycles beginning on or before the supplied date. Set the billing start or record an explicit opening balance for a mid-cycle migration.
- Public achievements and course offerings start empty. The supplied posters remain promotional artwork. Course and class listings in the application are populated only through owner settings.
- See [docs/ACCEPTANCE_REPORT.md](docs/ACCEPTANCE_REPORT.md) for tested checks, remaining work and staging evidence required.

## Review audit

- The E2E runner now generates its own temporary bootstrap token and uses the built Worker in an isolated Wrangler D1 session. It runs after the original laptop setup token is deleted.
- Removing a guardian’s last active link revokes old sessions and invites. Keeping one link preserves access only to that learner and their allocations.
- Fee reminders can independently use one day after the actual invoice due date. Tests simulate provider outcomes locally and leave real provider enrollment to approved staging.
- Dedicated public achievement photos use a separate upload purpose and explicit owner/guardian consent attestation. The browser re-encodes photos to strip embedded metadata and every public read checks publication.
- The [compliance matrix](docs/COMPLIANCE_MATRIX.md) traces remaining coverage limits against the original version 1.0 specification.

## Owner acceptance refinements

- Payment proof and leave submissions insert the record, gated audit entry, Owner-only inbox alert and optional outbox work in one D1 batch. Review links use exact private record IDs. The Owner unread count polls every 15 seconds in a visible browser. Proof submission never posts money to the ledger.
- Same-attachment proof retries and explicit leave request keys return the prior submission. Owner decisions generate one private update for the submitting guardian. The leave setting controls guardian push for a decision. The guardian inbox still receives the decision.
- Individual attendance uses versioned one-tap buttons. Same-row requests are locked during save and conflicting versions are rejected. Manual attendance applies to the selected student only and records a mark time without creating an arrival. Live actions capture actual timestamps.
- `users.display_language` stores English, Urdu or Roman Urdu (`ur-Latn`). The old `language` field supplies migrated defaults. Only Urdu script uses RTL. Locale resources translate application copy and preserve content authored by the academy.
- Migration 0007 keeps `students.joined_on` as the operational effective date, preserves previous exact dates, and adds separately recorded historical precision and value. Registration is a five-step flow. Blank subject coverage remains unknown. The upgrade adds columns without rebuilding users, passkeys, sessions, enrollments or fee plans.

## Final pre-deployment refinement

- Continue on `development/academy-pwa` and draft PR #1. The latest Owner request supersedes new Parent payment-proof and leave submissions. The APIs reject new requests, past records remain available to the Owner, and the approved real-world transfer verification remains manual.
- Migration 0008 adds shared installations, scoped family profile links, installation push subscriptions, configurable study modes, school diary rows, optional Parent contact and private custom notifications. Existing students default to examination preparation. The update preserves previous state and activation. Read the Windows update instructions before the laptop migration.
- Owner access remains passkey-only and separate from family switching. A family profile remains an independent authorized account. Shared tabs use active session scope checks, and the SPA clears its profile state before reopening a different identity.
- The local browser suite uses fictional records and temporary D1. A simulated push event tests the built service worker. Physical Android/iPhone installs, live delivery, staging performance and Owner approval remain release gates.

## Production-compatible follow-up

- Work from deployed commit `533c0e2` on `development/academy-pwa`. Read the [existing-production update and rollback procedure](docs/PRODUCTION_0009_UPDATE.md) before any Owner-authorized rollout. Production secrets and state are outside development.
- Migration 0009 preserves original class subject IDs, names and all historical data. Class defaults and optional subjects link to a normalized master catalogue. Ambiguous legacy entries remain for Owner review.
- Lifecycle intervals distinguish pause from withdrawal. Keep relationships and balance history during a pause. Resume billing prospectively at the regular anchor. Archive retained records; only verified unused entries qualify for deletion.
- Attendance is explicit one-tap marking. The legacy live controls are retired and their past timestamps remain intact. Family activation retries bind one in-memory attempt to its original credentials. PWA installation has a native prompt when available and browser-specific help otherwise.

## Installability, Android and notification readiness

- The head bootstrap captures the native installation event before React. It retains the event across in-app navigation. Keep the existing manifest identity, start URL and origin. Diagnostics contain structured checks and browser-reported versions, without active route, credentials or student data.
- The Android build uses Bubblewrap with the same web application and dedicated package `pk.bytedx.seekersacademy`. The public download and JSON association are gated on signed, verified release staging. A pilot belongs to a separate package. Keep the production signing key Owner-held and all APK outputs outside Git.
- Migration 0010 adds session-scoped push readiness and short-lived endpoint digests for provider-invalidated subscriptions. Existing subscriptions, VAPID credentials, sign-ins and passkeys remain in place. A shared phone keeps one subscription and separate profile consent. Granting browser permission and confirming server registration are distinct from receiving a notification.
- See [Android release](docs/ANDROID_RELEASE.md), [physical devices](docs/DEVICE_TESTING.md) and [acceptance](docs/ACCEPTANCE_REPORT.md) for release evidence and remaining hardware checks.

## Android release and web updates

- This update starts after Owner-deployed 2272a2d6b2d3 and migration 0010. It adds no schema changes. Permanent APK signing stays with the Owner on Windows.
- The Bubblewrap updater uses Android's package-manager version and certificate, device-wide preferences, Android jobs and OS installation consent. The Play variant has no direct installer. A web-only release must restage the last verified APK and descriptor so App Links remain available.
- The web worker coordinates safe activation with open tabs. Keep one-time invite screens, active mutations and unsaved work protected. Time presentation uses Karachi wall time and leaves stored values unchanged. The icon generator centers the artwork from the original Academy mark.


## Android 1.0.1 startup repair

- Browser Helper 2.8.0 restarted the private v1.0.0 activity with NEW_TASK. A data-less second instance then exited through the duplicate guard while the first was still counted.
- Use one exported gateway for both Android channels and pass NEW_TASK on the first, explicit handoff to Browser Helper. Keep the gateway separate from the browser task. Package-visible external browsers are required for web dispatch or fallback.
- The next direct release is 1.0.1, version code 2, with the existing Owner-held signing identity. See the startup hotfix runbook for on-device verification.

## ByteDX Assessment Engine Phase 1

The Academy Owner can generate, edit, finalize, export and schedule papers using the existing results ledger. The core lives in `shared/assessment`; the Academy D1/auth adapter lives in `worker/assessment`. Migration 0011 is additive. The original practice bank is Worker-side only. Cloud egress blocked official source acquisition, so 2027 official modes require inspected and rights-cleared imports. The current signed APK and descriptor are reused on a future approved web-only deployment. See `docs/assessment/` for status and the production handoff.

The Cloud academic refinement keeps original practice data separate from reviewed textbook editions. Official Grade 10 generation for 2026–27 requires a single verified applicable syllabus revision chain and edition-specific item alignment. See `docs/assessment/CLOUD_ACADEMIC_INTAKE.md` for Android PDF handoff, approved host access and private Cloud extraction. Missing official PDFs still block academic acceptance.

Cloud egress revision 2 unlocked PECTAA and BISE Gujranwala. The PDF cover identifies the governing revised Grade 10 notice as 1266, superseding 1257 even though the revised filename includes 1257. Academic evidence and unverified original Math topic drafts live under `academic/pectaa-2027/`; official book alignment is still gated. Consult `docs/assessment/PECTAA_2027_VERIFICATION.md`.

The Cloud allowlist now reaches the PECTAA Google Drive files. The three Experimental Edition school textbooks and both prescribed grammar companions were retrieved and checksummed privately. For Grade 10 2026–27, the Owner defaults to the English-medium Mathematics edition with notice 1266 and the verified 75-mark board pairing pattern. English and Urdu have original chapter and 75-mark practice papers backed by their actual books and companion editions. Full official language paper reproduction requires clearance for prescribed excerpts. Keep optional bilingual Mathematics and legacy translations outside the verified catalogue until corresponding translations are reviewed. No migration follows 0011. See the [edition release evidence](docs/assessment/PECTAA_2027_EDITION_RELEASE.md).

The final assessment optimization expands the 2026–27 editions to 902 original questions, including 855 eligible under notice 1266. Chapter and exercise availability, local authenticated Worker measurements, sample exports, and Owner rollout checks are in [the current assessment release review](docs/assessment/FINAL_RELEASE.md). The Windows runbook restages the existing signed Android 1.0.1 release and gates migration 0011 on a verified production backup.

Final assessment UAT introduces a four-step Owner wizard, explicit Full Book practice, server-filtered replacements and a compact print layout. See [UAT evidence and remaining gates](docs/assessment/UAT_REFINEMENT.md). Keep restricted English and Urdu prescribed texts private and preserve the 1266 rules and historical snapshots.

The private language UAT preserves 1,203 English and 571 Urdu source records outside Git. It imports 942 English and 477 Urdu selections for the exact Notice 1266 board patterns. The existing 754-question Mathematics bank stays in local D1 with unchanged IDs. Structured production imports require real publisher evidence, including reviewed source pages for diagram crops. Resolve the Urdu archive's source-file checksum differences before any live import. No schema migration was added. See [private intake](docs/assessment/IMPORT_GUIDE.md#grade-10-private-language-uat).
