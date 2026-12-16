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

Audit migration 0006 adds independent overdue settings, same-family allocation enforcement, physical test draft revisions and historical-baseline flags, attachment purpose and photo consent, explicit revision reminders, and an owner-controlled public promotions table. The migration also adds transactional preconditions for diary and progress updates.
