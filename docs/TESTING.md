# Local verification

Use Node 24, run `npm ci`, `npm run setup:local` and `npm run db:migrate:local`. TypeScript checks the client and Worker. ESLint checks TypeScript and JavaScript. Vitest covers calendar boundaries, weighted coverage, attachment signatures and independently verified Web Push encryption and VAPID.

Run `npm run build`, install Chromium with `npx playwright install chromium`, stop running port-5173 servers, then run `npm run test:e2e`. The browser starts the built preview against an independent D1 store. It uses Chromium’s virtual WebAuthn authenticator. The fixture includes two independent family scopes, multiple authorized guardians and sibling accounts. The test runs axe on portal home screens and captures full-page desktop and mobile images. Navigate to [README](../README.md) for exact Windows commands.

## Owner pilot

1. Verify setup, passkey and recovery-code storage on the laptop’s actual browser.
2. Create different student and guardian invitations. Confirm scope and use a second guardian and siblings to verify the child picker.
3. Record attendance, approve leave, publish a real-to-the-fixture learning report and check a physical assessment.
4. Reconcile fee invoices, allocate a fictional partial payment across siblings, download the receipt and verify the exact balance.
5. Use the built preview to install the PWA and try reconnect, logout, the in-app test alert and Urdu layout.
6. Approve a staging environment only if those local workflows meet the owner’s expectations. Use fictional data there to verify physical Android and iOS install/push and Cloudflare’s free-tier operating margins.
