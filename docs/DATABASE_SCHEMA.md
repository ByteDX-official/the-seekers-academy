# D1 schema

The [migrations](../migrations) are canonical. Apply them in numerical order with Wrangler.

| Area | Tables and constraints |
| --- | --- |
| Academy | Settings singleton, holiday dates, classes, class-bound batches and subjects, versioned curriculum units, exams and private teaching plans |
| Identity | Users, one owner, WebAuthn passkeys, single-use challenges and recovery digests, rate limit buckets, device sessions and digest-only invitations |
| Family | Verified guardians, student-to-family membership, explicit guardian-student links and one current enrollment per student |
| Academic | Student subject assignments, progress snapshots, weighted units, progress and revision history, unique attendance per student/date, leave requests and private physical test results |
| Diary | Learning and homework records with distinct recipients, verified homework checks, one versioned report per day/student and report-attached file scope |
| Fees | Per-student plans, unique cycle and opening invoices, immutable payments and allocations, triggers for balances and reversals, proof submissions and reminder keys |
| Communications | Announcement target and read versions, deduplicated notifications, account recipients, session-bound subscriptions and a leased push outbox |
| Files | Attachment metadata, 128 KiB chunks and a 100 MiB quota singleton updated by triggers |
| Public and audit | Courses, consent-aware achievements, private inquiries, audit records and maintenance keys |

Student, enrollment, guardian, attendance, invoice and notification lookup paths use indexes. Calendar dates are ISO date-only strings. Timestamps are Unix milliseconds. Financial values are integers in paisa.

Migration [0007](../migrations/0007_owner_acceptance.sql) adds `students.joining_precision` and `students.joining_value`. It copies existing `joined_on` values as exact history. The legacy `joined_on` column continues to represent the effective enrollment date for operational queries and is exposed as `effective_since` in the Owner API. The family API exposes historical precision and supplies `duration_days` only for an exact joining date. Migration 0007 also adds `users.display_language`, the Owner notification audience flag, the guardian-scoped retry key for leave, and operation guards for review decisions. Passkey and session tables are preserved in place.

Audit migration 0006 adds independent overdue settings, same-family allocation enforcement, physical test draft revisions and historical-baseline flags, attachment purpose and photo consent, explicit revision reminders, and an owner-controlled public promotions table. The migration also adds transactional preconditions for diary and progress updates.

## Migration 0008

Migration `0008_predeployment.sql` adds the tables below and extends `students` and `guardians`. It preserves the tables, values and constraints already in place at 0007.

| Change | Purpose |
| --- | --- |
| `installations` | Digested device credential, active profile session ID, creation time and revocation time. |
| `installation_profiles` | Links an exact authorized family session to its installation, with a per-profile push opt-in. |
| `installation_subscriptions` | One unique Web Push endpoint and encryption keys per shared installation. |
| `students.study_mode` and `students.portal_enabled` | Existing students default to Examination preparation with portal access enabled. Mode changes affect presentation and future diary entry. Fees and academic history are retained. |
| `guardians.whatsapp` | Optional contact number visible to the Owner. Existing parents and links remain valid. |
| `school_diary` | One versioned record per student and Pakistan business date, with a supported status and optional subject and remarks. No recorded row is a distinct state. |
| `custom_messages` | Immutable message and idempotency fingerprint, audience filters, translations, optional published-announcement or private-file association, and engagement preference. |

Stop local dev and preview, back up `.wrangler/state`, then follow the [preserving upgrade commands](../README.md#update-an-existing-checkout). Keep the existing `.dev.vars`, VAPID keys, browser origin and passkeys. A legacy single-profile session is used until its device explicitly adds another authorized account.

## Migration 0009

`master_subjects` stores reusable names and a unique normalized name. `class_subject_assignments` links a master to an existing class-specific `subjects.id` with a default, optional, or removed state. The original name and ID still serve academic history. `student_subjects` continues to refer to the class-specific ID. No curriculum, grades, file records or accounts are moved. Migration compares ASCII case and trimmed/collapsed spaces, tabs, common line endings and nonbreaking spaces. A normalized name repeated within any one class is left for review across classes. Distinct spellings and subject synonyms stay separate.

`student_lifecycle_intervals` records effective pauses and withdrawals with actor, reason and exclusive end date. An open pause preserves existing account access. An open withdrawal uses the prior archived state and revokes sessions as required. Unused-record deletion preserves family accounts and audit entries and refuses retained records and device history.

`activation_retries` stores only a digest and linked identifiers for a bounded retry of the same consumed invitation. Old invitation, session, passkey and subscription rows are preserved. Expired retry rows are pruned by the existing scheduled Worker.

Migration 0009 also adds additive database guards that ignore a legacy attempt to create an ineligible recurring invoice or alter attendance during a paused interval. They protect these records if the prior Worker revision is temporarily restored. They leave existing invoice allocations, receipts and historical timestamps available.

## Migration 0010

`device_notification_readiness` links one report to an existing `device_sessions` row. It stores the permission category, last reported time and explicit opt-out. Browser sharing keeps one underlying subscription in `installation_subscriptions` with separate consent through `installation_profiles`. The Owner reads only the derived readiness state. `expired_push_endpoints` stores a short-lived SHA-256 digest after the provider rejects a subscription as expired. Scheduled maintenance purges these digest rows after seven days. Both tables are additive and require no credential or account conversion.

## Assessment (0011)

`assessment_resources` stores curriculum, syllabus and pattern bodies. `assessment_questions` stores scoped revisions with a partial unique active revision index. `assessment_papers` stores versioned drafts and immutable final snapshots. `assessment_test_links` maps each final paper to one physical test and retains duration. Keys include the host institution. This migration creates empty tables and does not backfill or rewrite existing records.
