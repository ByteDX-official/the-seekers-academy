# ByteDX Assessment Engine acceptance

See the [final UAT review](UAT_REFINEMENT.md) for the wizard, academic changes and current release gates. The [prior release review](FINAL_RELEASE.md) contains earlier benchmark and Owner handoff evidence. The sections below retain the prior acceptance evidence.

## 2026–27 edition-backed update

| Requirement | Status |
| --- | --- |
| Official Grade 10 book acquisition and edition integrity | Passed. Three main textbooks and the prescribed grammar companions verified and stored privately. |
| PECTAA notice 1266 | Passed. Mathematics exercise and subpart rules, English units, and Urdu lesson omissions are applied automatically in 2026–27. |
| English-medium Mathematics | Passed for the 75-mark pairing pattern, chapter and exercise checks, and mixed coverage. Full-book mode remains available in future sessions. |
| English and Urdu | Passed for original curriculum-aligned lesson and 75-mark practice. Official prescribed excerpt reproduction remains blocked by reuse permissions. |
| Optional Mathematics bilingual layout | Deferred. The current edition offers English medium. Legacy Urdu and bilingual practice remains independently available. |
| Fully populated every exercise and 50-day diversity | Partial. Exact coverage, restricted exclusions and sparse pools are listed in the evidence. |
| Physical Android downloads and printer output | Pending device checks. |
| Rollout | Owner approval required. This change adds no migration beyond existing 0011. |

The original curriculum-aligned English and Urdu output is a distinct practice product. All 672 edition-linked questions use independently authored text. No prescribed pages or passages are bundled. One 52-item Mathematics snapshot is approximately 91 KB before database overhead. Benchmark and export results are in the [edition evidence report](PECTAA_2027_EDITION_RELEASE.md).

## Historical Phase 1 baseline

**Delivery status:** Owner-only original practice generation and document workflows verified on a fictional local D1 database. Official Punjab Grade 10 assessment use remains blocked on access to applicable sources and permissions.

## Repository and scope

The change is on `development/academy-pwa`, under existing draft PR #1. Migration `0011_assessment_engine.sql` is additive. No production rollout, remote migration, live records, native release, original APK artifacts, or EduSphere changes were involved.

Implementation changed the assessment core in `shared/assessment/`, the Academy Worker adapter and authored practice bank in `worker/assessment/`, the Owner screen and print/export tools in `src/owner/`, the versioned import tooling, the additive migration and assessment QA. Existing Owner navigation, locales, Worker routes, Vite precache configuration, project package manifests and release/acceptance documentation were extended.

## Requirement checks

| Requirement | Status | Evidence |
| --- | --- | --- |
| Owner and existing class/subject integration | Passed | Existing class and subject IDs, role-protected API, Academy portal navigation and D1 integration. |
| Independent TypeScript core, institution and branding envelopes | Passed | Shared schema, engine and snapshot. Existing host adapters and future Django guide. |
| PECTAA and Punjab textbook editions | Blocked | Cloud proxy 403 before origin response. No official book obtained. |
| 2027 original and revised syllabus, exercises and exclusions | Blocked | No actual official revision could be inspected. |
| Official patterns, pairing schemes, model/mock papers and marking instructions | Blocked | No applicable documents inspected. Official pattern list starts empty. |
| Competitor review | Blocked | Both verified named domain requests received proxy 403. A Waqas Nawaz site could not be verified. |
| Grade 10 Mathematics, English and Urdu practice availability | Passed | Five subject/medium combinations and 1,296 structured authored variants. |
| Full official textbook or 50-day coverage | Blocked | Official editions and permissions outstanding. Current pattern-based practice has a finite variety of tasks. |
| Syllabus full/custom/official revision engine | Passed | Exact applicability and reference rules exercised with synthetic sources. Unverified scope fails closed. |
| Actual official 2027 eligibility and patterns | Blocked | Zero verified official-eligible and zero authorized official items. |
| Individual exercise item, subpart and multi-concept rules | Passed | Unit cases for excluded subparts, underspecified references, multi-concept coverage and reinstatement in full mode. |
| Original numerical MCQ answers | Passed | Calculated all 96 Mathematics MCQ answers in each variant. |
| English and Urdu linked passages | Passed | Linked comprehension prompt and passage stored and rendered atomically. |
| Custom 5/5/2 paper and submitted mark total | Passed | Browser draft and deterministic unit generation both return 12 questions and 25 marks. |
| Custom choices and saved patterns | Passed | Attempted marks and invalid attempts tested in engine. Owner controls save, update, copy and archive. |
| Complex official pairing and nested alternative groups | Partial | Section/group/chapter controls available. Nested alternatives spanning separately numbered questions require an additional model. |
| Difficulty, balancing, duplication and recent avoidance | Passed | Tests exercise seeded distribution, exact answers, shortage and recent exclusion. |
| Individual manual selection, locks and replacements | Passed | Unit tests for exact manual slot selection and locks. Browser API checks replace one item and preserve other questions and shuffled options. |
| Equivalent sets | Passed | Three disjoint Mathematics sets with matching type, chapters and difficulty. Pool shortages stop generation. |
| Draft history and immutable final snapshots | Passed | Browser conflict and finalization checks, persisted snapshots and SQLite immutability triggers. |
| Paper instructions and private subjective changes | Partial | Standalone subjective text edits can be saved in custom practice drafts. Structured, linked and MCQ items use replacement and private questions. |
| Question management, versioned JSON and text CSV | Passed | Bank, import conflict and idempotence, archived private CSV/JSON records, validation and source metadata. |
| Branding, PDF and compact A4 | Passed | Actual browser files for all four requested subject/medium combinations. Visual inspection of print PDFs in local rendering tools. |
| Word DOCX | Passed | Valid OOXML packages, stored editable paragraphs and OMML output, A4, Urdu bidi and visual review in LibreOffice Writer. Microsoft Word desktop and mobile remain untested. |
| Print and two copies | Passed | Browser print invocation tested, one-page two-copy PDF visually checked. Two-copy print mode intentionally excludes DOCX. |
| Complex typography and layout | Partial | The browser PDF is rasterized, with shaped Urdu and editable equations in DOCX. Local document samples cover Unicode equations and structured exponents. Full matrix, diagram and printer validation remains outstanding. |
| MCQ-only answer keys | Passed | Correct numbering and shuffled options after generation, separate key export. |
| Existing physical tests and results | Passed | Atomic scheduling inserts test and roster, carries 25 attempted marks and rejects duplicate scheduling. Existing result publication passes. |
| Student, guardian and anonymous privacy | Passed | 401/403 checks, no-store responses and service-worker cache scan in Chromium. |
| English, Urdu, Roman Urdu and responsive screens | Partial | Owner controls in all three; chapter names and bank text follow the source language. Mobile layout and accessibility tested in Chromium. Some technical diagnostics and metadata remain English. |
| Fresh installation and populated upgrade | Passed | Local Wrangler fresh migrations. In-place 0010 to 0011 preserves all prior rows across 76 tables in the backed-up fictional fixture. Foreign-key check passed. |
| Existing authentication, portal, notification, fees and Android availability regressions | Passed | Existing browser scenarios cover login, shared devices, attendance, fees, student management, academics, notifications, service worker and release endpoints. Native availability is assessed through browser release metadata only. |
| Real installed Android downloads and physical printers | Not tested | Run the checklist below using the current signed APK. |
| Zero runtime AI and no mandatory added infrastructure | Passed | No external inference calls, credentials, storage or separate service required. |

## Source and cost summary

Actual official textbooks, model papers, mock exams, marking instructions and syllabus revisions inspected each total **zero**. The [official source inventory](ACADEMIC_SOURCES.md) records exact attempted locations and missing evidence. The [bank report](QUESTION_BANK_COVERAGE.md) gives exact per-strand, medium and type counts. Neither independently authored question variants nor synthetic test documents establish official eligibility.

Local Node measurements across 200 repetitions of the 12-item Mathematics workflow averaged about **2.1 ms** for generation after preparing 288 variants. Bank preparation took **3.8 ms** in the sample run. Generated JSON was **8.3 KB** before the final paper envelope. This is a local microbenchmark, not production Worker CPU, end-to-end latency or a free-tier capacity guarantee. The daily workload is expected to be small, with bounded imported queries and approximately 1 MB of snapshot content per 100 similar papers before SQLite overhead. An empty local assessment bank adds zero imported candidate rows to a practice request. Test a reviewed production-sized dataset against actual Worker CPU and D1 metering before ordinary use of large imported banks.

The production build reports roughly 39 KB for the lazy assessment client chunk and roughly 427 KB for the lazy PDF dependency. The PDF and Word dependencies are excluded from the service-worker precache. The code uses zero runtime AI calls, **zero AI cost per paper**, and zero additional mandatory infrastructure expenditure.

## Verification and samples

- TypeScript, ESLint, production build and Vitest (32 cases) passed.
- Full Playwright suite (8 scenarios) passed with local Wrangler and Chromium, including the permission and accessibility pass and widths of 320, 390 and 768 px for assessment.
- A focused Chromium run covers the final document layout, owner controls and actual downloads.
- Sample files are outside Git. Run `npm.cmd run build`, then `npm.cmd run test:e2e -- --grep "assessment owner workflow"`. The output directory defaults to `test-results/assessment` and can be set through `ACADEMY_ASSESSMENT_ARTIFACTS`.
- Sample names are `math-en`, `math-ur`, `english-en` and `urdu-ur` with both `.pdf` and `.docx` extensions, plus `math-two-copy.pdf`, `math-en-answer-key.docx` and mobile/desktop screenshots.
- The local D1 upgrade verified real SQL schema preservation using fictional student and guardian accounts, an Owner passkey fixture, an active device session, a registered push fixture, subject and syllabus progress, attendance, fee invoices, an allocated payment with a receipt and existing test results.

## Owner acceptance checklist

1. On a Windows review worktree, start the local app using the [deployment guide](DEPLOYMENT_GUIDE.md). Verify existing login and fictional records.
2. Generate one paper per subject/medium. Include selected chapters, a 5/5/2 custom paper, choices and a genuine shortage. Compare one manually selected question and the final MCQ key.
3. Review all four PDF and editable Word documents on the laptop, including Urdu direction, fractions and equations. Print normal, compact and two-copy samples on an A4 printer. Confirm readable question groups and the cutting line.
4. On the existing official signed Android 1.0.1 installation, perform a new round of local/staged sample downloads and printer sharing in an Owner-approved test environment. Check opening both formats and account navigation after returning. Check the PWA as well. Physical device delivery remains unverified.
5. Obtain official 2027 curriculum editions, syllabus revisions, pairing schemes, model/mock papers and permission status. Import to a private testing environment, validate expected counts and compare several actual papers page by page before allowing official mode.
6. For a later approved deployment, take and verify a private production backup, preserve passkeys and sessions, apply 0011 and restage the matching existing APK and descriptor. Use the existing Worker identity. Keep the prior Worker version and data backup for rollback.

The subsequent [Cloud academic completion report](CLOUD_COMPLETION_REPORT.md) supersedes the earlier limitations on nested choices and notation. It also documents the searchable native PDF route, strengthened official evidence gates and the remaining academic blockers.
