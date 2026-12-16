# Security and privacy

The owner bootstraps with a random server-side token plus a verified WebAuthn registration. The single-owner constraint protects against concurrent setup. An offline recovery code is shown once, kept as a digest and replaced on use. Recovery revokes old owner devices and replaces the owner passkey. Sensitive invitations, device revocations, ledger reversals and exports require fresh owner verification.

Invitations have 256-bit random tokens. The role, account and expiry are server-bound. A request atomically creates the device and consumes the unexpired invite. Activation fragments are removed from browser history before submission. An installed app can accept a pasted invitation URL for the same origin.

Opaque device sessions are stored as digests. Production uses a host-only HttpOnly, Secure, SameSite Strict cookie. Localhost omits Secure. Parent/student sessions roll after activity with 90 days of idle time and a 365-day maximum. Owner limits are seven idle days and 30 absolute days. Renewal is opportunistic once roughly a day has elapsed. A lost phone, browser storage reset or expired session requires a new invite or owner passkey. Sign out and owner revocation invalidate device-linked push subscriptions.

Permissions are enforced in the Worker rather than through route visibility. Changing a guardian’s links immediately changes scoped reads. Browser mutations must match the configured origin. Rate limits use digest-keyed fixed windows. JSON body and file sizes are bounded. Untrusted text is escaped by React, approved links use HTTPS, and private files download under a restrictive CSP. API responses use private/no-store. The browser caches only the static shell, with no persistent student snapshot.

Limitations and staging verification are tracked in [Acceptance](ACCEPTANCE_REPORT.md). For backups, use encrypted offline storage with restricted access. Never share the local debug server, secrets file or test databases.
