CREATE TABLE academy_settings (
 id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL DEFAULT 'The Seeker’s Academy', director TEXT NOT NULL DEFAULT 'Sir Hamza',
 introduction TEXT NOT NULL DEFAULT '', whatsapp TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '',
 working_days TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]', session_start TEXT NOT NULL DEFAULT '15:15',
 session_end TEXT NOT NULL DEFAULT '19:00', late_at TEXT NOT NULL DEFAULT '15:30', absent_review TEXT NOT NULL DEFAULT '16:00',
 checkout INTEGER NOT NULL DEFAULT 1, payment_details TEXT NOT NULL DEFAULT '', payment_qr TEXT REFERENCES attachments(id),
 reminder_days TEXT NOT NULL DEFAULT '[-3,0,4,9,10]', configured INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE holidays (day TEXT PRIMARY KEY, label TEXT NOT NULL);
CREATE TABLE classes (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, listed INTEGER NOT NULL DEFAULT 0);
INSERT INTO classes(id,name) VALUES('grade-6','Class 6'),('grade-8','Class 8'),('pre-9','Pre-9th'),('grade-9','Class 9'),('grade-10','Class 10'),('first-year','First Year'),('second-year','Second Year'),('graduation','Graduation');
CREATE TABLE batches (id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id), name TEXT NOT NULL, UNIQUE(class_id,name));
CREATE TABLE users (
 id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('owner','parent','student')), name TEXT NOT NULL,
 language TEXT NOT NULL CHECK(language IN ('en','ur')), status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
 promotional INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX single_owner ON users(role) WHERE role='owner';
CREATE TABLE passkeys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), public_key TEXT NOT NULL, counter INTEGER NOT NULL, transports TEXT NOT NULL);
CREATE TABLE auth_challenges (id TEXT PRIMARY KEY, kind TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE owner_recovery (digest TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id));
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE families (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE guardians (user_id TEXT PRIMARY KEY REFERENCES users(id), verified_at INTEGER NOT NULL);
CREATE TABLE students (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
 family_id TEXT NOT NULL REFERENCES families(id), reference TEXT NOT NULL UNIQUE,
 joined_on TEXT NOT NULL, baseline_on TEXT, status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived'))
);
CREATE INDEX students_family ON students(family_id);
CREATE TABLE guardian_student_links (
 guardian_id TEXT NOT NULL REFERENCES guardians(user_id), student_id TEXT NOT NULL REFERENCES students(id),
 linked_at INTEGER NOT NULL, PRIMARY KEY(guardian_id, student_id)
);
CREATE INDEX guardians_by_student ON guardian_student_links(student_id,guardian_id);
CREATE TABLE student_enrollments (
 id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id), class_id TEXT NOT NULL REFERENCES classes(id),
 batch_id TEXT REFERENCES batches(id), started_on TEXT NOT NULL, ended_on TEXT CHECK(ended_on IS NULL OR ended_on >= started_on)
);
CREATE UNIQUE INDEX current_enrollment ON student_enrollments(student_id) WHERE ended_on IS NULL;
CREATE INDEX enrollments_class ON student_enrollments(class_id,ended_on);
CREATE TABLE subjects (id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id), name TEXT NOT NULL, weight INTEGER NOT NULL DEFAULT 1 CHECK(weight>0), UNIQUE(class_id,name));
CREATE TABLE curriculum_versions (id TEXT PRIMARY KEY, subject_id TEXT NOT NULL REFERENCES subjects(id), name TEXT NOT NULL, UNIQUE(subject_id,name));
CREATE TABLE curriculum_units (id TEXT PRIMARY KEY, version_id TEXT NOT NULL REFERENCES curriculum_versions(id), title TEXT NOT NULL, weight INTEGER NOT NULL CHECK(weight>0), UNIQUE(version_id,title));
CREATE TABLE student_subjects (id TEXT PRIMARY KEY, enrollment_id TEXT NOT NULL REFERENCES student_enrollments(id), subject_id TEXT NOT NULL REFERENCES subjects(id), version_id TEXT REFERENCES curriculum_versions(id), weight INTEGER NOT NULL CHECK(weight>0), UNIQUE(enrollment_id,subject_id));
CREATE TABLE syllabus_progress (
 student_subject_id TEXT PRIMARY KEY REFERENCES student_subjects(id),
 mode TEXT NOT NULL CHECK(mode IN ('estimated','weighted')), percent REAL CHECK(percent>=0 AND percent<=100),
 phase TEXT NOT NULL CHECK(phase IN ('coverage','completed','revision','exam')),
 baseline_on TEXT, updated_at INTEGER NOT NULL
);
CREATE TABLE progress_units (student_subject_id TEXT NOT NULL REFERENCES student_subjects(id), unit_id TEXT NOT NULL REFERENCES curriculum_units(id), PRIMARY KEY(student_subject_id,unit_id));
CREATE TABLE progress_events (id TEXT PRIMARY KEY, student_subject_id TEXT NOT NULL REFERENCES student_subjects(id), actor TEXT NOT NULL REFERENCES users(id), snapshot TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE revision_events (id TEXT PRIMARY KEY, student_subject_id TEXT NOT NULL REFERENCES student_subjects(id), remarks TEXT NOT NULL, day TEXT NOT NULL);
CREATE TABLE exams (id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id), title TEXT NOT NULL, day TEXT NOT NULL);
CREATE TABLE teaching_plans (id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id), title TEXT NOT NULL, notes TEXT NOT NULL);
CREATE TABLE attendance_sessions (day TEXT PRIMARY KEY, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, late_at TEXT NOT NULL);
CREATE TABLE attendance_records (
 day TEXT NOT NULL REFERENCES attendance_sessions(day), student_id TEXT NOT NULL REFERENCES students(id),
 status TEXT NOT NULL CHECK(status IN ('present','late','absent','leave','holiday')), arrival_at INTEGER, checkout_at INTEGER,
 marked_at INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES users(id), version INTEGER NOT NULL DEFAULT 1,
 PRIMARY KEY(day,student_id)
);
CREATE INDEX attendance_student ON attendance_records(student_id,day DESC);
CREATE TABLE leave_requests (
 id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id), guardian_id TEXT NOT NULL REFERENCES guardians(user_id),
 from_day TEXT NOT NULL, to_day TEXT NOT NULL CHECK(to_day>=from_day), reason TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')), created_at INTEGER NOT NULL,
 decided_at INTEGER
);
CREATE INDEX leave_student ON leave_requests(student_id,created_at DESC);
CREATE TABLE learning_activities (
 id TEXT PRIMARY KEY, day TEXT NOT NULL, subject_id TEXT REFERENCES subjects(id), types TEXT NOT NULL, topic TEXT NOT NULL,
 remarks TEXT NOT NULL, internal_notes TEXT NOT NULL, attachment_id TEXT REFERENCES attachments(id), actor TEXT NOT NULL REFERENCES users(id),
 updated_at INTEGER NOT NULL
);
CREATE TABLE activity_recipients (activity_id TEXT NOT NULL REFERENCES learning_activities(id) ON DELETE CASCADE, student_id TEXT NOT NULL REFERENCES students(id), PRIMARY KEY(activity_id,student_id));
CREATE INDEX activities_student ON activity_recipients(student_id,activity_id);
CREATE INDEX activities_day ON learning_activities(day);
CREATE TABLE homework_assignments (
 id TEXT PRIMARY KEY, day TEXT NOT NULL, due_on TEXT CHECK(due_on IS NULL OR due_on>=day),
 subject_id TEXT REFERENCES subjects(id), title TEXT NOT NULL, description TEXT NOT NULL, attachment_id TEXT REFERENCES attachments(id),
 actor TEXT NOT NULL REFERENCES users(id), updated_at INTEGER NOT NULL
);
CREATE TABLE homework_recipients (homework_id TEXT NOT NULL REFERENCES homework_assignments(id) ON DELETE CASCADE, student_id TEXT NOT NULL REFERENCES students(id), PRIMARY KEY(homework_id,student_id));
CREATE INDEX homework_student ON homework_recipients(student_id,homework_id);
CREATE INDEX homework_day ON homework_assignments(day);
CREATE TABLE homework_checks (
 homework_id TEXT NOT NULL, student_id TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('assigned','completed','practice','not_submitted')),
 remarks TEXT NOT NULL, checked_at INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES users(id),
 PRIMARY KEY(homework_id,student_id), FOREIGN KEY(homework_id,student_id) REFERENCES homework_recipients(homework_id,student_id) ON DELETE CASCADE
);
CREATE TABLE daily_reports (
 student_id TEXT NOT NULL REFERENCES students(id), day TEXT NOT NULL, version INTEGER NOT NULL, digest TEXT NOT NULL,
 payload TEXT NOT NULL, published_at INTEGER NOT NULL, PRIMARY KEY(student_id,day)
);
CREATE INDEX daily_reports_day ON daily_reports(day,student_id);
CREATE TABLE report_files (
 student_id TEXT NOT NULL, day TEXT NOT NULL, attachment_id TEXT NOT NULL REFERENCES attachments(id),
 PRIMARY KEY(student_id,day,attachment_id), FOREIGN KEY(student_id,day) REFERENCES daily_reports(student_id,day) ON DELETE CASCADE
);
CREATE INDEX report_files_attachment ON report_files(attachment_id,student_id);
CREATE TABLE physical_tests (
 id TEXT PRIMARY KEY, subject_id TEXT NOT NULL REFERENCES subjects(id), topic TEXT NOT NULL, day TEXT NOT NULL,
 total INTEGER NOT NULL CHECK(total>0), published_at INTEGER, actor TEXT NOT NULL REFERENCES users(id)
);
CREATE TABLE test_results (
 test_id TEXT NOT NULL REFERENCES physical_tests(id), student_id TEXT NOT NULL REFERENCES students(id),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','scored','absent','not_assessed')),
 marks INTEGER, remarks TEXT NOT NULL DEFAULT '', published_status TEXT, published_marks INTEGER, published_remarks TEXT,
 PRIMARY KEY(test_id,student_id), CHECK((status='scored' AND marks>=0 AND marks IS NOT NULL) OR (status<>'scored' AND marks IS NULL))
);
CREATE INDEX tests_student ON test_results(student_id,test_id);
CREATE TABLE fee_plans (
 student_id TEXT PRIMARY KEY REFERENCES students(id), anchor INTEGER NOT NULL CHECK(anchor BETWEEN 1 AND 31),
 due_window INTEGER NOT NULL CHECK(due_window BETWEEN 1 AND 31), amount INTEGER NOT NULL CHECK(amount>=0),
 discount INTEGER NOT NULL DEFAULT 0 CHECK(discount BETWEEN 0 AND amount), starts_on TEXT NOT NULL, paid_through TEXT
);
CREATE TABLE fee_invoices (
 id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id), cycle_start TEXT NOT NULL, cycle_end TEXT NOT NULL,
 due_on TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>=0), discount INTEGER NOT NULL DEFAULT 0 CHECK(discount>=0),
 paid INTEGER NOT NULL DEFAULT 0 CHECK(paid BETWEEN 0 AND amount), kind TEXT NOT NULL DEFAULT 'cycle' CHECK(kind IN ('cycle','opening')),
 UNIQUE(student_id,cycle_start,kind)
);
CREATE INDEX invoice_due ON fee_invoices(due_on,student_id);
CREATE TABLE payments (
 id TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, family_id TEXT NOT NULL REFERENCES families(id), amount INTEGER NOT NULL CHECK(amount>0),
 method TEXT NOT NULL CHECK(method IN ('cash','transfer')), received_on TEXT NOT NULL, reference TEXT UNIQUE,
 actor TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, fingerprint TEXT NOT NULL
);
CREATE TABLE payment_allocations (payment_id TEXT NOT NULL REFERENCES payments(id), invoice_id TEXT NOT NULL REFERENCES fee_invoices(id), amount INTEGER NOT NULL CHECK(amount>0), PRIMARY KEY(payment_id,invoice_id));
CREATE INDEX allocations_invoice ON payment_allocations(invoice_id,payment_id);
CREATE TRIGGER allocate_payment AFTER INSERT ON payment_allocations BEGIN
 UPDATE fee_invoices SET paid=paid+NEW.amount WHERE id=NEW.invoice_id;
 SELECT CASE WHEN (SELECT SUM(amount) FROM payment_allocations WHERE payment_id=NEW.payment_id)>(SELECT amount FROM payments WHERE id=NEW.payment_id) THEN RAISE(ABORT,'allocation exceeds payment') END;
END;
CREATE TABLE ledger_adjustments (
 id TEXT PRIMARY KEY, payment_id TEXT NOT NULL UNIQUE REFERENCES payments(id), reason TEXT NOT NULL,
 actor TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL
);
CREATE TRIGGER reverse_payment AFTER INSERT ON ledger_adjustments BEGIN
 UPDATE fee_invoices SET paid=paid-(SELECT amount FROM payment_allocations WHERE payment_id=NEW.payment_id AND invoice_id=fee_invoices.id)
 WHERE id IN (SELECT invoice_id FROM payment_allocations WHERE payment_id=NEW.payment_id);
END;
CREATE TABLE payment_proofs (
 id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id), guardian_id TEXT NOT NULL REFERENCES guardians(user_id),
 attachment_id TEXT NOT NULL UNIQUE REFERENCES attachments(id), reference TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
 CHECK(status IN ('pending','verified','rejected')), payment_id TEXT UNIQUE REFERENCES payments(id), created_at INTEGER NOT NULL
);
CREATE TABLE announcements (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, link TEXT, attachment_id TEXT REFERENCES attachments(id),
 pinned INTEGER NOT NULL DEFAULT 0, promotional INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
 published_at INTEGER, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX published_announcements ON announcements(status,pinned DESC,published_at DESC);
CREATE TABLE announcement_targets (announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE, class_id TEXT NOT NULL REFERENCES classes(id), PRIMARY KEY(announcement_id,class_id));
CREATE TABLE announcement_reads (announcement_id TEXT NOT NULL REFERENCES announcements(id), user_id TEXT NOT NULL REFERENCES users(id), version INTEGER NOT NULL, read_at INTEGER NOT NULL, PRIMARY KEY(announcement_id,user_id));
CREATE TABLE notifications (
 id TEXT PRIMARY KEY, event_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
 path TEXT NOT NULL, created_at INTEGER NOT NULL, student_id TEXT REFERENCES students(id), reference_id TEXT
);
CREATE TABLE notification_recipients (
 notification_id TEXT NOT NULL REFERENCES notifications(id), user_id TEXT NOT NULL REFERENCES users(id),
 read_at INTEGER, PRIMARY KEY(notification_id,user_id)
);
CREATE INDEX notifications_user ON notification_recipients(user_id,read_at);
CREATE TABLE device_sessions (
 id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL REFERENCES users(id), label TEXT NOT NULL,
 created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL, idle_until INTEGER NOT NULL, expires_at INTEGER NOT NULL,
 reauth_at INTEGER, revoked_at INTEGER
);
CREATE INDEX sessions_user ON device_sessions(user_id,revoked_at);
CREATE TABLE activation_invites (
 id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL CHECK(role IN ('student','parent')),
 expires_at INTEGER NOT NULL, consumed_by TEXT REFERENCES device_sessions(id), revoked_at INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX invites_user ON activation_invites(user_id,expires_at);
CREATE TABLE push_subscriptions (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES device_sessions(id), endpoint TEXT NOT NULL UNIQUE,
 p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX subscriptions_session ON push_subscriptions(session_id);
CREATE TABLE outbox_jobs (
 id TEXT PRIMARY KEY, notification_id TEXT NOT NULL REFERENCES notifications(id), subscription_id TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','attempting','accepted','failed','skipped')),
 available_at INTEGER NOT NULL, lease_until INTEGER, lease_token TEXT, attempts INTEGER NOT NULL DEFAULT 0, last_status INTEGER,
 UNIQUE(notification_id,subscription_id)
);
CREATE INDEX outbox_due ON outbox_jobs(state,available_at,lease_until);
CREATE TABLE fee_reminders (invoice_id TEXT NOT NULL REFERENCES fee_invoices(id), cadence INTEGER NOT NULL, PRIMARY KEY(invoice_id,cadence));
CREATE TABLE attachments (
 id TEXT PRIMARY KEY, uploader TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, mime TEXT NOT NULL,
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 1048576), chunks INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE attachment_chunks (attachment_id TEXT NOT NULL REFERENCES attachments(id) ON DELETE CASCADE, seq INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(attachment_id,seq));
CREATE TABLE attachment_budget (id INTEGER PRIMARY KEY CHECK(id=1), bytes INTEGER NOT NULL CHECK(bytes BETWEEN 0 AND 104857600));
INSERT INTO attachment_budget VALUES(1,0);
CREATE TRIGGER budget_add AFTER INSERT ON attachments BEGIN UPDATE attachment_budget SET bytes=bytes+NEW.bytes WHERE id=1; END;
CREATE TRIGGER budget_remove AFTER DELETE ON attachments BEGIN UPDATE attachment_budget SET bytes=bytes-OLD.bytes WHERE id=1; END;
CREATE TABLE achievements (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, identifiable INTEGER NOT NULL DEFAULT 0, consent_on TEXT, published INTEGER NOT NULL DEFAULT 0 CHECK(published=0 OR identifiable=0 OR consent_on IS NOT NULL));
CREATE TABLE course_offerings (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, duration TEXT NOT NULL, fee INTEGER NOT NULL CHECK(fee>=0), start_on TEXT, end_on TEXT CHECK(end_on IS NULL OR start_on IS NULL OR end_on>=start_on), availability TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0);
CREATE TABLE inquiries (id TEXT PRIMARY KEY, course_id TEXT REFERENCES course_offerings(id), name TEXT NOT NULL, contact TEXT NOT NULL, message TEXT NOT NULL, created_at INTEGER NOT NULL, closed_at INTEGER);
CREATE TABLE audit_logs (id TEXT PRIMARY KEY, actor TEXT REFERENCES users(id), action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX audit_latest ON audit_logs(created_at DESC,id DESC);

INSERT INTO academy_settings(id) VALUES(1);
