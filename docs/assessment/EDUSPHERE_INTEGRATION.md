# Future EduSphere integration

The shared TypeScript domain requires no Academy identity, class ID, branding, React, Hono or D1. Exchange version 1 datasets based on `shared/assessment/schema.ts`. Consumers can generate the JSON Schema with `node scripts/assessment-data.mjs schema`. Use the versioned `PaperSnapshot` contract for paper history. The Academy API is an example host adapter rather than a public network service.

A future Django application can validate JSON Schema on input, implement the extra cross-field validations in Python and run the same pure TypeScript engine in an existing trusted application process or port the deterministic rules against the TypeScript cases. Preserve the same canonical sort, fixed random algorithm, target-set constraints, references and mark calculations. Use PostgreSQL JSONB for immutable resource bodies and indexed columns for institution, subject, medium, type and chapter.

- Derive `InstitutionContext.institutionId` from the authenticated institution membership and role. Never rely on a client-supplied institution ID to authorize.
- Model global sources, published versions, syllabus and pattern metadata in explicitly global records. Require active permission and evidence for any reusable shared questions.
- Store branding, custom patterns/questions, imports, drafts, finalized snapshots and paper links as institution-private. Scope composite storage keys and add PostgreSQL row-level policies and cross-tenant tests.
- Build host mappings from canonical subject/grade to local subject assignments. Keep enrollment and publishing within the host.
- Supply each school's verified managed logo and branding through the branding interface. Ensure that a renderer with execution privileges consumes trusted resources.
- Add grades and subjects through new catalogues, item types, scopes and patterns. Introduce breaking format changes as new schema versions and continue to render existing snapshots.

An Academy instruction or permission to use public textbooks does not authorize commercial distribution in another product. Retain attribution and permissions and obtain separate commercial clearance when needed. No EduSphere code or storage is involved in this release.
