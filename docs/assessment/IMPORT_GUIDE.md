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

## Final private language release

Use the final English and Urdu integration ZIPs. The Urdu release gate checks 580 primary records and 480 selectable records before deduplication. The other 100 records use reviewed archival classifications, including any central-idea records. Review source permissions and final archive integrity before authorizing local application.

The ZIP adapter uses the existing subject-prefixed Gemini JSON layout. It expects one master manifest and a manifest-listed `English_10_Integration_Review_Safe.json` or `Urdu_10_Integration_Review.json`. The review supplies `inventory` (stable source ID and audited status), `aliases` (approved source-to-representative mappings), and optional `locators` and `archivalCollections`. The English gate requires 1,203 unique IDs, 57 held records, 11 approved alias mappings, and 929 prepared records after alias filtering. The command stops if the actual ZIP uses a different layout, lacks a reviewed mapping, or fails manifest, answer, inventory, or eligibility checks. The archive producer should supply that review file. Avoid inferring printed numbering or constructing an inventory manually.

Preparation emits `reviewed-index.json`, v1 question-only batches, `private-archive.json`, `private-intake-report.json`, and `language-reconciliation.json`. The verified index binds the ZIP and batches by SHA-256. Keep all outputs and backups outside Git. Preflight checks the bundle against those batches and computes the exact revision and retirement counts against a read-only backup. The Owner dry run rechecks the live local bank before authorizing any writes.

From the existing checkout, stop the server with Ctrl+C and run the following. Use Node 24.

```powershell
$banks = 'D:\Academy-QuestionBanks'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path $banks "d1-backup-$stamp"
$english = Join-Path $banks "english-prepared-$stamp"
$urdu = Join-Path $banks "urdu-prepared-$stamp"
if (Test-Path -LiteralPath $backup) { throw 'Choose a new backup directory.' }
Copy-Item -LiteralPath .\.wrangler\state -Destination $backup -Recurse -ErrorAction Stop

git switch development/academy-pwa
if ($LASTEXITCODE -ne 0) { throw 'Branch switch failed.' }
git pull --ff-only origin development/academy-pwa
if ($LASTEXITCODE -ne 0) { throw 'Fast-forward failed.' }

$englishZip = Join-Path $banks 'ByteDX_English_10_QuestionBank_Final_Integration.zip'
$urduZip = Join-Path $banks 'ByteDX_Urdu_10_QuestionBank_Final_Integration.zip'
node .\scripts\assessment-language-intake.mjs english $englishZip $english --final
if ($LASTEXITCODE -ne 0) { throw 'English archive preparation stopped.' }
node .\scripts\assessment-language-intake.mjs urdu $urduZip $urdu --final
if ($LASTEXITCODE -ne 0) { throw 'Urdu archive preparation stopped.' }

Get-ChildItem -LiteralPath $backup -Recurse -Filter '*.sqlite'
$database = Read-Host 'Backup SQLite file containing assessment_questions'
node .\scripts\assessment-language-preflight.mjs $englishZip (Join-Path $english 'reviewed-index.json') $database
if ($LASTEXITCODE -ne 0) { throw 'English preflight needs review.' }
node .\scripts\assessment-language-preflight.mjs $urduZip (Join-Path $urdu 'reviewed-index.json') $database
if ($LASTEXITCODE -ne 0) { throw 'Urdu preflight needs review.' }

npm.cmd run dev
```

Use the existing Owner account at `http://localhost:5173` with local private review enabled by `PRIVATE_MATH_REVIEW=true` in `.dev.vars`. Leave existing configuration and credentials in place. In **Curriculum and imports → Final language bank reconciliation**, select each prepared `language-reconciliation.json` and click **Dry-run language reconciliation**. Review both reports, including the retired IDs, before applying either subject. Resolve all conflicts first. Apply each approved bundle using **Apply reviewed language reconciliation** and verify the passkey. The approval lasts 15 minutes and is bound to the Owner session, bundle and bank snapshot. If it expires or the bank changes, dry-run again.

Each subject applies in one transaction. A correction creates a new revision under the existing ID. Holds, excluded, duplicate aliases and retired rows become inactive while retaining their historical rows. The existing paper snapshots stay readable. Dry-run the same bundle again to confirm zero additions, updates and retirements. Use the ordinary **Apply reviewed import** only for the existing add-only workflow.
