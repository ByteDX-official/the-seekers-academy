-- Add preferences without rebuilding users, which is referenced by sessions and passkeys.
ALTER TABLE users ADD COLUMN display_language TEXT CHECK(display_language IN ('en','ur','ur-Latn'));

-- joined_on remains the effective date used by existing enrollment and fee rules.
ALTER TABLE students ADD COLUMN joining_precision TEXT NOT NULL DEFAULT 'exact'
  CHECK(joining_precision IN ('exact','month','year','unknown'));
ALTER TABLE students ADD COLUMN joining_value TEXT CHECK(
  (joining_precision='exact' AND (joining_value IS NULL OR length(joining_value)=10))
  OR (joining_precision='month' AND joining_value IS NOT NULL AND length(joining_value)=7)
  OR (joining_precision='year' AND joining_value IS NOT NULL AND length(joining_value)=4)
  OR (joining_precision='unknown' AND joining_value IS NULL)
);
UPDATE students SET joining_value=joined_on WHERE joining_value IS NULL;

ALTER TABLE notifications ADD COLUMN owner_only INTEGER NOT NULL DEFAULT 0 CHECK(owner_only IN (0,1));
ALTER TABLE payment_proofs ADD COLUMN review_operation TEXT;
ALTER TABLE leave_requests ADD COLUMN request_key TEXT;
ALTER TABLE leave_requests ADD COLUMN review_operation TEXT;
CREATE UNIQUE INDEX leave_request_retry ON leave_requests(guardian_id,request_key) WHERE request_key IS NOT NULL;
