ALTER TABLE academy_settings ADD COLUMN overdue_reminder INTEGER NOT NULL DEFAULT 1 CHECK(overdue_reminder IN (0,1));
UPDATE academy_settings SET reminder_days='[-3,0,4,9]' WHERE reminder_days='[-3,0,4,9,10]';

CREATE TRIGGER allocation_family_scope BEFORE INSERT ON payment_allocations
WHEN NOT EXISTS(
  SELECT 1 FROM payments p JOIN fee_invoices i ON i.id=NEW.invoice_id
  JOIN students s ON s.id=i.student_id
  WHERE p.id=NEW.payment_id AND s.family_id=p.family_id
)
BEGIN SELECT RAISE(ABORT,'allocation family constraint'); END;

ALTER TABLE physical_tests ADD COLUMN draft_revision INTEGER NOT NULL DEFAULT 0;
CREATE TRIGGER revise_test_draft AFTER UPDATE OF status,marks,remarks ON test_results
WHEN NEW.status<>OLD.status OR NEW.marks IS NOT OLD.marks OR NEW.remarks<>OLD.remarks
BEGIN UPDATE physical_tests SET draft_revision=draft_revision+1 WHERE id=NEW.test_id; END;

CREATE INDEX tests_day ON physical_tests(day DESC,id DESC);
CREATE INDEX invoices_student_date ON fee_invoices(student_id,cycle_start DESC,id DESC);

ALTER TABLE physical_tests ADD COLUMN is_baseline INTEGER NOT NULL DEFAULT 0 CHECK(is_baseline IN (0,1));

ALTER TABLE attachments ADD COLUMN purpose TEXT NOT NULL DEFAULT 'private' CHECK(purpose IN ('private','achievement_photo'));
ALTER TABLE achievements ADD COLUMN photo_id TEXT REFERENCES attachments(id);
ALTER TABLE achievements ADD COLUMN photo_consent INTEGER NOT NULL DEFAULT 0 CHECK(photo_consent IN (0,1));
CREATE TABLE revision_reminders (
  id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id), day TEXT NOT NULL,
  title TEXT NOT NULL, actor TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL,
  UNIQUE(student_id,day,title)
);
CREATE INDEX revision_reminders_day ON revision_reminders(day,student_id);

ALTER TABLE passkeys ADD COLUMN auth_operation TEXT;

ALTER TABLE syllabus_progress ADD COLUMN operation_id TEXT;
CREATE TABLE write_preconditions (
  id TEXT PRIMARY KEY,
  satisfied INTEGER NOT NULL CHECK(satisfied=1)
);
CREATE TABLE diary_day_revisions (day TEXT PRIMARY KEY, revision INTEGER NOT NULL);
CREATE TRIGGER activity_added AFTER INSERT ON learning_activities BEGIN
  INSERT INTO diary_day_revisions VALUES(NEW.day,1) ON CONFLICT(day) DO UPDATE SET revision=revision+1;
END;
CREATE TRIGGER activity_changed AFTER UPDATE ON learning_activities BEGIN
  INSERT INTO diary_day_revisions VALUES(OLD.day,1) ON CONFLICT(day) DO UPDATE SET revision=revision+1;
  INSERT INTO diary_day_revisions SELECT NEW.day,1 WHERE NEW.day<>OLD.day ON CONFLICT(day) DO UPDATE SET revision=revision+1;
END;
CREATE TRIGGER activity_removed AFTER DELETE ON learning_activities BEGIN
  INSERT INTO diary_day_revisions VALUES(OLD.day,1) ON CONFLICT(day) DO UPDATE SET revision=revision+1;
END;
CREATE TRIGGER homework_added AFTER INSERT ON homework_assignments BEGIN
  INSERT INTO diary_day_revisions VALUES(NEW.day,1) ON CONFLICT(day) DO UPDATE SET revision=revision+1;
END;
CREATE TRIGGER homework_changed AFTER UPDATE ON homework_assignments BEGIN
  INSERT INTO diary_day_revisions VALUES(OLD.day,1) ON CONFLICT(day) DO UPDATE SET revision=revision+1;
  INSERT INTO diary_day_revisions SELECT NEW.day,1 WHERE NEW.day<>OLD.day ON CONFLICT(day) DO UPDATE SET revision=revision+1;
END;
CREATE TRIGGER homework_removed AFTER DELETE ON homework_assignments BEGIN
  INSERT INTO diary_day_revisions VALUES(OLD.day,1) ON CONFLICT(day) DO UPDATE SET revision=revision+1;
END;
CREATE TRIGGER homework_first_check AFTER INSERT ON homework_checks BEGIN
  INSERT INTO diary_day_revisions SELECT day,1 FROM homework_assignments WHERE id=NEW.homework_id
  ON CONFLICT(day) DO UPDATE SET revision=revision+1;
END;
CREATE TRIGGER homework_changed_check AFTER UPDATE ON homework_checks
WHEN NEW.status<>OLD.status OR NEW.remarks<>OLD.remarks
BEGIN
  INSERT INTO diary_day_revisions SELECT day,1 FROM homework_assignments WHERE id=NEW.homework_id
  ON CONFLICT(day) DO UPDATE SET revision=revision+1;
END;

ALTER TABLE academy_settings ADD COLUMN notify_checkout INTEGER NOT NULL DEFAULT 1 CHECK(notify_checkout IN (0,1));
ALTER TABLE academy_settings ADD COLUMN notify_leave INTEGER NOT NULL DEFAULT 1 CHECK(notify_leave IN (0,1));
CREATE TABLE public_promotions (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, link TEXT,
  published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)), updated_at INTEGER NOT NULL,
  actor TEXT NOT NULL REFERENCES users(id)
);
CREATE INDEX public_promotions_current ON public_promotions(published,updated_at DESC);
