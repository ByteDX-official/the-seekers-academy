# PECTAA Grade 10 evidence and academic status

This records the notice and mock-paper review before textbook acquisition. The [edition-backed update](PECTAA_2027_EDITION_RELEASE.md) records the subsequent book downloads, verified question coverage and export status.

Scope is Punjab, BISE Gujranwala, Grade 10 / SSC Part II, session 2026–27 and Annual Examination 2027. This pass began at `0842f5adcd6c4a860a064652c05d8be372653187`. The official notices and Board example papers are verified documentary evidence. Edition-level question alignment and release approval remain pending.

## Network results

The Cloud task reported revision 2 observed and enforced, restricted internet and eight explicit government hostname grants. The approved configuration made these HTTPS requests work:

| Endpoint | Result |
| --- | --- |
| `https://pectaa.edu.pk/` | CONNECT 200, origin 200 |
| `https://pectaa.edu.pk/curriculum-compliance/` | CONNECT 200, origin 200 |
| `https://pectaa.punjab.gov.pk/` | CONNECT 403, no origin response |
| `https://pctb.punjab.gov.pk/` | CONNECT 200, origin 200, maintenance page |
| `https://schools.punjab.gov.pk/` | CONNECT 200, origin 200 |
| `https://bisegrw.edu.pk/` | CONNECT 200, origin 200 |
| `https://www.bisegrw.edu.pk/` | CONNECT 200, origin 200 |
| `https://pbcc.edu.pk/` | CONNECT 403, no origin response |
| `https://pbcc.punjab.gov.pk/` | CONNECT 403, no origin response |

PECTAA’s catalogue explicitly links the four current book entries to `drive.google.com`. All four attempts to access those links returned CONNECT 403. The request to add that exact host returned “The confirmation did not complete. No settings changed.” No subsequent download redirect was observed. The reachable government accounts, notices and mocks establish useful evidence while the four book files remain inaccessible.

## Documents inspected

| Source | Actual evidence checked | Applicability |
| --- | --- | --- |
| PECTAA notification **1257**, printed 14 November 2026, 76 PDF pages | Cover and English, Urdu and Mathematics annex pages | Original 2027 notice, explicitly superseded |
| PECTAA notification **1266**, printed 20 November 2026, 79 PDF pages | Cover, annex exclusions, pairing tables and model paper pages | Revised 2027 notice for Punjab. The distribution list names BISE Gujranwala |
| BISE Gujranwala Mathematics mock, 4 pages | Bilingual objective and subjective sections, question groups and mark split | Mock Paper 1 for 2026–27, 75 marks |
| BISE Gujranwala Mathematics mock rubric, 7 pages | Objective key, short-answer groups and multi-step long-part scoring | Mock marking instructions |
| BISE Gujranwala English mock, 3 pages | Objective test, textbook short answers, passage choices and language tasks | Mock for 2026–27, 19 objective and 56 subjective marks |
| BISE Gujranwala English mock rubric, 7 pages | Objective key and visual checks of subjective marking totals, Q2–Q8 choices and equivalent wording | Mock marking instructions |
| BISE Gujranwala Urdu mock, 3 pages | Objective and subjective sections, poetry and prose treatment | Mock for 2026–27 |
| BISE Gujranwala Urdu mock rubric, 7 pages | Annotated model responses and marking layout. Visually checked the objective rubric tables, textbook page references and grammar-companion references | Mock marking instructions |

PECTAA’s cover identification controls the revision. The filename of the revised PDF still contains “1257”. Its actual printed reference is **1266**. Notice 1266 explicitly supersedes 1257. The two cover pages were visually checked. PECTAA’s catalogue and public media index were used to locate the original and revised editions. [Original notice 1257](https://pectaa.edu.pk/wp-content/uploads/2026/11/ALPs-Notification-14.11.2026-1257.pdf) · [Revised notice 1266](https://pectaa.edu.pk/wp-content/uploads/2026/11/Revised-ALP-Notification-Grade-10-1257.pdf)

### Revised exclusions and pairing

- **Mathematics**. PDF pages 14–16 give the 12-unit exclusion table. The machine-readable review transcribes 207 individual coordinates, including complete exercises, item ranges and explicit subparts. Pages 17–18 give pairing and timing. All 12 units occur in the objective section, with two MCQs each from Units 9, 11 and 12. Each of the three short groups displays nine and requires six. The revision fixes the exact chapter quotas at **2/3/2/2**, **2/3/2/2** and **2/2/3/2** across successive unit groups. The original used minimum quotas. Long groups require two of three and one of two, each full option carrying eight marks in two four-mark parts. The Mathematics model spans pages 18–20.
- **English**. Pages 2–3 exclude Units 4, 7 and 10 and document the 19/56 split, verb-form, spelling, vocabulary and grammar quotas, and textbook and composition choices. Pages 4–6 contain the model paper. The prescribed review units and the Grade 9–10 grammar companion need actual textbook mapping. The staging data allows the Q8 English-medium alternative only as an explicitly labeled choice in the structure specimen.
- **Urdu**. Page 7 lists six omitted pieces by category and printed page interval, four prose pieces, one nazm and one ghazal. Pages 8–10 give the 15/60 split, specific prose, nazm and ghazal quotas, grammar-companion ranges, and the poetry, passages, essay and comprehension structure. These scanned pages were checked visually alongside OCR. The model is on pages 11–13. Textbook lesson identifiers are pending comparison with the actual books.

No separately scoped 2027 annual answer key or standalone sample assessment was verified. The annex model papers and the Board mocks are distinct source types. The mocks and their rubrics are guidance on question and marking styles. The published revised pairing instructions determine the draft quota model. No mock exercises or official passages were copied. The repository contains the source inventory, checksums, references and independently written material. [Source manifest](../../academic/pectaa-2027/sources.json) · [Board portal with mock and rubric links](https://www.bisegrw.edu.pk/)

## Textbook editions and review status

PECTAA’s Grade 10 index supplies public links labeled English 10 (2026–27), Urdu 10 (2026–27), Mathematics 10 (EM) and Mathematics 10 (UM). The books’ title pages, revision and publication details, chapter numbering and exercise content were not inspected. Gujranwala’s books page uses the same English and Urdu links and a different, medium-unspecified Mathematics link. That is not used to identify either Mathematics edition. The official English and Urdu instructions also refer to their respective Grade 9–10 grammar/composition books. Obtain their prescribed editions where supplied. [PECTAA catalogue](https://pectaa.edu.pk/curriculum-compliance/) · [BISE textbook listing](https://www.bisegrw.edu.pk/education-books.html)

| Subject and medium | Original practice variants | Screened out of official positions | Pending edition review | New original drafts | Officially verified bank |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mathematics English | 288 | 12 | 276 | 144 | 0 |
| Mathematics Urdu | 288 | 12 | 276 | 144 | 0 |
| Mathematics bilingual | 288 | 12 | 276 | 144 | 0 |
| English | 216 | 36 | 180 | 0 | 0 |
| Urdu | 216 | 72 | 144 | 0 | 0 |
| **Total variants** | **1,296** | **144** | **1,152** | **432** | **0** |

All 1,296 variants and 720 initial identities are screened in the review output. Of the pending Mathematics records, 576 variants have a suggested unit for later textbook review. These suggestions carry no official eligibility. The 144 quarantined variants represent 120 identities. The Mathematics exclusions cover original real-world quadratic application prompts. The English and Urdu exclusions cover independent reading, prose or poetry prompts that cannot supply the prescribed textbook-specific positions. The Academy’s separate practice catalogues and historical papers retain those items. No existing item was given official eligibility or promoted as a correction without edition review.

The 432 new Mathematics variants represent 144 original identities. Each medium has four MCQs, four short and four four-mark long parts for each of the 12 annex topics. Independent numeric checks cover every MCQ, and shared identity checks cover bilingual matching. The items remain textbook-unverified. The report enumerates baseline and draft coverage by subject, medium, paper type and local strand or annex unit. Verified question coverage across every actual textbook chapter is zero pending edition review.

## Staged implementation

Run `node scripts/assessment-data.mjs official-2027` to generate the evidence record, exclusions, paper structure drafts, original Mathematics topic draft bank and detailed reconciliation. The structure includes fixed ordered quotas and nested alternatives. Slot-level skill constraints distinguish question categories such as grammar and vocabulary without changing how MCQs are answered or scored.

The evidence export is a review format. It is separate from the import envelope and carries no verified edition. Official runtime generation still requires reviewed textbook sources, exact edition-scoped references and the applicable syllabus revision. No raw official PDFs or private OCR outputs are published by the application.

## Remaining actions

Allow the exact host `drive.google.com` in this Cloud chat, or attach the official PDFs using these catalogue links. [Mathematics English](https://drive.google.com/file/d/1MKYcHg2WdNDIjqeD2JFKpcs_79oZ_3fq/view) · [Mathematics Urdu](https://drive.google.com/file/d/1v8x9tS8T7s6xt1KepoIvdWA3uQlW3qgm/view) · [English](https://drive.google.com/file/d/1DIhnZpXMa_5-GiS4KLq9B0ITTAOnPlr4/view) · [Urdu](https://drive.google.com/file/d/1rvX2aIfWwwH_N7V4jsGwMmkpwteDlUmB/view)

Verify any file download redirect host before requesting a further grant. Compare the approved textbook pages against the current annex and each staged item. Confirm the assigned grammar and composition companions and permission before incorporating any official text. Verified editions are required for actual curriculum-aligned final samples and academic deployment approval.

## Local validation

Type checking, ESLint and the production build passed. The 41 unit tests and nine Playwright tests passed on isolated local D1 after applying migrations through 0011. The browser suite covered Owner-only access, Parent and Student restrictions, and accessibility. The focused export test passed again after a wording correction.

The generated archive contains actual A4 PDF and editable DOCX files for all five subject and medium combinations. Mathematics English, Urdu and bilingual are 75-mark practice papers using the revised quotas and long-question structure. English and Urdu use original practice material. Text extraction, representative rendered PDF pages and the bilingual DOCX rendered in LibreOffice were checked. Textbook alignment, physical printing and Android downloads require separate verification.

The practice workflow continues to make zero runtime AI calls and requires zero additional mandatory infrastructure.
