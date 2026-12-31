# Private Grade 10 Mathematics review

See the [structured review report](MATHEMATICS_STRUCTURED_REVIEW.md) for current coverage, the candidate ledger, and the editable export results. The figures below describe the earlier facsimile pass.

The isolated bank contains 241 records, including 27 solved-example prompts, 41 exercise items, 51 review subjective items, 120 review MCQs and two original internal conceptual MCQs. Notice 1266 admits 211 of these records, excludes five by coordinate and holds 25 pending tighter mapping. The public importer still requires publisher reuse evidence for textbook content.

The 248-page English-medium Experimental Edition and its existing OCR index supplied the source. Outline geometry identified all 43 exercises and all 12 reviews. Targeted badge and direction reads supplied missing locations. The private chapter packets preserve the vector source around every exercise and review. Ambiguous item boundaries remain in the private index for individual review.

| Chapter | Exercises indexed | Example anchors | Numbered candidates | Subpart candidates | Private examples | Exercise items | Review subjective | Review MCQs | Internal MCQs | Notice 1266 eligible |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 4 | 18 | 26 | 70 | 3 | 2 | 6 | 10 | 1 | 20 |
| 2 | 7 | 19 | 44 | 75 | 2 | 7 | 3 | 10 | 1 | 21 |
| 3 | 6 | 13 | 49 | 65 | 2 | 3 | 7 | 10 | 0 | 21 |
| 4 | 3 | 16 | 24 | 55 | 7 | 0 | 9 | 10 | 0 | 19 |
| 5 | 5 | 15 | 13 | 52 | 2 | 3 | 6 | 10 | 0 | 17 |
| 6 | 3 | 12 | 36 | 42 | 3 | 2 | 6 | 10 | 0 | 17 |
| 7 | 4 | 10 | 31 | 38 | 2 | 3 | 5 | 10 | 0 | 16 |
| 8 | 2 | 11 | 18 | 0 | 0 | 2 | 2 | 10 | 0 | 14 |
| 9 | 2 | 10 | 22 | 9 | 2 | 5 | 1 | 10 | 0 | 16 |
| 10 | 2 | 1 | 20 | 3 | 0 | 3 | 3 | 10 | 0 | 16 |
| 11 | 2 | 10 | 30 | 12 | 1 | 6 | 2 | 10 | 0 | 18 |
| 12 | 3 | 13 | 31 | 28 | 3 | 5 | 1 | 10 | 0 | 16 |
| **Total** | **43** | **148** | **344** | **449** | **27** | **41** | **51** | **120** | **2** | **211** |

The reviewed MCQ answer indices come from the printed chapter review keys. Ten independent calculations spot-checked source problems across complex numbers, quadratics, matrices, trigonometry, circles and probability. Full independent checking of subjective solutions and the remaining numbered items is pending. Source crops retain the printed wording, option order and notation. The exported DOCX places source fragments as images and leaves the surrounding paper editable.

## Reproduce the isolated review

The private Cloud folder `/workspace/scratch/math-private` contains the bank, the coordinate indices, chapter packets, proof records and sample papers. The browser test only loads input and stores outputs outside the checkout. It creates and removes its own local D1 directory. The private API path requires an Owner session, development configuration, an explicit private-review flag and a loopback origin. Saved review papers carry the same restriction.

```bash
ACADEMY_PRIVATE_MATH_BANK=/workspace/scratch/math-private/private-bank.json \
ACADEMY_ASSESSMENT_ARTIFACTS=/workspace/scratch/math-private/samples \
npm run test:e2e -- --grep 'private Mathematics source review'
```

All 207 Notice 1266 exclusions remain in the rules. The current private importer applies numbered exclusions to generation, automatic replacement and manual candidates. A fragment with ambiguous topic coverage on a deleted topic page is held. The 75-mark test produced the official pairing structure with 52 items, including 13 review MCQs and two internal conceptual MCQs. The 25-mark and 30-mark tests exercised choices, generation and A4 PDF and DOCX export. The replacement test preserved the other question locks and rejected anonymous paper access.

TypeScript, ESLint, build, 56 unit tests, four existing Assessment browser scenarios and the private browser scenario passed. The private specimens use the compact template. The PDF and LibreOffice-rendered DOCX each use one page for 25 marks, two for 30 marks and four for 75 marks. Physical printing and Microsoft Word desktop verification remain pending.
