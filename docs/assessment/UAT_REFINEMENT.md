# Assessment final UAT review

## Owner workflow

The Test Generator opens a four-step flow. Setup synchronizes the subject, primary catalogue and medium. Its smart syllabus view omits excluded and unverified coverage coordinates. Full Book practice requires deliberate confirmation, a reviewed edition and a custom pattern. The Worker rejects attempts to combine it with an official pattern or a smart-syllabus revision.

The pattern step loads a subject template, tracks attempted marks, and lets the Owner remove, restore and adjust categories. Saved custom patterns can carry a catalogue identifier. The diagnostics show shortages by question type, marks and unfilled pairing slots, and run a local generation attempt before the Owner saves a draft. Practice patterns and their reference tables are distinct resources.

Questions are paginated. Each row presents its source and the available textbook coordinates. An automatic replacement excludes the current identity and identical content at the server. The manual picker works from the server-filtered eligible pool and only displays the exercise, question and subpart identifiers present on those candidates. Both paths preserve the other questions in single-set papers. Existing saved-paper revisions, MCQ keys, scheduling and result publication remain in their original storage and workflows.

Preview, PDF and browser print use the same measured A4 layout. Word preserves editable content, native equations and RTL paragraphs. The Word layout uses the same question order, compact header and section split with independent pagination. Urdu browser and PDF output use locally hosted Noto Nastaliq Urdu under the SIL Open Font License. Word uses the installed font or the reader's fallback. Short questions can share a row. Two-copy output validates the available space before export.

## Academic evidence

The five private PDFs, 1266 annex, mocks and rubrics remain in the private Cloud workspace. This pass used stored textbook OCR, read the Urdu Chapter 6 opening directly on PDF p. 39 (printed p. 35), and checked additional companion pages from the existing files:

| Companion | Additional PDF pages checked |
| --- | --- |
| English Grammar and Composition 9–10 | 15, 35, 75, 92, 106, 131, 135, 180, 187, 194 |
| Urdu Qawaid-o-Insha 9–10 | 12, 27, 34, 50, 65, 106, 119, 146, 148, 157 |

The new check corrected Urdu chapter labels for units 5, 6 and 10. Unit 6 is **کفّارہ**, and its revised questions use the story's characters and events. Old Age Home and Waghera remain excluded under the reviewed syllabus. In English, practice vocabulary uses page-located words from the retained units. Companion questions now distinguish verb forms, parts of speech, narration, pairs, paragraphs and essays. In Urdu, the objective practice pattern identifies prescribed grammar categories separately, and the practice paper follows the annex's distribution for prose, poetry, short answers, summary, essay and comprehension. Off-scope English passive-only, formal request and generic message items and the Urdu application and loose grammar items were taken out of the active edition bank. Already saved snapshots are unchanged.

The inventory has 513 Mathematics, 194 English and 230 Urdu originals. Notice 1266 permits 512, 182 and 196 of those respectively. The coverage JSON provides question counts by chapter, type and eligibility. Automated checks cover every active question's schema, provenance and edition coordinates, plus the Mathematics key and exclusion suite. The additional human review was targeted. Full independent question-by-question academic sign-off remains open. The language exports remain original practice papers. They lack the prescribed official passages and verses, and their practice alternatives require the assigned textbook where indicated. Rights and checked prescribed-content references are required for official English and Urdu generation. The source reference is PECTAA notice 1266, with English on PDF pp. 2–6, Urdu on pp. 7–13 and Mathematics on pp. 14–20. [Prior reviewed edition evidence](PECTAA_2027_EDITION_RELEASE.md)

## Local acceptance evidence

TypeScript, ESLint, production build and 51 Vitest tests passed. Seven portal and PWA browser scenarios passed in the full run. The four assessment browser scenarios passed again on the final build after correcting the preview layout. The Owner workflow covers the 25-mark Mathematics paper with choice, both English 30-mark variants, Urdu 30, all three full papers, one-tap and manual replacements, exclusion enforcement, and the existing scheduling and results workflow. Accessibility and narrow-screen checks ran in Chromium.

| Specimen | PDF A4 pages | DOCX A4 pages in LibreOffice |
| --- | ---: | ---: |
| Mathematics 25 | 1 | 1 |
| Mathematics 75, official pairing | 3 | 3 |
| English 30, without and with summary | 1 each | 1 each |
| English 75, practice | 3 | 3 |
| Urdu 30, practice | 1 | 1 |
| Urdu 75, practice | 2 | 4 |
| Two-copy sheet and separate MCQ key | 1 each | 1 each |

The review includes visual checks of the actual PDF and DOCX renders. The full-paper two-page target remains unmet for both Mathematics and English, and Word pagination differs from the browser for the full Urdu specimen. Windows Word, physical Android downloads and printer output remain unverified.

The final authenticated local Worker run measured 90 warm Mathematics board requests. Median wall time was 15.38 ms, p95 was 22.79 ms and first generation took 50.47 ms. Local workerd process CPU averaged 13.22 ms and includes the D1 emulator. The measurements do not establish the deployed Cloudflare CPU budget. Runtime AI and translation calls and mandatory infrastructure cost remain zero.

## Release gates

Cloudflare production CPU and real-device Android and printer acceptance remain open. No new migration was added. The production runbook still requires the verified backup, any pending migration 0011, and reuse of the signed Android release. [Owner PowerShell runbook](DEPLOYMENT_GUIDE.md)
