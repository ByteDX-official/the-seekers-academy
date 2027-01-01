# Local reviewed imports

An inspected language companion can use a separate entry in `catalogue.companions` with its own edition ID, checksum and textbook source. Original questions that target its skills reference that companion in the alignment fields. Syllabus and official pattern scope remain tied to the primary edition.

1. Obtain authorized source files through your own official academic channels. Retain original files and rights evidence privately. Record SHA-256 with `Get-FileHash -Algorithm SHA256`.
2. Use a UTF-8 versioned JSON payload with `schemaVersion: 1`. Run `node scripts/assessment-data.mjs schema` for a machine-readable input schema. Runtime validation also checks cross-field constraints, source permissions and existing records.
3. Use new versioned IDs for changes to a shared catalogue, source questions, syllabus rules or official patterns. A syllabus predecessor is optional and must match catalogue, year and medium when supplied.
4. Open **Test Generator → Curriculum and imports**. Choose the local JSON file and select **Validate import**. Check conflicts. Only choose **Apply reviewed import** after verifying scope, content accuracy and permission.
5. Inspect the catalogue, rules and a generated paper locally. Selecting an official revision for a paper is a separate action.

The envelope supports `catalogue`, `questions`, `syllabuses` and `patterns`. Questions reference catalogue and chapter IDs. Reviewed official resources use a reviewed catalogue and source status. Source questions require authorized reuse and an evidence page. Exact re-imports preserve existing entries. Changed content under an existing ID is reported as a conflict. Imports apply in an atomic batch. File size is limited to 178 KB in the form, with an API envelope cap of 192 KiB and a maximum of 120 questions per batch. Import a catalogue before referencing it in later batches.

## CSV for original private text

Use the exact header shown below. Quote commas and multi-line values according to CSV rules. MCQ answers use A through D and options must start at A without gaps. Leave those columns blank for subjective questions. The converter marks items unverified. The Owner can review and edit private text items through the bank UI.

```csv
id,catalogue,medium,chapter,type,difficulty,marks,language,text,option_a,option_b,option_c,option_d,answer
example-private-01,mathematics-ssc2-practice,en,strand-1,short,easy,2,en,Factor x² − 25.,,,,,
```

Use PowerShell 5.1 with explicit UTF-8 without BOM.

```powershell
$json = (node .\scripts\assessment-csv.mjs .\private-questions.csv) -join "`n"
if ($LASTEXITCODE -ne 0) { throw 'CSV validation failed.' }
[IO.File]::WriteAllText((Join-Path $PWD 'private-questions-v1.json'), $json, (New-Object Text.UTF8Encoding($false)))
```

Keep real bank files out of Git. The import accepts structured text, equations and geometry line diagrams. It accepts no raw HTML, SVG, PDF or document uploads. Transcribe only permitted content in the structured format.

## Cloud academic evidence

Use the [Cloud-only PDF intake guide](CLOUD_ACADEMIC_INTAKE.md) for official source processing and mobile file delivery. The CSV conversion example above is optional. The Cloud workflow needs no Windows setup.

The current v1 schema adds explicit curriculum and edition identifiers. A reviewed catalogue has a `curriculumVersion` and at least one `textbooks` entry identified by edition ID, medium and textbook source ID. A reviewed PDF source records `academic` kind, jurisdiction, grade, subject, medium, edition, delivery channel, source pages and SHA-256. Syllabus, pairing, mock, model and sample sources additionally carry their exact session and exam year. Record a permission reference only when reuse is actually authorized. The textbook edition ID can recur in later sessions. Model, mock and sample sources stay separately typed.

Attach new source metadata as `syllabus.document` or `pattern.official.document` without rewriting the textbook catalogue. Use a new syllabus ID linked to its predecessor and a new official pattern ID with its own revision. A reviewed item includes `alignment` with curriculum version, edition, textbook source, cited pages and review date. Each coordinate must be declared in the catalogue. Official copied items also need explicit rights and matching provenance. An unchanged practice mapping can keep its question identity via `equivalent` when the independently reviewed item is stored under a new ID.

Create a private review JSON with `schemaVersion: 1`, `catalogues`, `questions`, and `decisions`. Each decision contains `from` (practice variant ID), `status` (`retained`, `revised` or `quarantined`), `reason`, and `to` (reviewed variant ID for retained or revised items). Run `node scripts/assessment-data.mjs reconcile /path/to/private-review.json` to produce the detailed comparison without changing papers or the practice bank.

## Grade 10 private language UAT

Use the existing local Owner, D1 and `http://localhost:5173` origin. The existing `PRIVATE_MATH_REVIEW=true` in `.dev.vars` isolates both private source banks. Open **Test Generator → Curriculum and imports** and select the prepared English and Urdu `*-review-*.json` files from private storage. The Mathematics import stays in its existing D1 state.

The form accepts up to 24 batches in one selection. Validate first. Each file commits atomically. If an apply stops partway, resolve the reported file, validate again and reapply. Already-applied identical records are safe to retry.

To regenerate batches, extract each supplied ZIP into private storage and use an empty output directory outside Git. The optional review file maps exact source IDs to hold reasons.

```powershell
node .\scripts\assessment-language-intake.mjs english $extractedEnglish $privateEnglishOutput $englishReviewHolds
node .\scripts\assessment-language-intake.mjs urdu $extractedUrdu $privateUrduOutput
```

The converter checks the archive manifest and answer registers, preserves every raw record and source ID in a private archive, and emits selectable reviewed rows into import batches. Urdu IDs remain exact in `languageSource.id` and linked child IDs, with normalized D1 keys. English reading MCQs stay outside board objective slots.

Before production import, obtain written reuse permission for the exact edition and content, including diagrams and downloadable papers. Produce an edition-aligned dataset using the actual rights reference and checksummed evidence. The approved contract supports Mathematics inline runs, tables and source-page-anchored PNG diagrams. The supplied Urdu archive reports different file hashes from the Academy's registered textbook and companion PDFs. Establish the exact authorized source files or document edition equivalence before preparing a production package. The English archive supplies filenames and page references and omits source-file checksums.

## Final English and Urdu bank preflight

The final integration archives need a reviewed index and normalized v1 question batches before they can be compared with an existing Owner database. Archive filenames, an extraction order, or a row index do not establish printed serial numbers. Check the Urdu package identity against the reviewed manifest because the integration filename and the Audited v2 filename may differ.

Keep the ZIPs, the reviewed indices, the prepared batches, and the database backup in private storage outside Git. Inspect the archive member list before extracting into a new private folder. Verify the archive and any supplied per-member checksums and answer registers against the trusted review materials. Record the verified ZIP SHA-256 in the corresponding reviewed index. A matching hash proves file integrity against that index. Approve its edition and reuse evidence separately.

For each subject, prepare a private JSON index with this structure:

- `subject` is `english` or `urdu`.
- `archiveSha256` is the verified SHA-256 of the exact ZIP.
- `inventory` contains one `{ "id": "...", "status": "..." }` per stable source record, including archives and holds. English statuses are `board-objective`, `board-subjective`, `reading`, `held`, `excluded`, and `reference-only`. Urdu statuses are `board`, `central-idea`, `excluded`, and `held`. Central idea is archival only for Grade 10.
- `aliases` contains reviewed `{ "from": "...", "to": "..." }` pairs using stable source IDs. The target is the eligible representative. Prefer the authentic official source when the reviewed mapping permits it. Supply the 11 approved English mappings. Keep alias, held, excluded, reference-only and central-idea bodies in the private archive.
- `batches` lists nearby normalized v1 question-only JSON files as `{ "file": "batch.json", "sha256": "..." }`. Confirm every answer against the answer register and preserve each `languageSource.id`. Enter verified printed numbers in `languageSource.locator`. Keep derived Happy Prince order separate from printed numbers. Verify the poetry pairing against the applicable authority before changing a pattern.

Stop the local server and copy the full local D1 state to a new private backup folder. Run the read-only preflight against the backup SQLite file that contains `assessment_questions`. Run each subject independently.

```powershell
git switch development/academy-pwa
git pull --ff-only origin development/academy-pwa
$private = 'C:\ByteDX-Private\FinalLanguageUAT'
$backup = Join-Path $private ('d1-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
if (Test-Path -LiteralPath $backup) { throw 'Choose a new backup directory.' }
Copy-Item -LiteralPath .\.wrangler\state -Destination $backup -Recurse -ErrorAction Stop
Get-ChildItem -LiteralPath $backup -Recurse -Filter *.sqlite
# Set this to the SQLite file in the backup that contains assessment_questions.
$database = Read-Host 'Backup SQLite file'
$englishZip = Join-Path $private 'ByteDX_English_10_QuestionBank_Final_Integration.zip'
$urduZip = Read-Host 'Verified Urdu ZIP path'
node .\scripts\assessment-language-preflight.mjs $englishZip (Join-Path $private 'english-reviewed-index.json') $database
$englishStatus = $LASTEXITCODE
node .\scripts\assessment-language-preflight.mjs $urduZip (Join-Path $private 'urdu-reviewed-index.json') $database
$urduStatus = $LASTEXITCODE
if ($englishStatus -ne 0 -or $urduStatus -ne 0) {
    throw 'Stop. Resolve both preflight reports before opening the importer.'
}
npm.cmd run dev
```

Preflight checks archive hashes, approved inventory totals, batch schemas, active IDs, language eligibility, the English serial ranges and overlapping identities. It reports additions, updates, unchanged rows, conflicts, active non-selectable rows and effective prepared counts. Exit 0 means compatible with the existing add-only importer. Exit 2 means the report needs review. Exit 1 means input or validation failed.

When both reports return exit 0, use the existing Owner account at `http://localhost:5173` and dry-run both batch sets in **Curriculum and imports**. Verify permission, confirm both reports, then apply. Revalidate and reapply the same batches to confirm an identical retry. If either subject has updates, active holds, active aliases, or identity conflicts, stop both imports. The existing importer treats changed stable IDs as conflicts. Those records need a reviewed revision-based reconciliation before any apply. Do not rename IDs, delete active rows, or bypass the Owner import endpoint.
