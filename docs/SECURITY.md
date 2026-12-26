# Security and privacy

The owner bootstraps with a random server-side token plus a verified WebAuthn registration. The single-owner constraint protects against concurrent setup. An offline recovery code is shown once, kept as a digest and replaced on use. Recovery revokes old owner devices and replaces the owner passkey. Sensitive invitations, device revocations, ledger reversals and exports require fresh owner verification.

Invitations have 256-bit random tokens. The role, account and expiry are server-bound. A request atomically creates the device and consumes the unexpired invite. Activation fragments are removed from browser history before submission. An installed app can accept a pasted invitation URL for the same origin.

Opaque device sessions are stored as digests. Production uses a host-only HttpOnly, Secure, SameSite Strict cookie. Localhost omits Secure. Parent/student sessions roll after activity with 90 days of idle time and a 365-day maximum. Owner limits are seven idle days and 30 absolute days. Renewal is opportunistic once roughly a day has elapsed. A lost phone, browser storage reset or expired session requires a new invite or owner passkey. Sign out and owner revocation invalidate device-linked push subscriptions.

Permissions are enforced in the Worker rather than through route visibility. Changing a guardian’s links immediately changes scoped reads. Browser mutations must match the configured origin. Rate limits use digest-keyed fixed windows. JSON body and file sizes are bounded. Untrusted text is escaped by React, approved links use HTTPS, and private files download under a restrictive CSP. API responses use private/no-store. The browser caches only the static shell, with no persistent student snapshot.

Limitations and staging verification are tracked in [Acceptance](ACCEPTANCE_REPORT.md). For backups, use encrypted offline storage with restricted access. Never share the local debug server, secrets file or test databases.


The audit distinguishes ordinary attachment purpose from a public achievement photo. Photo uploads must be owner-created, re-encoded WebP without metadata chunks, and linked to an identifiable published achievement with an explicit consent attestation. This public route uses the achievement ID and applies a fresh publication and consent check on each read. Private proof, report and announcement attachments never resolve through it. Ordinary container validation rejects malformed formats and bounds image dimensions. Download containment and validation do not constitute malware scanning or PDF sanitization.
A database-batch precondition rejects publication or syllabus writes when the checked diary/source revision or progress version changes concurrently.

The last active guardian link revokes the account's existing device sessions and unused invitations in the same D1 batch. Retaining a second authorized child preserves access to that child only. The SPA clears and refetches in-memory session data on cross-tab sign-out changes and rechecks the account periodically while active.

## Shared installations and private notifications

A shared installation uses a digested, HttpOnly device token and existing exact profile sessions. Only a valid Owner-issued invitation can add an account to that installation. The private application API compares the request scope with the server's selected session. Tab changes clear the in-memory cache and selected child. Profile removal revokes its device session. Whole-installation revocation also invalidates the installation token and removes the push subscription.

The push payload is limited to Academy branding, a privacy-safe category summary and an opaque notification ID. The Worker checks the recipient against current authorization before choosing a profile and a safe relative destination. Private message attachments require an entitled recipient. Historical payment proof files are excluded from the custom composer.

## Activation retry and lifecycle

The browser verifies the authoritative scope after activation so a blocked cookie cannot appear to succeed. A retry can recover from an interrupted response in the original tab using the same invitation and high-entropy in-memory attempt, for at most five minutes and within the invitation expiry. The database retains a digest and linked IDs. Neither the attempt nor the invitation is persisted by the browser. The server rejects replays outside that exact attempt and scope, or after account or device revocation. The Owner can cancel unused links without touching existing sessions.

Permanent deletion is available only for unused student records with no retained dependencies. It requires a recent Owner passkey verification and the exact student reference. The operation retains the family, account tombstone and audit, and revokes unused invitations atomically. Other students and guardian accounts remain separate.

## Installation support data

Installation diagnostics are generated in the browser from an allowlisted set of public asset and platform checks. The shared report omits URLs containing invitation material, cookies, user records and browser storage. The Android launcher limits incoming destinations to the Academy HTTPS origin and approved App Link paths. The academy release key stays with the Owner. Association is served only with an actual staged release. Notification readiness is bound to the already-authenticated device session and visible through Owner-only management routes. Origin and active-profile checks protect registration and consent changes on shared phones.
