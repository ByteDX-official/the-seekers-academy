CREATE TABLE master_subjects (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
 archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1))
);

CREATE UNIQUE INDEX subjects_class_identity ON subjects(class_id,id);
CREATE TABLE class_subject_assignments (
 class_id TEXT NOT NULL, subject_id TEXT NOT NULL UNIQUE, master_id TEXT NOT NULL REFERENCES master_subjects(id),
 assignment TEXT NOT NULL DEFAULT 'default' CHECK(assignment IN ('default','optional','removed')),
 PRIMARY KEY(class_id,master_id),
 FOREIGN KEY(class_id,subject_id) REFERENCES subjects(class_id,id)
);

-- Compare names conservatively. A repeated normalized name within a class needs Owner review.
CREATE VIEW legacy_subject_names AS
 WITH RECURSIVE normalized(id,class_id,name,name_key) AS (
   SELECT id,class_id,name,lower(trim(replace(replace(replace(replace(name,char(9),' '),char(10),' '),char(13),' '),char(160),' ')))
   FROM subjects
   UNION ALL
   SELECT id,class_id,name,replace(name_key,'  ',' ') FROM normalized WHERE instr(name_key,'  ')>0
 )
 SELECT id,class_id,name,name_key FROM normalized WHERE instr(name_key,'  ')=0;

INSERT INTO master_subjects(id,name,name_key)
 SELECT lower(hex(randomblob(16))),trim(min(name)),name_key FROM legacy_subject_names n
 WHERE name_key<>'' AND NOT EXISTS (
   SELECT 1 FROM legacy_subject_names d WHERE d.name_key=n.name_key GROUP BY d.class_id HAVING count(*)>1
 )
 GROUP BY name_key;

INSERT INTO class_subject_assignments(class_id,subject_id,master_id)
 SELECT n.class_id,n.id,m.id FROM legacy_subject_names n JOIN master_subjects m ON m.name_key=n.name_key;

CREATE TABLE student_lifecycle_intervals (
 id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id), kind TEXT NOT NULL CHECK(kind IN ('inactive','withdrawn')),
 starts_on TEXT NOT NULL, ends_on TEXT CHECK(ends_on IS NULL OR ends_on>=starts_on), reason TEXT NOT NULL,
 actor TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX student_open_lifecycle ON student_lifecycle_intervals(student_id) WHERE ends_on IS NULL;
CREATE INDEX student_lifecycle_dates ON student_lifecycle_intervals(student_id,starts_on,ends_on);

CREATE TABLE activation_retries (
 invite_id TEXT PRIMARY KEY REFERENCES activation_invites(id),
 session_id TEXT NOT NULL REFERENCES device_sessions(id),
 attempt_digest TEXT NOT NULL, installation_id TEXT REFERENCES installations(id),
 issued_installation INTEGER NOT NULL CHECK(issued_installation IN (0,1)),
 expires_at INTEGER NOT NULL
);
CREATE INDEX activation_retry_expiry ON activation_retries(expires_at);

-- Keep paused billing and historical attendance protected during a Worker rollback.
CREATE TRIGGER fee_invoice_lifecycle BEFORE INSERT ON fee_invoices
 WHEN NEW.kind='cycle' AND EXISTS(SELECT 1 FROM student_lifecycle_intervals p WHERE p.student_id=NEW.student_id
   AND (p.ends_on IS NULL OR p.ends_on>NEW.cycle_start))
 BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER attendance_lifecycle_insert BEFORE INSERT ON attendance_records
 WHEN EXISTS(SELECT 1 FROM student_lifecycle_intervals p WHERE p.student_id=NEW.student_id
   AND p.starts_on<=NEW.day AND (p.ends_on IS NULL OR p.ends_on>NEW.day))
 BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER attendance_lifecycle_update BEFORE UPDATE OF status,arrival_at,checkout_at ON attendance_records
 WHEN EXISTS(SELECT 1 FROM student_lifecycle_intervals p WHERE p.student_id=OLD.student_id
   AND p.starts_on<=OLD.day AND (p.ends_on IS NULL OR p.ends_on>OLD.day))
 BEGIN SELECT RAISE(IGNORE); END;
