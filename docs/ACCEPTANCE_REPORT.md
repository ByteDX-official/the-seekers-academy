# Local acceptance report

**Outcome:** All three portals passed the automated local pilot against Cloudflare D1 emulation. Ready for owner laptop evaluation. Physical-device and live Cloudflare acceptance remain open.

## Environment and results

| Check | Observed result |
| --- | --- |
| Environment | Codex Cloud Linux, Node 24.22.3, npm 11.19.1 and Chromium 156.0.8078.79 |
| Clean dependency install | `npm ci` passed in a clean temporary directory using the lockfile |
| Credentials and database | `setup:local`, `config:check` and five Wrangler D1 migrations and the loopback dev smoke test passed with an ignored local config and placeholder UUID |
| Static and unit checks | TypeScript and ESLint passed. Six Vitest tests passed. |
| Built PWA | Vite and Workbox built the same-origin preview. Browser verified manifest start URL, offline navigation, session recovery and private-data exclusion while offline. |
| Browser pilot | One Playwright workflow passed in 26.0 seconds. It used an independent temporary D1 database and a virtual owner authenticator. |
| Automated accessibility | Axe returned zero violations against the configured WCAG 2 A/AA and WCAG 2.1 AA tags on the owner, parent and student home screens. This scan covers the tested screens only. |
| Narrow layout and RTL | The student page had no horizontal overflow at 320 px. Portal screenshots cover 390 px mobile and 1440 px desktop, including the parent in Urdu RTL. |
| Performance | Warm local Chromium navigation to the academy profile took 84 ms, LCP was about 460 ms and observed layout shift was 0.0011. The navigation entry showed zero transferred bytes for its document. These are local measurements with a warm cache. |
| Bundle sizes | Entry JavaScript was 424.55 kB minified and 136.43 kB gzip. The optional 3D entry was 933.55 kB minified before compression and excluded from the shell precache. The chart also loads as a separate chunk. |
| Configuration safety | Production preflight rejected the local placeholder configuration as expected. Cloudflare account access and production credentials were unnecessary. |

## Verified workflow evidence

- The browser created the first owner passkey and received a recovery code. The Worker rejected a second bootstrap. The test exercised persistent family sessions, fragment removal, expired and replayed links, concurrent redemption, rate limiting, lost-device revocation, hostile-origin rejection and sign-out.
- Two separate fictional family scopes and two distinct guardians linked to siblings verified server-side child permissions. Cross-family record, attachment and receipt URLs failed. Direct student requests to guardian fees and owner invitations were denied.
- The pilot recorded attendance, corrected an absence, reviewed leave, drafted and published daily learning, repeated an identical publication and preserved coverage at 100% in exam preparation. It checked explicit zero marks against absence. CSV preview, duplicate rejection, commit and promotion preserved enrollment history.
- The emulated Cron handler generated due fee reminders. The fee workflow reconciled invoices, recorded an idempotent partial payment spanning siblings, reversed it and separately verified a transfer proof. The owner could fetch the proof and an unrelated guardian could not. D1 read back a 1 MiB attachment byte for byte and rejected oversized or wrongly labelled content.
- The general announcement feed and class-targeted account alerts behaved separately. Matching siblings yielded one account alert. In-app test notification worked with outbound push disabled. Unit tests independently decrypted the sender payload and verified its VAPID signature.
- The browser opened the public academy profile and a fictional owner-configured Code Minor course. It submitted a fictional inquiry and verified the consent validation on an identifiable achievement.

## Remaining acceptance and limitations

| Priority | Item |
| --- | --- |
| Before deployment | Owner laptop acceptance and approved HTTPS staging. Exercise a physical Android and iPhone, native PWA installation, real Web Push subscription and delivery, and the installed-browser activation handoff. |
| Before deployment | Measure Worker CPU, subrequests and D1 limits under the real free-tier runtime, including concurrent attachment quota pressure and multi-student publication. Local D1 confirmed attachment integrity and size enforcement. Live push retry timing, provider acceptance and production cron behavior remain unverified. |
| Before deployment | Exercise the offline owner recovery procedure from a second physical device and rehearse full database restore with an encrypted snapshot. The browser verified bootstrap recovery-code generation. |
| Local depth | The setup wizard uses the same saved settings and enrolment screens as day-to-day administration. Some owner administration screens and error strings use English fallback. Owner lesson remarks, announcements and other free-form content retain their entered language. |
| Local depth | Browser assertions cover the main journeys and selected screens. A full keyboard-only walkthrough, physical-device performance, INP and a full per-screen accessibility audit remain open. Windows PowerShell steps are documented and were not executed on Windows. |
| Initial-cohort limits | Several operational views bound their lists to a recent set of records. Very large roster use and complete extended-history pagination across all modules require a separate scale pass. |

Receipt PDF uses browser print and was not manually verified for Urdu shaping. Trusted public links are owner-vetted. Access remains local for this delivery. No Cloudflare deployment, billing change, production resource or real student record was used.

## Screenshots

| Portal | Desktop | Mobile |
| --- | --- | --- |
| Owner | [Dashboard](screenshots/owner-desktop.png) | [Dashboard](screenshots/owner-mobile.png) |
| Parent | [English](screenshots/parent-desktop.png) · [Urdu](screenshots/parent-urdu-desktop.png) | [English](screenshots/parent-mobile.png) · [Urdu](screenshots/parent-urdu-mobile.png) |
| Student | [Home](screenshots/student-desktop.png) | [Home](screenshots/student-mobile.png) |
| Public | [Academy](screenshots/public-desktop.png) · [Code Minor](screenshots/code-minor-desktop.png) | |

Start locally at `http://localhost:5173/setup` with the [Windows PowerShell instructions](../README.md).
