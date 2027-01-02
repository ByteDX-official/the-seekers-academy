# Grade 10 Mathematics English-medium UAT

For the subsequent isolated textbook intake and real-source tests, see [Private Mathematics review](MATHEMATICS_PRIVATE_REVIEW.md).

## Textbook inventory and release hold

The existing private `math-en.pdf` is the 248-page PECTAA Experimental Edition for the revised National Curriculum of Pakistan 2023. Its SHA-256 matches the edition registered in the Assessment Engine. PDF page 2 reserves the rights to PECTAA and expressly restricts copying, reproduction and use for preparation of test papers. The source record remains metadata-only. Public download and earlier chapter review do not supply publisher permission for distributing a question bank based on the textbook.

The reproducible inventory reads the existing 248 OCR text files and catalogue metadata. It enumerates 12 chapters, 43 numbered exercises, 12 review exercises, and 207 notice 1266 exclusion coordinates. Badge and Roman-numeral OCR is incomplete, particularly on exercise and example headers. An OCR hit is a page locator, not a verified question, option, subpart, diagram or answer count. Individual items and solutions remain unverified as a complete extraction. No copied textbook item was entered into the product or included in the sample papers.

The source spot checks included the permission page, Review 1 and Review 5 objective and subjective numbering on PDF pages 23 and 112, a matrix example on page 67, and circle material on page 176. Notice 1266 pages 14–16 supply the stored exclusions. The sample was used to confirm coordinate conventions, including Review Q1 with Roman-numeral subparts. Exact textbook wording, diagram fidelity, completeness and published answer accuracy remain pending authorized item-level review.

The current edition starts with zero questions that have been cleared for textbook use. The prior synthetic corpus stays archived outside this edition's active selection and replacement queries. Existing paper snapshots remain available. The distinct legacy practice catalogue still supports its existing explicit Advanced selection. The Mathematics UAT browser fixtures contain original material from the quarantined corpus. Their synthetic locators and permission reference exist only in isolated local tests and provide no publisher license. Export titles identify these papers as formatting specimens.

The local inventory command takes the private PDF and its existing page OCR directory. Its output is limited to source identity, section locators and inspection gaps.

```text
node scripts/assessment-math-source-inventory.mjs <private-math-en.pdf> <existing-OCR-directory>
```

## Reviewed intake and display

A future authorized import needs an exact edition and checksum, a precise source page and coordinate, a reviewed approval reference for copying and test-paper use, and the reviewer-approved placements. Review MCQs keep their published option order and answer index. Review objective items use the textbook's Q1 and numbered Roman subparts, so an exclusion covering Review Q1(vii) also excludes that candidate. Notice 1266 filters all eligible generation and replacement requests. A reviewed shared subjective item keeps one identity even when admitted at different short or long marks. Standalone theory without a reviewed problem placement cannot enter automatic selection.

The verified 75-mark board pattern retains its chapter pairing. The objective section targets 13 review MCQs and two internal conceptual items. It allows 12 review and three conceptual items when the approved pool requires that mix. If the chapter pairing cannot be filled within that range, generation reports a shortage. Existing draft locks, revision checks and eligible replacement filters continue to apply.

The Mathematics review step displays the edition and human-readable locators. The manual selector uses chapter, example/exercise/review, question and subpart when those fields are present. It displays candidate content only after server eligibility checks. Mathematics wording can be changed through reviewed replacement. The lower wizard bar keeps navigation accessible on mobile and desktop. Moving between steps scrolls to the heading.

Mathematics PDF, preview and print use the same A4 layout. The editable Word exporter uses the same section and item breaks from the rendered layout, and Word can repaginate if content exceeds those boundaries. Structured formulas use MathML and native Word equations. The scope adds no migration and changes no English or Urdu academic data.

## Verification

TypeScript, ESLint, the production build and all 54 Vitest tests passed. All four Assessment Playwright scenarios passed against isolated local D1. The final targeted scenario reran after the compact board layout and wording protection changes. It covered the empty default, rejected unapproved reuse, 25-mark and 30-mark tests with choices, the 75-mark board structure, automatic and manual replacement, stable locks, notification 1266 eligibility, private API access, and rejection of direct wording edits. The browser print flow was simulated. No physical printing or Microsoft Word desktop testing was performed.

The final fixture PDFs and the editable DOCX files rendered in LibreOffice were visually inspected. The 25-mark and 30-mark specimens each use one A4 page. The 75-mark specimen uses two A4 pages in both formats. The key and two-copy specimen each use one A4 page. The specimens contain fictional formatting data and are not cleared textbook papers.
