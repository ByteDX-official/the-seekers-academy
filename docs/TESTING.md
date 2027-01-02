# Local verification

Use Node 24 and follow the [Windows PowerShell quick start](../README.md). Run `npm ci`, `npm run setup:local`, `npm run config:check`, `npm run db:migrate:local`, `npm run typecheck`, `npm run lint` and `npm test`.

The Vitest suites exercise month-end and leap-year billing, UTC-to-Karachi dates, weighted coverage and unknown values, attachment framing, RFC 8291 decryption and RFC 8292 signature verification, invoice snapshots, due-date/settled reminder behavior and simulated push outcomes. Push tests inject a transport response at the sender boundary and make no provider network requests.

## Browser pilot and screen captures

Stop servers on port 5173, run `npm run build`, and install Chromium with `npx playwright install chromium`. Run `npm run test:e2e`. It migrates a fresh D1 state directory and uses Wrangler local with built Worker and static assets. The suite generates a temporary bootstrap token independent of the laptop's owner. It uses test-only Chromium passkeys and fictional children/guardians.

The browser pilot checks owner recovery and stale verification, persistent cookie behavior, invitations and revocation, private links/receipts/attachments, attendance corrections, homework and daily reporting, weighted progress, published test corrections, billing races, authorized public photo publication, notifications and offline recovery. It runs axe on major desktop routes and checks mobile widths at 320, 390 and 430 pixels for the gallery routes. The gallery uses 1440 px desktop and 390 px mobile.

Artifacts default to `test-results/screenshots`. The reviewed set is indexed in [Screenshots](SCREENSHOTS.md). No failure screenshot is automatically captured on a credential-entry screen.

## Owner pilot

1. On the laptop, bootstrap an owner passkey and save its recovery code offline. Restart and unlock with the passkey.
2. In a separate browser profile, activate a fictional Student and add a separately invited Parent to that phone. In another profile, verify a different family cannot read their records.
3. Record attendance, mark Approved leave on the roster, publish actual-to-the-fixture learning, verify homework and correct a physical result.
4. Generate invoices, allocate a fictional partial sibling payment, verify an advance payment and inspect the printed receipt and remaining balance.
5. In built preview, install the PWA where supported. Try a test alert, disconnect and reconnect, then confirm the Urdu and English presentation.
6. When approving staging, verify actual Android/iOS installation, native owner passkey and push, live free-tier limits and the owner backup/restore workflow using fictional data.

The [acceptance report](ACCEPTANCE_REPORT.md) records the checks actually run in Cloud.

Follow the [manual pre-deployment checklist](PRE_DEPLOYMENT_CHECKLIST.md) for shared-phone, notice targeting, migration, and native-device cases. The Playwright service-worker test executes the compiled bundle against a simulated notification and click boundary, then checks the linked route in Chromium. An independent Vitest test decrypts AES-128-GCM and verifies the VAPID signature with fixture keys. Physical Android and iPhone delivery require separate staging evidence.

See [manual device checks](DEVICE_TESTING.md) and [post-deployment screenshot comparisons](POST_DEPLOYMENT_SCREENSHOTS.md) for the later regression work. The native installation test simulates the browser prompt and checks fallback text; it does not install an app on a physical phone.
