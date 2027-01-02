# Notifications

An in-app notification is created before any attempt at Web Push. Account deduplication prevents multiple matching siblings from duplicating a notice. Public-to-members announcements are displayed in the general feed regardless of class tag. Targeting controls the notification audience, and promotional alerts honor the account preference. Opening or acknowledging an update is a separate signal from provider acceptance.

With Push enabled, the Worker encrypts a generic payload using RFC 8291 Web Crypto and signs VAPID authorization using RFC 8292. The lock-screen text directs the member to the authenticated update screen. Provider hosts are allowlisted, and outbound redirects are disallowed. The outbox claims up to three due jobs with a lease, retries transient errors with backoff and removes expired provider subscriptions. A scheduled run reconciles fees and reminders using the Karachi day. Paid invoices are suppressed. Provider acceptance does not assert device delivery.

On built localhost preview, use **Send test alert** to verify the in-app path. For live tests, use an approved staging origin and separate fictional database, generate separate VAPID keys, configure a valid owner contact as `VAPID_SUBJECT`, and enable `PUSH_ENABLED`. Install on supported iOS Home Screen first and use **Enable notifications** as a user gesture. Use the official configured WhatsApp link for manual contact. Changing the app origin or VAPID key requires reactivation or resubscription as applicable.


The audit exercised retry, provider expiry, obsolete announcement versions and accepted-versus-read state against an injected provider response and local relational state. The same code sends real encrypted Web Push only when configured. Fee reminders use PKT Cron dates, configured cycle offsets and an independent optional first-day-overdue rule. Revision reminders and opted-in next-day physical tests are handled by the same bounded scheduler.

## Shared devices and private messages

Profiles on the same installation share one subscription. Each account enables or disables delivery independently. The outbox queues one job per notification and subscription, and checks that at least one current eligible profile still has delivery enabled before sending. Removing one authorized profile keeps the other profiles and their subscription available. Revoking the entire installation invalidates its credentials and deletes its subscription.

The service worker renders the Academy name and a fixed, privacy-safe summary appropriate to the event. The payload omits student names, marks, payment amounts, and the Owner’s custom text. It includes an opaque reference that opens an authenticated resolver and chooses an eligible profile on the current installation. The in-app notification shows the authorized details and available translated variant. If no eligible profile remains, the app opens a safe unavailable screen. A private message can link to a published announcement or an approved file without publishing the message itself.

The manifest uses the Academy’s 192 px, 512 px and maskable icons. iOS uses the Apple touch icon. The service worker uses the full-color Academy icon and a transparent Academy monochrome badge. Where supported, the installed app mirrors the active profile’s unread count. The OS has final control over status-bar and lock-screen presentation and the delivery schedule. Denied permissions, expired subscriptions, and intermittent connectivity leave the in-app feed available after sign-in and reconnection.

The Owner records verified payments and authorized leave directly. Old proof and leave entries remain reviewable, and historical decisions still issue the corresponding family update. Collection and leave submission from the Parent app were retired in this release.

[Web Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) · [Web Push on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

## Onboarding and readiness

On portal open, focus and reconnect, the app checks the browser permission and tries to restore a previously granted, eligible subscription. A direct tap requests permission when needed. On shared devices, each new profile must agree separately. An existing profile can later disable push from its settings without removing the other profiles' access. In-app notifications are available in every permission state.

Owner roster and device statuses report recent browser permission plus the presence of an authorized server subscription. A status becomes unknown after 30 days without a check or after session expiry. Permission checks are written only when the state changes or the last check is at least six hours old. A provider 404 or 410 invalidates that endpoint and retains only its digest for seven days so an eligible active client can renew. Configured endpoint keys and lock-screen content follow the existing push rules. Readiness confirms registration only.
