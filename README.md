# The Seeker’s Academy

An installable PWA for the academy owner, guardians and students. The same-origin React application and Hono Worker use Cloudflare D1. This branch is intended for local evaluation with fictional records.

[Approved specification](The_Seekers_Academy_Codex_Master_Prompt.md) · [Acceptance report](docs/ACCEPTANCE_REPORT.md) · [Business rules](docs/BUSINESS_RULES.md)

## Local setup on Windows PowerShell

Install **Node.js 24 LTS** and Git for Windows. Run the following in PowerShell from a folder where you can write files. The pinned dependency installation requires registry access. The remaining local application setup requires no Cloudflare account.

```powershell
git clone https://github.com/ByteDX-official/the-seekers-academy.git
Set-Location .\the-seekers-academy
git switch development/academy-pwa
node --version
npm.cmd ci
npm.cmd run setup:local
npm.cmd run config:check
npm.cmd run db:migrate:local
npm.cmd run dev
```

1. Open `http://localhost:5173/setup` in Edge or Chrome on the same laptop. Use that exact origin. Open `.dev.vars` privately in your editor and copy only the value beside `OWNER_SETUP_TOKEN` to the setup form. Keep the file and token private.
2. Create the owner passkey and save the displayed recovery code offline in a secure place. Bootstrap closes once the first owner exists. Remove the `OWNER_SETUP_TOKEN` entry when finished, then restart the server. Future owner access is at `/access`, and offline recovery is at `/recover`.
3. Open **More → Academy settings → Setup wizard**. Verify public details and the official WhatsApp contact. Configure working days, holidays, session times, payment instructions, classes, batches, subjects, curricula and exam dates.
4. Open **Students**. Add a fictional student with a real-to-the-fixture joining date, class and baseline. Assign subjects and create a verified guardian with one or more linked students. Keep production details and actual student information out of this pilot.
5. Click **Invite** by a student or guardian, verify your owner passkey and copy the single-use URL or QR. Redeem each link in a separate browser profile. Open **Profile** to change language. Parents default to Urdu, and other accounts default to English.
6. Stop the server with **Ctrl+C**, then build and test the installable version.

```powershell
npm.cmd run build
npm.cmd run preview
```

Preview also uses `http://localhost:5173` and the same local D1 state. Stop the dev server before starting preview. Use the browser’s install menu or **Profile → Install the app** where supported. Activate from the installed app if it uses separate storage. Copy the unredeemed link, open **Enter invitation link** in the installed app, and paste it. On supported iPhones, use Safari **Share → Add to Home Screen** first. iOS Web Push requires a supported Home Screen web app and a user gesture.

For a local in-app notification, open **Profile → Device notifications → Send test alert**, then open **Updates**. Push is disabled by default. Device setup, separate VAPID keys and real HTTPS staging checks are covered in [Notifications](docs/NOTIFICATIONS.md). The local dev server binds only to your laptop. A phone’s `localhost` is the phone itself, and ordinary LAN HTTP is outside secure-context PWA testing.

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

Optional columns are `familyId`, `baselineOn`, `subjects` and `fee`. For structured columns, use CSV-quoted JSON. Each subject entry has `subjectId` and optional `versionId`, `baseline` or `completedUnits`. Fee fields are `anchor`, `dueWindow`, `amount`, `discount`, `start`, `paidThrough` and `opening`, with monetary amounts in paisa. Preview is read-only. Confirm up to 12 rows per commit.

## Verification commands

Stop dev and preview first. For the automated bootstrap test, use a fresh local checkout or retain the original ignored setup token. Tests provision an isolated temporary D1 database and delete it on completion.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run deploy:check
```

The last command is expected to exit non-zero with the local configuration. It checks production inputs without creating resources. Browser captures normally go to `test-results/screenshots`. The review captures are in [docs/screenshots](docs/screenshots).

### Troubleshooting

- If PowerShell policy blocks npm’s script shim, use the `npm.cmd` or `npx.cmd` commands shown above.
- If port 5173 is busy, close your local dev or preview server. `Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue` identifies the listener. Keep the browser origin, passkey and app origin aligned.
- If a preview shows an old shell, use its update prompt. For a disposable test profile, use browser DevTools → Application → Service Workers to unregister, then reload. Clearing browser storage ends the current login and requires a fresh family invite or owner passkey.
- If the UI reports a D1 setup error, stop the server, rerun local migrations from the repository root and restart. Keep the supplied placeholder UUID for all local setup.
- On a shared laptop, use separate OS or browser profiles and sign out before sharing the device.

### Backup and restore

**More → Backup** exports selected operational tables after passkey reauthentication. For a full local snapshot, including private file chunks, stop the server and save the entire D1 state in an encrypted location. The browser export omits credentials and binary file chunks. It is an operational export.

```powershell
New-Item -ItemType Directory -Force .\backups | Out-Null
npx.cmd wrangler d1 export DB --local --persist-to .wrangler/state --output .\backups\academy-local.sql
Copy-Item -Recurse .\.wrangler\state .\backups\academy-d1-state
```

For a same-version local restore, stop dev and preview. Move the current state aside and restore the known-good state folder. Verify the owner passkey and record counts after restart. Stored device sessions and activation state from the snapshot are restored too. Revoke any devices restored from an earlier snapshot when appropriate.

```powershell
Move-Item .\.wrangler\state ('.\.wrangler\state-before-restore-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
Copy-Item -Recurse .\backups\academy-d1-state .\.wrangler\state
npm.cmd run db:migrate:local
npm.cmd run dev
```

Store backup data offline with encryption and restricted access. See [Deployment](docs/DEPLOYMENT.md) for the owner’s later staging and production procedure.

### Roman Urdu quick start

PowerShell mein upar walay commands chalayen. Browser mein `http://localhost:5173/setup` kholen, `.dev.vars` se setup token dalen aur apni passkey banayen. Recovery code offline hifazat se rakhain. **Students** mein fictional talib-e-ilm aur guardian add karein. **Invite** se har shakhs ka alag link banayen aur alag browser profile mein kholen. Mobile par pehle app install karein aur phir invitation activate karein.
