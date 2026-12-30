# Assessment security

All routes are under `/api/owner/assessment/` and enforce the existing Owner role. The central API middleware also checks session scope, same-origin mutations, write rate limits and no-store headers. Existing authentication, passkeys and session tables are reused. Student and guardian APIs cannot retrieve assessment data even when they know a paper ID.

The worker adapter binds a fixed institution context. SQL queries use bound parameters and bounded pagination. Import dry-runs and commits use structured schemas. Source HTML, uploads and remote URL retrieval are outside the runtime. Source titles and question text are emitted through DOM text nodes and Word XML escaping. Math and diagrams use allowlisted data structures. Authorized URLs are HTTPS metadata links.

Generation and import have limits for batch bytes, question and section counts, set counts, selection search, history and resource reads. Oversized snapshots fail explicitly. No private data is published through service-worker precaches. Browser-generated files contain the selected paper or answer key and should be treated as private after download and printing.

Database draft changes use revision preconditions. Final snapshots have UPDATE and DELETE triggers. Test scheduling and test-link uniqueness use an atomic batch. Preserve official review evidence, permissions and private references in backups with the same access controls as other Academy data.

The SHA-256 identifies the bytes inspected. It does not certify academic applicability or redistribution rights. Both require a documented review. The Cloud intake tool keeps raw files and page text in private scratch outside Git and serves none of them through the web application. Review and import only the structured academic metadata and authorized content.

Built-in edition, pattern, syllabus and question IDs have reserved namespaces. Import cannot shadow them. A reference-only omission always excludes an exact matching source coordinate. It can be distinguished from an original question only when the question has a separately retained topic with matching edition coordinates. Broad or ambiguous references fail the eligibility check. The Grade 10 2026–27 selection resolves to one reviewed applicable syllabus revision before asking the engine to generate.
