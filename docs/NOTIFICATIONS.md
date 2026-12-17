# Notifications

An in-app notification is created before any attempt at Web Push. Account deduplication prevents multiple matching siblings from duplicating a notice. Public-to-members announcements are displayed in the general feed regardless of class tag. Targeting controls the notification audience, and promotional alerts honor the account preference. Opening or acknowledging an update is a separate signal from provider acceptance.

With Push enabled, the Worker encrypts a generic payload using RFC 8291 Web Crypto and signs VAPID authorization using RFC 8292. The lock-screen text directs the member to the authenticated update screen. Provider hosts are allowlisted, and outbound redirects are disallowed. The outbox claims up to three due jobs with a lease, retries transient errors with backoff and removes expired provider subscriptions. A scheduled run reconciles fees and reminders using the Karachi day. Paid invoices are suppressed. Provider acceptance does not assert device delivery.

On built localhost preview, use **Send test alert** to verify the in-app path. For live tests, use an approved staging origin and separate fictional database, generate separate VAPID keys, configure a valid owner contact as `VAPID_SUBJECT`, and enable `PUSH_ENABLED`. Install on supported iOS Home Screen first and use **Enable notifications** as a user gesture. Use the official configured WhatsApp link for manual contact. Changing the app origin or VAPID key requires reactivation or resubscription as applicable.


The audit exercised retry, provider expiry, obsolete announcement versions and accepted-versus-read state against an injected provider response and local relational state. The same code sends real encrypted Web Push only when configured. Fee reminders use PKT Cron dates, configured cycle offsets and an independent optional first-day-overdue rule. Revision reminders and opted-in next-day physical tests are handled by the same bounded scheduler.

## Owner review alerts

A successful guardian payment proof or leave submission creates a private Owner event, its recipient, and configured device outbox work in the same D1 batch as the submission. Event keys incorporate the persisted proof or leave ID. Repeating the same payment proof attachment or the same leave request key reuses the original submission. The Owner badge uses a count-only request every 15 seconds while the page is visible and refetches on focus.

The authenticated Owner feed shows the student's name and the proof reference or requested leave dates. Its review links open one exact Owner record. Push uses the generic academy message and opens the authenticated Updates screen. The guardian receives one in-app decision about their own request, even with push disabled. The setting for leave decisions controls push delivery to guardians. Files remain subject to their existing private access checks.

[Web Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) · [Web Push on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
