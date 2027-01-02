# Grade 10 PECTAA editions and 2027 assessment coverage

The Owner can select the current Grade 10 catalogues in Test Generator. Mathematics defaults to English medium. Its 75-mark board pattern follows notice 1266. English and Urdu provide textbook-aligned chapter review, grammar and composition practice and original 75-mark practice papers. The publisher reserves copying and reuse of prescribed text. The language papers use original passages and prompts and are labelled practice. All assessment content is served through the existing Owner-only API.

## Sources reviewed

| Material | Edition evidence and pages | SHA-256 |
| --- | --- | --- |
| Mathematics 10, English medium | PECTAA Experimental Edition, revised National Curriculum of Pakistan 2023. PDF page 2 identifies the edition. 248 PDF pages. Printed units start on 1, 22, 47, 81, 97, 111, 125, 143, 155, 168, 176 and 196. | `8ca72023ba062f4a5abcc7d465d8f21f86cae2551790a167e003a9670a3d7e2f` |
| English 10 | PECTAA Experimental Edition, revised National Curriculum of Pakistan 2023, January 2026 printing. PDF pages 2–4 show the contents and edition. 132 PDF pages. | `61c864f306e9de9d0d7f938a0dc80922a5ec46822acf84027b6257b665631a07` |
| Urdu 10 | PECTAA Experimental Edition, January 2026 printing. PDF pages 2–4 show the edition and contents. 164 PDF pages. | `9889e3bbf04e83de3a7cbc1d9fb9e7ca1287fdba45dbd2adac1c2241fe81da16` |
| English Grammar and Composition 9–10 | Published in the 2023–24 catalogue. 200 PDF pages. Contents and representative vocabulary, verbs, grammar and composition pages checked. | `f9d449a6075b17282831c95521f060ac246c422f7169a1bc80cf6568fd185a62` |
| Urdu Qawaid-o-Insha 9–10 | Published in the 2023–24 catalogue. 160 PDF pages. Contents and representative grammar, prose, essays and comprehension pages checked. | `75d03c872c2785879b57ac05970783ebe3da294c659342dc08e09a2da754afb3` |

All three main books came from the PECTAA catalogue through its public Google Drive links. The download redirects ended at the allowed `drive.usercontent.google.com` hostname. All three primary PDFs matched the reported length, parsed without structural repair and passed SHA-256 readback. All **544 primary pages** were rendered and OCR-indexed in private Cloud workspace storage. Edition pages, tables of contents, unit ranges, sample sections, exercises, reviews and assessment material were checked against the publication and annex where used. OCR quality varies, especially for Nastaliq and Mathematics exercise badges. The checks establish edition and coordinate provenance for the implemented material. They do not constitute line-by-line proofreading of the source scans. The two grammar companions were obtained from the same official catalogue. [PECTAA catalogue](https://pectaa.edu.pk/curriculum-compliance/)

The official syllabus source is **PECTAA 1266**, dated 20 November 2026 on the document, which supersedes 1257. Its model papers and the BISE Gujranwala mocks and rubrics are detailed in the prior evidence report. Mathematics uses its exact **15 objective + 60 subjective** attempted marks, chapter quotas and alternative groups. The PECTAA English and Urdu official paper specifications require prescribed passages or verses and companion-book material. No permissions to distribute those protected items have been established. The in-app language patterns are custom practice versions with original text. They support the subject's question families, marks and timing without claiming official paper status. [Prior source verification](PECTAA_2027_VERIFICATION.md)

## Bank size and eligibility

Every active question is original. Verified eligibility below means that the original question falls within the applicable edition and notice rules. The corpus contains zero copied textbook, model or mock exam questions.

| Subject and medium | Current restricted pool by type | Full-book-only | Total |
| --- | --- | ---: | ---: |
| Mathematics English | 168 MCQs, 168 short, 128 long | 1 | 465 |
| English | 19 MCQs, 9 short, 8 long, 14 writing, 2 poetry, 16 grammar, 3 translation | 12 | 83 |
| Urdu | 22 MCQs, 15 short, 15 long, 17 writing, 8 poetry, 12 prose, 1 comprehension | 34 | 124 |

### Per-chapter totals

| Mathematics units 1–12 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Restricted | 27 | 87 | 27 | 51 | 27 | 27 | 39 | 63 | 27 | 23 | 39 | 27 |
| Full-book total | 27 | 88 | 27 | 51 | 27 | 27 | 39 | 63 | 27 | 23 | 39 | 27 |

English full-book units 1–10 contain **4, 5, 4, 4, 4, 4, 4, 4, 5, 4** items. The 3 omitted units (4, 7 and 10) have no restricted questions. Reviews I and II are catalogued and have no separately authored items. The companion has **41** items.

Urdu full-book lessons 1–20 contain **5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5, 5, 5, 5, 5, 5, 5, 5** items. The 6 omitted lessons (5, 10, 11, 12, 16 and 20) have no restricted questions. The companion has **14** items.

`node scripts/assessment-data.mjs release-2027` emits counts by chapter, exercise and question type, status and rationale for each of the 1,296 legacy variants and 432 staged variants, and the 207 Mathematics print and PDF page locators. For the legacy bank, 144 English-medium Mathematics variants were retained, 576 stay in the legacy practice bank only, and 576 Mathematics translation variants are outside the current scope. From the previously staged 432 Mathematics variants, 124 English variants were retained, 16 were revised, 4 stay as practice drafts and 288 translations were deferred. The active Mathematics bank adds 180 fresh items plus one tested full-book-only item. Of 55 named exercise and review coordinates, 23 have restricted items and one more has a full-book-only item. The language catalogues add 207 original questions.

A local benchmark produced 100 valid 75-mark papers per subject. Mean warmed generation and serialization CPU measured 11.8 ms for Mathematics, 3.9 ms for English and 3.2 ms for Urdu. The 52-question Mathematics snapshots averaged approximately 91 KB. These measurements exclude authentication, SQL and production Worker overhead. Confirm the production free-tier CPU budget in an Owner-approved environment before rollout.

### Scope boundaries

- The local app applies notice 1266 automatically in 2026–27. The 207 reference exclusions resolve within the inspected Mathematics edition and are exercised by regression tests. Newly authored Mathematics items additionally require an explicitly retained topic. A numbered question omission is enforced for that source coordinate. When a task's relation to a removed topic is ambiguous, it is ineligible.
- Full-book choice returns in later sessions. The original bank covers all Mathematics units and the main English and Urdu lessons, with gaps at individual exercise, subtopic and deleted content level. Selecting sparse coverage yields an eligible-pool message and supports a smaller custom pattern. No 50-day corpus-diversity claim is made.
- Bilingual Mathematics and the separate Urdu-medium curriculum are disabled for the current edition. Legacy practice remains available in those media. A future bilingual output must render reviewed Urdu alongside the same original English question, preserving expressions, choices, numbering and answers. The Gujranwala bilingual mock remains the layout reference.
- The companion editions have separate evidence and alignment IDs. The framework-independent core accepts that structure without a separate service or schema migration. Academic source PDFs, rendered scans, OCR and generated samples are retained outside Git and client assets.
- Both permissions and content correctness are required before adding prescribed excerpts to official English or Urdu generator modes. Physical Android downloads and printer output still require device verification.

## Release practice

Use the existing Owner-approved deployment guide after reviewing the three local sample pairs and coverage. The code adds no new D1 migration after 0011, uses zero runtime AI or translation calls, and adds no mandatory infrastructure. A deployment involving an instance that has not yet applied 0011 still needs the existing controlled migration and backup procedure. Reuse the signed Android APK and release metadata in an approved web release. [Deployment guide](DEPLOYMENT_GUIDE.md)

## Verification results

Type checking, ESLint, production build, 50 Vitest checks and all 10 Playwright scenarios passed. After the older-browser compatibility adjustment, all three assessment browser scenarios passed again against a fresh fictional local D1 database. Browser checks cover Owner access, student and parent denial, accessibility, English-medium defaults, the existing results ledger and document downloads. The public client build was checked for absence of the bundled bank.

The generated Mathematics, English and Urdu PDFs have 4, 5 and 3 A4 pages respectively. The three DOCX exports were opened in LibreOffice and rendered to A4. XML checks confirmed editable Word text, native Mathematics equations and Urdu right-to-left paragraphs. The private review archive contains the three PDFs, three editable DOCX files, rendered previews, screenshots and the reconciliation data. Physical Android downloads and printing remain pending.

Cloud storage for this verification required clearing rebuildable Android dependency caches. The textbook PDFs, companions and checksums are in the private `official-academic/2027` workspace directory.
