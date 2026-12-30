# Cloud academic completion acceptance

The development baseline was `bd34e03145654237650b85f0cb3666be9e7ebb6d` on `development/academy-pwa`. The Cloud implementation adds document intake and reconciliation, reviewed academic gates, nested pattern support, and document export improvements. The practice generator stays operational. Academic acceptance remains pending.

## Academic evidence and reconciliation

The environment policy is restricted and enforced. The in-chat request for narrowly scoped government egress did not complete confirmation. The live policy stayed unchanged. PECTAA and BISE Gujranwala still returned a managed proxy 403 before any origin response. No new official source file, authorized attachment or private academic repository was available to inspect. The transition described by the Owner remains unverified. No earlier curriculum papers or exam predictions were imported.

| Practice subject and medium | Before | Reviewed and retained | Revised and approved | Quarantined after review | Pending edition review |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mathematics English | 288 | 0 | 0 | 0 | 288 |
| Mathematics Urdu | 288 | 0 | 0 | 0 | 288 |
| Mathematics bilingual | 288 | 0 | 0 | 0 | 288 |
| English | 216 | 0 | 0 | 0 | 216 |
| Urdu | 216 | 0 | 0 | 0 | 216 |
| **Total variants** | **1,296** | **0** | **0** | **0** | **1,296** |

The detailed generated reconciliation enumerates 720 stable item identities and each of their 1,296 medium variants. Pending means no evidence yet to classify alignment. The practice items are segregated from official generation. Actual revised syllabus, exam schemes, model papers, government mocks and marking instructions inspected total zero. No claim is made about whether particular documents have been issued or which chapters appear in them.

## Implementation and verification

| Area | State | Evidence |
| --- | --- | --- |
| Cloud-only document intake | Implemented | Private originals, SHA-256, page inventory, local text extraction and scanned-page status. Tested with fictional text-layer and raster PDFs. |
| Urdu OCR availability | Implemented for review | Tesseract Urdu language data loaded in Cloud, and a fictional raster Urdu page was processed locally. OCR text remains unverified until visual review. |
| Scoped textbook and source applicability | Implemented | Explicit curriculum version, independent medium-specific textbook edition and source record, hash and permission metadata, and per-item review with map coordinates. |
| 2026–27 default official restriction | Implemented | A single complete, applicable reviewed revision chain is required for reviewed Grade 10 generation. The latest tip applies, with prior revisions preserved in snapshots. Future sessions retain the full-book default. |
| Versioned reconciliation | Implemented | Baseline inventory and reviewed decision validation. Retained variants must match the reviewed target exactly. Incompatible items can be quarantined in the review without rewriting practice papers. |
| Nested alternative groups and ordering | Implemented | Up to three levels, equal attempted branch marks, group and position-specific scope/type rules, explicit paper instructions, and tests for invalid or impossible patterns. No official presets were fabricated. |
| Math and diagrams | Implemented | Bounded compositional MathML and editable Word OMML, including fractions, indexed roots, powers, subscripts, matrices and square determinants. Diagrams support labeled lines and circles. Browser print uses vector shapes and DOCX uses rendered diagram images. |
| Searchable PDF | Implemented through browser print | Use **Print → Save as PDF** where supported. The direct download remains a higher-resolution raster fallback. These paths use the same pagination. |
| Official curriculum alignment and paper-pattern activation | Blocked | Requires the actual applicable PDF documents, documented permission, and per-item review. |
| Physical Android and printer verification | Pending | Cloud Chromium tests and document inspection do not establish physical print output or Android print-dialog availability. |

The existing scope, authentication checks and published student data remain separate from these changes. No new D1 migration, external AI call, mandatory paid service, release rebuild or production deployment was needed.

For the requested PDF checklist, mobile delivery methods and actual authorized environment controls, see [Cloud academic intake](CLOUD_ACADEMIC_INTAKE.md).

## Cloud test evidence

- TypeScript, ESLint, production build and 35 Vitest tests passed.
- Eight Playwright scenarios passed with fictional records and a fresh local D1 database through migration 0011. These covered the existing portals plus alternative marks, pairing, document exports and diagram rendering.
- LibreOffice opened the editable example and rendered its nested fraction, determinant and indexed root. The two-copy native Chromium PDF was A4, one page, and Poppler extracted both Academy headers.
- The practice reconciliation JSON enumerates every variant. The generated JSON Schema includes bounded pattern nesting and notation nodes. Private intake results and binaries are outside Git.
- The final focused Chromium run passed after the last presentation changes. Its native A4 Urdu-medium PDF retained searchable text. Poppler extracted 730 Arabic-script characters from the fictional example, and visual inspection confirmed the shaped Urdu and equation layout.
