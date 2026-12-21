# Business rules

## Enrollment and attendance

Joining and baseline dates represent documented history. Promotion ends the current enrollment and opens another on the selected date. Historical subject progress remains associated with its original enrollment. Separate guardian identities may each have several authorized children.

Owners record arrival using live check-in. Bulk present fills unmarked entries and leaves arrival unknown. Manual corrections preserve known arrival and checkout for an attended status. An explicit marked time is stored. Late contributes to attended totals. Present, late and absent contribute to the denominator. Approved leave, holidays and unmarked sessions stay outside it. Reviewing absence never creates attendance automatically.

## Learning and tests

Diary entries and assignments record actual activity. The owner confirms selected participants without recorded attendance. Daily closing stores the per-child versioned snapshot with teacher-facing notes excluded. Republishing identical contents leaves the version unchanged. A correction replaces what the family sees and generates a separate alert. Homework status is assessed by the owner and appears in the report when that day is published again.

Coverage is cumulative. It uses the owner estimate or completed unit weights for the assigned curriculum version. Once assigned to a student, adding units requires a new version. Overall progress is weighted by assigned subject weights and excludes unknown estimates. The interface displays known and total weight. Verified 100% remains complete as the student moves to revision or exam preparation unless the owner confirms a correction. Tests are administered in person. Scheduled, absent, not assessed and marked zero are distinct states. The published score aggregate sums marks earned over eligible marked tests and sums their available marks.

## Money

All amounts are integer paisa. The anchor is the original recurring day. Short months clamp to their last day and recover the original anchor in subsequent months. The cycle ends the day before the next anchor. The due window begins on start day and is capped at cycle end. Existing invoices preserve their amount, discount and due date. Explicit or confirmed oldest-first allocations must sum to the received amount. Receipts may combine siblings and still keep individual allocations. For guardians, receipt rows include authorized children only.

Parents pay outside the app. The Owner independently verifies money received before recording payment. Earlier proof attachments remain owner-reviewable. Recording creates immutable payments and allocations. Reversal appends a ledger adjustment and reopens the affected amounts. Duplicate transfer references and changed idempotency-key reuse are rejected.


## Audit refinements

- A migrated learner may have recorded marks as dated, explicitly verified baseline results. These use the same private test history, with a baseline label and no announcement. A promotion closes the earlier enrollment at the new enrollment start. Historical teaching and attendance selection use the enrollment active on the record date.
- A guardian who loses their last active linked learner loses device sessions and unused invitations. A later link provides eligibility for a new invitation. An earlier partially scoped login can still view authorized siblings.
- Invoices keep their original due dates, amounts and discounts. Cycle-offset reminders and the optional first-day-overdue reminder are calculated separately. If both fall on the same day for an invoice, the overdue reminder is emitted once. Moving across midnight uses the scheduled instant converted to Karachi time.
- Public achievements can use a dedicated re-encoded image only when photo consent and a valid consent date have been recorded. The photo stops serving immediately on unpublish. The academy retains the actual consent documentation locally.

## Study modes and absence

Examination preparation exposes syllabus and chapter coverage, tests, revision and published learning. School diary support exposes recorded diary work, homework and relevant physical tests. Combined preparation exposes both. Study mode affects presentation and eligibility for new diary entries. Existing rows, enrollment dates and fee plans are preserved. A day without a school diary entry remains unrecorded.

The Parent contacts the Academy to arrange leave. An approved absence is recorded directly by the Owner in attendance. Historical requests remain reviewable. Academy holidays retain their existing calendar behavior.

## Subjects and lifecycle

Master names are reusable. The class subject remains the academic identity for enrollment, weights, curriculum versions, tests and coverage. Class changes set future registration defaults. Diary-only registration starts without preselected subjects. An Owner can add optional subjects or define a new master inline.

A pause starts on its effective date. The Academy retains existing balances, reports and active device relationships. Automatic invoice generation and routine reminders pause. Previously issued invoices stay payable. Reactivation uses the current Pakistan business date. Automatic billing resumes on the first eligible anchor at or after that date and does not backfill skipped cycles. Withdrawal additionally restricts the departing student's access. An active sibling retains their guardian relationship. Archival is the retention option for a record with operational or financial history.

Attendance uses the Owner's explicit status. Past arrivals and departures remain stored even when the Owner corrects a status. Daily closing and report publication still use the existing confirmation workflow.
