# Local reviewed imports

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
