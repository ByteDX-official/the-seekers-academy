# Cloud academic intake for the 2027 examinations

The initial access investigation below documents the earlier proxy restriction. The enabled Google Drive access later supplied all three primary textbooks and both companion books. See the [2027 edition evidence](PECTAA_2027_EDITION_RELEASE.md) for the current status. All source processing, review, tests and Git work happen in Cloud Codex.

## Authorized access in this chat

The Cloud status reported restricted internet, an enforced policy, the package-manager preset, no custom host grants and default GitHub repository access. Ordinary HTTPS Git access to the Academy branch worked. Fresh PECTAA and BISE Gujranwala requests still received a proxy CONNECT 403 before the origin received a request. The environment change tool returned “The confirmation did not complete. No settings changed.” The current setup has no academic PDFs accessible in its shared file mounts.

The owner may review a domain change through the Codex environment approval card. If environment settings are available to the owner, open **Settings → Codex Cloud → Environments** in the same workspace and select this saved environment. Keep restricted internet mode and the package-manager preset. Add these exact hosts as custom egress rules when the editor permits them:

- `pectaa.edu.pk`, `www.pectaa.edu.pk`, `pectaa.punjab.gov.pk`
- `pctb.punjab.gov.pk`, `schools.punjab.gov.pk`
- `bisegrw.edu.pk`, `www.bisegrw.edu.pk`
- `pbcc.edu.pk`, `pbcc.punjab.gov.pk`

Use **Apply to this chat** where the running-chat editor offers it. This can update the current Cloud instance. Confirm the observed policy revision and retry a fresh connection before claiming access. **Save for future chats** publishes settings for later instances. It does not update this instance by itself. If the client exposes only a saved-environment editor, start a Cloud chat on the updated saved environment. An Android editor was not verified in this session. The file handoff below does not depend on that editor. Allow a download redirect host separately only after an official page identifies it and access is approved.

## Owner’s mobile handoff

If the chat composer offers file attachments, choose the original PDFs in Android’s file picker and include the official link and document identification if known. A document can be processed when the attachment is visible to the Cloud task as a readable file. No PDF was supplied for this run, so the attachment delivery path was not tested here. Do not send files that your access terms prohibit sharing.

For a larger bundle, an existing authorized private GitHub repository can be used. Share its full `OWNER/REPO`, branch or commit, and path to the PDFs. Select it in the Cloud environment **Repositories** settings or grant access through a running-chat environment change if needed. Keep the Academy repository listed. The GitHub connection must have read permission to the private repository. The Academy checkout proves access to this repository only. No additional document repository has been provided or verified. Git LFS objects need authorized LFS access, so identify files stored as LFS. Supply documents through the attachment path if the GitHub policy blocks LFS.

## Required files

All categories below target **Grade 10 / SSC Part II, Punjab, applicable to BISE Gujranwala, session 2026–27, annual examination 2027**. These are document descriptors for the requested copies. Exact publication titles, edition identifiers and individual download URLs have not been verified. A single official bundle can satisfy several entries if it clearly includes the required subjects, mediums and annexes.

| Subject and medium | Textbook PDF |
| --- | --- |
| Mathematics, English medium | Current applicable Grade 10 Mathematics English-medium edition, with colophon, contents, all chapters and exercises |
| Mathematics, Urdu medium | Current applicable Grade 10 Mathematics Urdu-medium edition, with colophon, contents, all chapters and exercises |
| English | Current applicable Grade 10 English textbook, with full contents, lesson texts, and any officially assigned grammar or composition companion |
| Urdu | Current applicable Grade 10 Urdu textbook, with full contents, prose, poetry, and any officially assigned grammar or composition companion |

| Document PDF or relevant annex | Subject and medium | Why required |
| --- | --- | --- |
| Official curriculum transition and textbook adoption notification | All four textbook entries above, plus the Grade 9/10 compulsory-subject allocation annex if issued | Confirm which edition applies, implementation timing, and any distinct formal subject arrangements |
| 2026–27 smart syllabus and latest applicable revised notification | Mathematics English and Urdu, English, Urdu | Establish the authoritative inclusion, exercise and subpart exclusions and supersession history. Include the original notice and every applicable revision or corrigendum |
| 2027 examination scheme and official pairing scheme | Mathematics English and Urdu, English, Urdu | Verify question counts, marks, pairing rules, compulsory questions and internal alternatives |
| 2027 official model paper | Mathematics English and Urdu, English, Urdu | Verify each subject’s structure and wording. Supply model status as published |
| Government-provided 2026–27 mock examination | Mathematics English and Urdu, English, Urdu | Compare intended question styles and choice rules. Supply the cover and issuing authority |
| Official 2026–27 sample assessment paper | Mathematics English and Urdu, English, Urdu | Verify sample status and compare format and content expectations |
| Applicable 2027 official marking instructions, if issued | Mathematics English and Urdu, English, Urdu | Verify marks distribution, objective key format and response expectations |

Start with the official entry points and let the Cloud review verify the specific document URLs and issuing authority. An entry-point URL is not a verified download. [PECTAA](https://pectaa.edu.pk/) · [PECTAA curriculum compliance](https://pectaa.edu.pk/curriculum-compliance/) · [Punjab School Education Department](https://schools.punjab.gov.pk/) · [BISE Gujranwala](https://www.bisegrw.edu.pk/) · [PBCC host checked](https://pbcc.edu.pk/)

If the annual exam has not occurred or a document has not been issued, leave it pending. Exclude previous-curriculum past papers from this dataset.

## Cloud processing after receipt

Copy originals to a private directory outside application Git worktrees and web roots. The following runs in Cloud Codex, without any owner-side shell work:

```sh
node scripts/assessment-intake.mjs /workspace/scratch/assessment-private private-attachment /path/to/received.pdf
node scripts/assessment-data.mjs schema > /workspace/scratch/assessment-dataset.schema.json
node scripts/assessment-data.mjs reconcile > /workspace/scratch/assessment-before.private.json
```

Intake records original SHA-256, byte size, delivery channel, page count and text availability. Each document starts with unverified applicability and unknown reuse. Extracted page text stays in the private directory. A missing text layer or damaged characters mark the page for visual inspection. Compare extracted text to rendered pages, especially Urdu, equations, tables and footnotes. For scanned pages, use local Poppler and Tesseract. OCR is a review aid and never establishes exam applicability.

The Cloud tested the Apache-licensed Tesseract Urdu language data from `tessdata_fast` tag `4.1.0`, SHA-256 `62e8250ce2a994106e313a82e26a516a39e2cf159d0ce3c5b5008387fd0d555f`. Keep language files and OCR outputs in private scratch. Visual review remains mandatory for source alignment. [Tesseract Urdu model](https://github.com/tesseract-ocr/tessdata_fast/blob/4.1.0/urd.traineddata)

For each current book, review colophon, chapters, topics and exercises page by page. Independently check authority, edition, subject, region, session, exam year, publication date, supersession and permission for each supplementary document. Record the verified references and permission evidence separately. Build versioned JSON containing only authorized content or original aligned items. Apply the reviewed data only to the isolated test instance.

Use the reconciliation command with a private review JSON to report each practice item as retained, revised, quarantined or pending. Target items must resolve to a reviewed same-subject, same-medium edition-specific question, with stable identity and page evidence. Retained items must preserve their original question, options and answer. Record a reason for every decision. Compare before and after counts by subject and medium. The practice bank stays available while reviewed generation consumes only the separate aligned candidates.

## Curriculum transition to verify

The owner reports the new curriculum starting in Grade 9 and 11 in 2025–26, and in Grade 10 and 12 in 2026–27, with revisions where applicable to Mathematics, Physics, Chemistry, Biology, English, Urdu, Islamiat Compulsory and Pakistan Studies. The owner reports that General Science, Education, Islamiat Elective and Tarjuma-tul-Quran retain existing books, and that the compulsory Islamiat course is assigned to Grade 9 while compulsory Pakistan Studies is assigned to Grade 10 without the prior split arrangements. These are review hypotheses. No student subject assignments or other live records were changed. Confirm Grade 10 applicability and the official adoption notices first.

## Later source-access update

The applied government allowlist now provides access to PECTAA and the Gujranwala Board. The remaining textbook links use `drive.google.com`. Read the [official document review and current handoff](PECTAA_2027_VERIFICATION.md) for the specific links, verified revisions and current blocker.
