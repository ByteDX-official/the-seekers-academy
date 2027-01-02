CREATE TABLE assessment_resources (
  institution TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('catalogue','syllabus','pattern')),
  id TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  PRIMARY KEY(institution,kind,id)
);

CREATE TABLE assessment_questions (
  institution TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
  catalogue TEXT NOT NULL, medium TEXT NOT NULL, type TEXT NOT NULL, chapter TEXT NOT NULL,
  body TEXT NOT NULL CHECK(json_valid(body)), active INTEGER NOT NULL CHECK(active IN (0,1)),
  PRIMARY KEY(institution,id,revision)
);
CREATE UNIQUE INDEX assessment_question_current ON assessment_questions(institution,id) WHERE active=1;
CREATE INDEX assessment_candidate_lookup ON assessment_questions(institution,catalogue,medium,type,chapter,id) WHERE active=1;

CREATE TABLE assessment_papers (
  institution TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL CHECK(state IN ('draft','final')), title TEXT NOT NULL, catalogue TEXT NOT NULL,
  medium TEXT NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), updated_at INTEGER NOT NULL,
  PRIMARY KEY(institution,id)
);
CREATE INDEX assessment_papers_history ON assessment_papers(institution,updated_at DESC,id);
CREATE INDEX assessment_papers_recent ON assessment_papers(institution,catalogue,medium,updated_at DESC) WHERE state='final';
CREATE TRIGGER assessment_final_immutable BEFORE UPDATE ON assessment_papers WHEN OLD.state='final'
BEGIN SELECT RAISE(ABORT,'Final assessment papers are immutable'); END;
CREATE TRIGGER assessment_final_retained BEFORE DELETE ON assessment_papers WHEN OLD.state='final'
BEGIN SELECT RAISE(ABORT,'Final assessment papers are immutable'); END;

CREATE TABLE assessment_test_links (
  institution TEXT NOT NULL, paper_id TEXT NOT NULL, test_id TEXT NOT NULL UNIQUE REFERENCES physical_tests(id),
  duration_minutes INTEGER NOT NULL CHECK(duration_minutes BETWEEN 5 AND 300),
  PRIMARY KEY(institution,paper_id),
  FOREIGN KEY(institution,paper_id) REFERENCES assessment_papers(institution,id)
);
