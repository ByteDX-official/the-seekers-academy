CREATE TABLE installations (
 id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, active_session_id TEXT REFERENCES device_sessions(id),
 created_at INTEGER NOT NULL, revoked_at INTEGER
);
CREATE TABLE installation_profiles (
 session_id TEXT PRIMARY KEY REFERENCES device_sessions(id),
 installation_id TEXT NOT NULL REFERENCES installations(id),
 push_enabled INTEGER NOT NULL DEFAULT 0 CHECK(push_enabled IN (0,1))
);
CREATE INDEX installation_profile_list ON installation_profiles(installation_id,session_id);
CREATE TABLE installation_subscriptions (
 id TEXT PRIMARY KEY, installation_id TEXT NOT NULL UNIQUE REFERENCES installations(id),
 endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL
);

ALTER TABLE students ADD COLUMN study_mode TEXT NOT NULL DEFAULT 'exam' CHECK(study_mode IN ('exam','diary','combined'));
ALTER TABLE students ADD COLUMN portal_enabled INTEGER NOT NULL DEFAULT 1 CHECK(portal_enabled IN (0,1));
ALTER TABLE guardians ADD COLUMN whatsapp TEXT;
CREATE TABLE school_diary (
 student_id TEXT NOT NULL REFERENCES students(id), day TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('completed','partial','none')),
 subject_id TEXT REFERENCES subjects(id), remarks TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL REFERENCES users(id), updated_at INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 PRIMARY KEY(student_id,day)
);
CREATE INDEX school_diary_day ON school_diary(day,student_id);

CREATE TABLE custom_messages (
 id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, category TEXT NOT NULL, audience TEXT NOT NULL,
 variants TEXT NOT NULL, attachment_id TEXT REFERENCES attachments(id), announcement_id TEXT REFERENCES announcements(id),
 optional INTEGER NOT NULL CHECK(optional IN (0,1)), sent_by TEXT NOT NULL REFERENCES users(id),
 sent_at INTEGER NOT NULL
);
