# Business rules

## Enrollment and attendance

Joining and baseline dates represent documented history. Promotion ends the current enrollment and opens another on the selected date. Historical subject progress remains associated with its original enrollment. Separate guardian identities may each have several authorized children.

Owners record arrival using live check-in. Bulk present fills unmarked entries and leaves arrival unknown. Manual corrections preserve known arrival and checkout for an attended status. An explicit marked time is stored. Late contributes to attended totals. Present, late and absent contribute to the denominator. Approved leave, holidays and unmarked sessions stay outside it. Reviewing absence never creates attendance automatically.

## Learning and tests

Diary entries and assignments record actual activity. The owner confirms selected participants without recorded attendance. Daily closing stores the per-child versioned snapshot with teacher-facing notes excluded. Republishing identical contents leaves the version unchanged. A correction replaces what the family sees and generates a separate alert. Homework status is assessed by the owner and appears in the report when that day is published again.

Coverage is cumulative. It uses the owner estimate or completed unit weights for the assigned curriculum version. Once assigned to a student, adding units requires a new version. Overall progress is weighted by assigned subject weights and excludes unknown estimates. The interface displays known and total weight. Verified 100% remains complete as the student moves to revision or exam preparation unless the owner confirms a correction. Tests are administered in person. Scheduled, absent, not assessed and marked zero are distinct states. The published score aggregate sums marks earned over eligible marked tests and sums their available marks.

## Money

All amounts are integer paisa. The anchor is the original recurring day. Short months clamp to their last day and recover the original anchor in subsequent months. The cycle ends the day before the next anchor. The due window begins on start day and is capped at cycle end. Existing invoices preserve their amount, discount and due date. Explicit or confirmed oldest-first allocations must sum to the received amount. Receipts may combine siblings and still keep individual allocations. For guardians, receipt rows include authorized children only.

The owner verifies money received separately from a proof attachment. Recording creates immutable payments and allocations. Reversal appends a ledger adjustment and reopens the affected amounts. Duplicate transfer references and changed idempotency-key reuse are rejected.
