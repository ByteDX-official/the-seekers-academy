# The Seeker’s Academy

An installable PWA for the academy owner, guardians and students. The same-origin React application and Hono Worker use Cloudflare D1. Use fictional records for local evaluation. The existing production service is updated separately by the Owner.

[Approved specification](The_Seekers_Academy_Codex_Master_Prompt.md) · [Acceptance report](docs/ACCEPTANCE_REPORT.md) · [Compliance matrix](docs/COMPLIANCE_MATRIX.md) · [Screenshots](docs/SCREENSHOTS.md) · [Business rules](docs/BUSINESS_RULES.md)

## Local setup on Windows PowerShell

Install **Node.js 24 LTS** and Git for Windows. In a new PowerShell window, run these commands from a folder where you can write files. GitHub access is needed to download the branch, and npm registry access is needed for dependency installation. Local setup uses emulated Cloudflare D1 and requires no Cloudflare login or production secrets.

```powershell
git clone --branch development/academy-pwa --single-branch https://github.com/ByteDX-official/the-seekers-academy.git
Set-Location .\the-seekers-academy
git status --short --branch
git log -1 --oneline
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run setup:local
npm.cmd run config:check
npm.cmd run db:migrate:local
npm.cmd run dev
```

### Update an existing checkout

Stop the running dev or preview process with **Ctrl+C**. Run these commands in your existing checkout. They back up local D1 before applying reviewed migrations through 0010. Use the same checkout and the same `http://localhost:5173` origin to retain your passkey, session and records. The upgrade uses your existing `.dev.vars` and VAPID keys. Keep the backup in an encrypted location.

```powershell
$academyBackup = Join-Path (Get-Location) ('backups\before-0010-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
if (Test-Path -LiteralPath .\.wrangler\state -PathType Container) {
    New-Item -ItemType Directory -Force $academyBackup -ErrorAction Stop | Out-Null
    Copy-Item -LiteralPath .\.wrangler\state -Destination (Join-Path $academyBackup 'd1-state') -Recurse -ErrorAction Stop
}
git fetch origin development/academy-pwa
if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the development branch.' }
git switch development/academy-pwa
if ($LASTEXITCODE -ne 0) { throw 'Switch to the development branch before upgrading.' }
git merge --ff-only FETCH_HEAD
if ($LASTEXITCODE -ne 0) { throw 'Fast-forward failed. Preserve your local changes before continuing.' }
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
npm.cmd run config:check
if ($LASTEXITCODE -ne 0) { throw 'Local configuration check failed.' }
npm.cmd run db:migrate:local
if ($LASTEXITCODE -ne 0) { throw 'The local migration failed. Keep the backup and inspect the error.' }
npm.cmd run dev
```

Open `http://localhost:5173/portal` for an already activated Owner account. If its regular session has expired, sign in with the existing Owner passkey at `http://localhost:5173/access`. A first-time checkout of this branch in an existing clone can use `git switch -c development/academy-pwa FETCH_HEAD` after fetching. Use the fresh setup procedure only for a checkout without local configuration and an activated Owner.

### First launch

1. Open `http://localhost:5173/setup` in Edge or Chrome on the same laptop. Use that exact origin. Open `.dev.vars` privately in your editor and copy only the value beside `OWNER_SETUP_TOKEN` to the setup form. Keep the file and token private.
2. Create the owner passkey and save the displayed recovery code offline in a secure place. Bootstrap closes once the first owner exists. Remove the `OWNER_SETUP_TOKEN` entry when finished, then restart the server. Future owner access is at `/access`, and offline recovery is at `/recover`.
3. Open **More → Academy settings → Setup wizard**. Verify public details and the official WhatsApp contact. Configure working days, holidays, session times, payment instructions, classes, batches, subjects, curricula and exam dates.
4. Open **Students → Add student**. Choose the study mode, select or create a family, and enter a parent name and optional contact number. Record what is known about joining history, current coverage and fees. You can link a verified parent already associated with the family. Use fictional records during review.
5. Use **Activate Parent App** or **Activate Student App**, verify your Owner passkey and copy each single-use invitation. Redeem the first link in a separate browser profile. In the family portal, open **Profiles on this phone → Add a profile** and enter another invitation to test a shared phone. Use **Profile** to change the Parent or Student language. Use **More → Academy settings → Language** for the Owner. Parents default to Urdu. Other accounts default to English.
6. Stop the server with **Ctrl+C**, then build and test the installable version.

```powershell
npm.cmd run build
npm.cmd run preview
```

Preview also uses `http://localhost:5173` and the same local D1 state. Stop the dev server before starting preview. Use **Install Academy App** when your browser offers a prompt, or open **Installation help** for its browser-specific steps. Activate from the installed app if it uses separate storage. Copy the unredeemed link, open **Enter invitation link** in the installed app, and paste it. On supported iPhones, use Safari **Share → Add to Home Screen** first. iOS Web Push requires a supported Home Screen web app and a user gesture.

For a local in-app notification, open **Profile → Device notifications → Send test alert**, then open **Updates**. Push is disabled by default. Device setup, separate VAPID keys and real HTTPS staging checks are covered in [Notifications](docs/NOTIFICATIONS.md). The local dev server binds only to your laptop. A phone’s `localhost` is the phone itself, and ordinary LAN HTTP is outside secure-context PWA testing.

The Parent home shows announcements, a child selector where applicable, attendance, the applicable daily learning or school diary card, tests, and the fee balance and receipts. Parents arrange payment and leave through the official WhatsApp contact or by phone. The Owner independently verifies transfers before using **Fees → Record verified payment**. Use **Attendance** for one-tap marking and **School Diary** for Completed, Partially completed or No diary assigned. Use **Send notification** for a private audience-specific message. The Owner can still review older proof and leave records.

Use the [manual acceptance checklist](docs/PRE_DEPLOYMENT_CHECKLIST.md) for a complete laptop review, including language and family isolation.

### Installation and notifications

Open **Installation diagnostics** when an Android browser offers no installation option. Share its copied report with the Academy. The report includes the manifest, icon and service worker checks plus the build and browser version. For a verified Android release, use **Download Android APK** from the Academy itself. An owner can build and sign the optional fallback using the [PowerShell Android guide](docs/PRODUCTION_ANDROID_RELEASE.md). The browser remains available throughout.

After activation and when reopening a portal, the app checks notification permission. **Enable notifications** opens the permission dialog from a tap, then waits for the Academy server to confirm registration. Use **Not now** to dismiss the suggestion. Profile or Owner Settings can enable it later. A shared phone keeps permission for each authorized profile separately.

## Production update

Use the [existing-production PowerShell runbook](docs/PRODUCTION_ANDROID_RELEASE.md) to build or reuse the signed APK, verify the approved assets and deploy to the existing Worker after approval. This update adds no migration. It uses a separate worktree to preserve local production settings. The [device checklist](docs/DEVICE_TESTING.md) covers activation, installed sessions and Web Push.

### Optional fictional demo

After owner setup, run this from a second PowerShell window in the checkout.

```powershell
npm.cmd run db:seed:demo
```

Refresh the owner dashboard. Example accounts include Amina Awan (student), Hira Awan and Bilal Awan (distinct guardians with linked siblings), and Areeba Khan (a separate family). Create a separate invitation for each account. The fixture is local-only and refuses to mix with non-demo student rows. Demo row IDs and business records are fictional. The original academy and Code Minor posters contain owner-supplied public business branding.

### CSV import

In **Students → Import CSV**, use ISO dates and the exact class IDs displayed under **Academy settings → Class catalogue**.

```csv
name,reference,familyName,classId,joinedOn
Example Learner,EXAMPLE-01,Example Household,grade-10,2026-12-01
```

Optional columns are `familyId`, `baselineOn`, `subjects`, `baselineTests`, `status` and `fee`. For structured columns, use CSV-quoted JSON. Each subject entry has `subjectId` and optional `versionId`, `baseline` or `completedUnits`. Use `baselineTests` only for verified existing results. Each entry carries `subjectId`, `topic`, `day`, `total`, `marks` and optional `remarks`. Fee fields are `anchor`, `dueWindow`, `amount`, `discount`, `start`, `paidThrough` and `opening`, with monetary amounts in paisa. Preview is read-only. Confirm up to 12 rows per commit.

For a student with an approximate history, leave `joinedOn` blank and add `joiningPrecision` and `joiningValue`. Use `exact` with `YYYY-MM-DD`, `month` with `YYYY-MM`, `year` with `YYYY`, or `unknown` with an empty value. All historical dates may be blank for an unknown history. `effectiveSince` optionally sets an independently documented operational start date. It defaults to the known exact joining date or today's Pakistan business date. It governs enrollments, allowable attendance dates and the earliest fee start. Approximate and unknown histories display their recorded precision and have no calculated duration. For current syllabus coverage, use today's date and leave unknown percentages blank. Use `0` for a verified zero.

```csv
name,reference,familyName,classId,joiningPrecision,joiningValue,effectiveSince
Example Learner,EXAMPLE-02,Example Household,grade-10,month,2023-07,
```

## Verification commands

Stop dev and preview first. The browser tests provision a temporary D1 database and generate a separate one-time fixture token. They work after the owner setup token has been removed from your local configuration. They delete the isolated state on completion.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run deploy:check
```

The last command is expected to exit non-zero with the local configuration. It checks production inputs without creating resources. Browser captures normally go to `test-results/screenshots`. The committed review captures are linked in the [screenshot index](docs/SCREENSHOTS.md).

### Troubleshooting

- If PowerShell policy blocks npm’s script shim, use the `npm.cmd` or `npx.cmd` commands shown above.
- If port 5173 is busy, close your local dev or preview server. `Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue` identifies the listener. Keep the browser origin, passkey and app origin aligned.
- If a preview shows an old shell, use its update prompt. For a disposable test profile, use browser DevTools → Application → Service Workers to unregister, then reload. Clearing browser storage ends the current login and requires a fresh family invite or owner passkey.
- If the UI reports a D1 setup error, stop the server, rerun local migrations from the repository root and restart. Keep the supplied placeholder UUID for all local setup.
- Keep Owner access in a separate OS or browser profile. For family devices, anyone with access to a phone can open the Parent and Student profiles authorized on that phone. Remove an individual profile when access is no longer appropriate.

### Backup and restore

**More → Backup** exports selected operational tables after passkey reauthentication. For a full local snapshot, including private file chunks, stop the server and save the entire D1 state in an encrypted location. The browser export omits credentials and binary file chunks. It is an operational export.

```powershell
$academyBackup = Join-Path (Get-Location) ('backups\academy-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force $academyBackup | Out-Null
npx.cmd wrangler d1 export DB --local --output (Join-Path $academyBackup 'academy-local.sql')
if ($LASTEXITCODE -ne 0) { throw 'The local D1 export failed.' }
Copy-Item -LiteralPath .\.wrangler\state -Destination (Join-Path $academyBackup 'd1-state') -Recurse
```

For a same-version local restore, stop dev and preview. Move the current state aside and restore the known-good state folder. Verify the owner passkey and record counts after restart. Stored device sessions and activation state from the snapshot are restored too. Revoke any devices restored from an earlier snapshot when appropriate.

```powershell
$academyBackup = Read-Host 'Enter the path to the verified academy backup folder'
if (-not (Test-Path -LiteralPath (Join-Path $academyBackup 'd1-state') -PathType Container)) {
    throw 'The selected backup folder does not contain d1-state.'
}
New-Item -ItemType Directory -Force .\.wrangler | Out-Null
if (Test-Path -LiteralPath .\.wrangler\state) {
    Move-Item -LiteralPath .\.wrangler\state -Destination ('.\.wrangler\state-before-restore-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
}
Copy-Item -LiteralPath (Join-Path $academyBackup 'd1-state') -Destination .\.wrangler\state -Recurse
npm.cmd run db:migrate:local
npm.cmd run dev
```

Store backup data offline with encryption and restricted access. See [Deployment](docs/DEPLOYMENT.md) for the owner’s later staging and production procedure.

### Roman Urdu quick start

PowerShell mein upar walay commands chalayen. Browser mein `http://localhost:5173/setup` kholen, `.dev.vars` se setup token dalen aur apni passkey banayen. Recovery code offline hifazat se rakhain. **Students** mein fictional talib-e-ilm aur guardian add karein. **Invite** se har shakhs ka alag link banayen aur alag browser profile mein kholen. Mobile par pehle app install karein aur phir invitation activate karein.

## Assessment Engine

The Owner portal includes **Academics → Test Generator**. The Grade 10 catalogues use the current PECTAA editions and notice 1266 for 2026–27. Mathematics defaults to English medium and supports the verified 75-mark board pattern. English and Urdu provide original 75-mark practice, chapter reviews, and writing and grammar questions. See the [Owner guide](docs/assessment/OWNER_GUIDE.md), [edition evidence and coverage](docs/assessment/PECTAA_2027_EDITION_RELEASE.md), and [local verification and release instructions](docs/assessment/DEPLOYMENT_GUIDE.md).

Use the [Cloud intake checklist](docs/assessment/CLOUD_ACADEMIC_INTAKE.md) for future academic revisions. All source processing stays in the Cloud workspace.
