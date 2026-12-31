# Grade 10 English-medium Mathematics private review

This pass used the supplied 248-page Experimental Edition, SHA-256 `8ca72023ba062f4a5abcc7d465d8f21f86cae2551790a167e003a9670a3d7e2f`. The existing OCR index, chapter packets and source PDF supplied the review evidence. Targeted reads covered 1,218 unique candidate regions. The source PDF, transcriptions, answer data and specimens remain in private Cloud storage.

## Candidate reconciliation

The ledger has an entry for each of the 1,061 original candidates. It records 522 as extracted, 251 as excluded, one as a non-question, and 287 as unresolved. Of the excluded candidates, 103 also have a structured transcription. The other exclusions are based on a proposed inventory coordinate that matches a numbered Notice 1266 exclusion. Those rows still need a transcription if considered for a future full-book bank. No candidate was confirmed as a duplicate in this pass.

| Original candidates | Reviewed transcription | Unresolved | Total candidates |
| --- | ---: | ---: | ---: |
| Worked example anchors | 35 | 74 | 148 |
| Numbered exercise and review items | 184 | 102 | 344 |
| Exercise and review subparts | 286 | 111 | 449 |
| Review MCQs | 120 | 0 | 120 |
| **Total** | **625** | **287** | **1,061** |

The private archive contains 705 textbook records. Eighty are verified source coordinates that did not match an original anchor. They include subparts missed by the initial geometry pass. Fourteen parent prompts stay in the archive while their individually structured subparts enter the bank. The import file contains 691 textbook records and two retained textbook-based conceptual MCQs. Notice 1266 admits 421 textbook records, excludes 134 and holds 136 for syllabus mapping. The two retained conceptual items are separately eligible. All 43 exercises and all 12 reviews are represented. Full item-level extraction remains incomplete.

| Chapter | Inventory anchors | Anchors with transcription | Unresolved anchors | Examples in archive | Exercise items in archive | Review subjective in archive | Review MCQs | Eligible textbook bank items |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 124 | 77 | 29 | 3 | 65 | 6 | 10 | 60 |
| 2 | 148 | 75 | 46 | 2 | 62 | 3 | 10 | 46 |
| 3 | 137 | 76 | 49 | 2 | 67 | 4 | 10 | 71 |
| 4 | 105 | 65 | 32 | 7 | 55 | 9 | 10 | 45 |
| 5 | 90 | 58 | 19 | 2 | 50 | 6 | 10 | 44 |
| 6 | 100 | 63 | 28 | 2 | 47 | 6 | 10 | 32 |
| 7 | 89 | 31 | 27 | 4 | 30 | 5 | 10 | 19 |
| 8 | 39 | 38 | 0 | 10 | 17 | 7 | 10 | 19 |
| 9 | 51 | 27 | 21 | 2 | 16 | 5 | 10 | 24 |
| 10 | 34 | 34 | 0 | 1 | 18 | 5 | 10 | 17 |
| 11 | 62 | 32 | 12 | 1 | 15 | 6 | 10 | 24 |
| 12 | 82 | 49 | 24 | 3 | 37 | 5 | 10 | 20 |

All 120 review MCQs have four editable options and answer indices checked against the printed chapter keys. Thirteen independent calculation spot checks are recorded. Independent verification of every subjective answer is pending. Remaining candidate reasons include conflicting example numbers, uncertain printed symbols, shared directions and ambiguous cross-page boundaries.

## Verification

The private import requires a local Owner session and the existing private-review flag. Source pages support the same 207 Notice 1266 rules during generation and replacement. The browser test checks automatic and manual replacement, the 13 review plus two conceptual MCQ mix, and native Word equation markup. Text, matrices, determinants, fractions, roots and accents use structured content. Only necessary textbook diagrams use source images. Compact Word documents paginate using Word's equation metrics.

| Inventoried specimen | Downloaded PDF pages | DOCX pages in LibreOffice |
| --- | ---: | ---: |
| 25-mark daily test | 1 | 1 |
| 30-mark test with choices | 1 | 1 |
| 75-mark official-pattern paper | 2 | 2 |

TypeScript, ESLint, the production build, 57 unit tests and five Playwright scenarios passed. The browser checks include the existing Assessment Engine regression suite and the isolated private review. The exported pages were inspected visually in the Cloud workspace. Physical printing and Microsoft Word desktop rendering remain untested.

The Cloud review files live under `/workspace/scratch/math-private/structured`. `reconciliation-ledger.json` contains per-candidate reasons and page anchors. `coverage-structured.json` contains the chapter counts. `samples` contains the PDF and DOCX papers. `word-previews` contains the LibreOffice renderings. Use the existing private browser test with the structured bank and a private artifact directory.

```bash
ACADEMY_PRIVATE_MATH_BANK=/workspace/scratch/math-private/structured/private-bank-structured.json \
ACADEMY_ASSESSMENT_ARTIFACTS=/workspace/scratch/math-private/structured/samples \
npm run test:e2e -- --grep 'private Mathematics source review'
```
