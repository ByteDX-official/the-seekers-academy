ALTER TABLE announcements ADD COLUMN operation_id TEXT;
ALTER TABLE physical_tests ADD COLUMN publish_operation TEXT;
ALTER TABLE physical_tests ADD COLUMN reminder INTEGER NOT NULL DEFAULT 0 CHECK(reminder IN (0,1));
CREATE TABLE diary_templates (
 id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, types TEXT NOT NULL, topic TEXT NOT NULL,
 remarks TEXT NOT NULL, internal_notes TEXT NOT NULL, actor TEXT NOT NULL REFERENCES users(id)
);
