ALTER TABLE attendance_records ADD COLUMN operation_id TEXT;
ALTER TABLE daily_reports ADD COLUMN operation_id TEXT;
ALTER TABLE physical_tests ADD COLUMN published_digest TEXT;
ALTER TABLE physical_tests ADD COLUMN version INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX recovery_per_owner ON owner_recovery(user_id);
