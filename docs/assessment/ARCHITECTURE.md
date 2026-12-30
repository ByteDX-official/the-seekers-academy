# ByteDX Assessment Engine

The Academy mounts the engine as a lazy Owner screen at `/portal/assessment`. The public PWA and family portals continue to use their existing application routes.

| Layer | Implementation |
| --- | --- |
| Reusable types, runtime schemas and provenance | `shared/assessment/schema.ts` |
| Eligibility, pattern marks, seeded selection and MCQ answers | `shared/assessment/engine.ts` |
| Versioned snapshot and branding interfaces | `shared/assessment/paper.ts` |
| Academy persistence, authentication and scheduling adapter | `worker/assessment/routes.ts` |
| Original practice catalogue and bank | `worker/assessment/practice.ts` |
| Grade 10 sources, edition mappings and original question content | `academic/pectaa-2027/`, exposed by `worker/assessment/pectaa.ts` |
| Academy UI and document renderers | `src/owner/Assessment.tsx` and `src/owner/assessment/` |

The domain receives a catalogue, syllabus revision, pattern, question set, history exclusions and seed. It returns selected snapshots or a shortage. The same request and canonical bank produce the same paper and shuffled answers. Slot matching prevents duplicate equivalents and exact duplicate stems with identical options. Chapter and difficulty preferences rank candidates. Set B and C require matching chapter references, type and difficulty at each corresponding slot. Generation can fail when the reference set chosen for A leaves too few equivalent alternatives.

Each paper has a current draft revision and an immutable final snapshot. The snapshot stores the institution header, rendered question variants, shuffled options, edited text, curriculum, syllabus rules and pattern used by that paper. Subjective text edits live in the private snapshot. Duplicate a finalized paper to create a new draft. Existing physical tests and result publication continue through the current academic tables.

## Storage and runtime

Migration 0011 creates four empty tables and scoped indexes. Bundled original question content runs on the Worker. The browser receives pages of 30 bank entries or the current paper, and signed-in API responses are `private, no-store`. Revisions and imported content live in D1. Generation requests read at most 1,001 matching imported candidates and at most ten recent finalized snapshots for reuse avoidance. An empty original-practice database returns zero imported question rows. Query limits cap returned rows. Actual D1 metered rows can include other index reads and existing authentication and rate-limit queries.

The PECTAA grade and medium scope ties notice 1266 to each primary edition. A language companion can have a separate inspected edition, checksum and alignment reference. Syllabus and exam-pattern authority still use the primary edition scope. Curriculum files, question records and rules are independent of class and enrollment IDs. A host application selects its own class/subject association when saving a paper.

A newly saved draft writes one indexed snapshot and one audit entry, besides existing rate limiting. Draft edits and finalization replace the current draft row and record an audit entry. Scheduling writes one existing test, N existing result rows, one association and one audit event atomically. A typical 12-question generated snapshot measures around 9 KB before SQLite page and index overhead. One hundred similar finalized papers and corresponding drafts should use low single-digit megabytes, depending on notes, edits and paper sets.

PDF, print and Word use the same rendering model. PDF and Word dependencies are lazy-loaded. The PDF pipeline captures typeset pages locally, so the PDF is a high-resolution printable image per page. The editable version is DOCX with Unicode paragraphs, Urdu bidi settings and OMML equations. The existing Noto Sans Arabic font is used in browser output. Word uses a locally installed font or viewer font fallback.

Runtime AI calls per paper are zero. The engine requires no new service or API credentials. See the [acceptance measurements](ACCEPTANCE_REPORT.md) for local timing and production limits.
