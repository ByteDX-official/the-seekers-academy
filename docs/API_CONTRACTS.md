# HTTP API

All routes use the app origin. Mutations use `Origin` and JSON unless the route accepts binary file input. Protected requests use the opaque device cookie. A failed lookup returns `{"error":{"code":404,"message":"Student record unavailable"}}`. An invalid input returns 422, a conflict 409, missing authentication 401, forbidden access 403 and rate limits 429. The API always returns private/no-store headers. Where a list returns `next`, pass its opaque value as `before` to request another page.

| Routes | Methods and authorized caller | Contract |
| --- | --- | --- |
| `/api/auth/session` | GET, any | `{user,needsSetup}`; current role, language and display name only |
| `/api/auth/bootstrap/options`, `/api/auth/bootstrap` | POST, pre-owner setup token | `{secret,name}` → registration challenge; then add `challengeId,credential` → owner device and recovery code |
| `/api/auth/owner/options`, `/api/auth/owner` | POST, owner passkey | `{reauth:false}` → challenge; add `challengeId,credential` to sign in. Use `reauth:true` with an owner session to refresh sensitive access. |
| `/api/auth/recovery/options`, `/api/auth/recovery` | POST, owner recovery code | `{secret}` then `{secret,challengeId,credential}` → replacement passkey and recovery code |
| `/api/auth/activate` | POST, role-bound invite | `{token,label}` → `{ok:true}` and device cookie |
| `/api/auth/logout`, `/api/auth/preferences` | POST logout, PATCH preferences | Logout revokes the current device. Preferences accept `en`, `ur` or `ur-Latn`, for example `{language:"ur-Latn",promotional:false}`. |
| `/api/owner/overview`, `/api/owner/settings`, `/api/owner/catalogue` | GET overview, GET/PUT settings, POST catalogue; owner | Today’s work, settings and reference data; catalogue kind discriminates class, batch, subject, version, unit, exam, holiday and private plan |
| `/api/owner/students`, `/api/owner/students/import` | GET/POST students, POST import; owner | Accepts `joiningHistory`, for example `{precision:"month",value:"2022-11"}`, and optional `effectiveSince`. Legacy `joinedOn` remains valid for exact history. Import `{rows,commit:false}` previews validated data. |
| `/api/owner/students/:id`, plus `/promote`, `/subjects`, `/status` | GET detail, POST promote/subjects, PATCH status; owner | Enrollment history, class and subject assignments, status and fee plan |
| `/api/owner/guardians`, `/api/owner/guardians/:id/links` | POST guardian, PUT links; owner | `{name,students,verified:true}` or full replacement link set |
| `/api/owner/devices`, `/api/owner/devices/:id/revoke`, `/api/owner/invites`, `/api/owner/invites/:id/revoke` | GET devices/invites list; POST changes, fresh owner verification | Device registry and single-use link; invitation takes `{userId,hours}`, returns `{id,expiresAt,link}` |
| `/api/owner/attendance`, `/api/owner/leave`, `/api/owner/leave/:id` | GET/POST attendance, GET leave, POST decision; owner | Individual attendance accepts `expectedVersion` and returns the authoritative row. Use 0 for unmarked. A stale version returns 409. Bulk requires explicit confirmation. `GET /api/owner/leave?request=id` opens one request. Decisions are `approved` or `rejected`. |
| `/api/owner/fees/proofs/:id` | GET; owner | One exact proof with current state, submitting guardian and the family's open invoices for verification. |
| `/api/owner/guardians/:id/students` | POST; owner | `{studentId,verified:true}` adds an authorized link while preserving the guardian's existing links. |
| `/api/owner/academics`, `/api/owner/diary`, `/api/owner/diary/:kind/:id` | GET desk, POST draft, DELETE draft; owner | Date-specific desk; draft kind activity or homework, selected IDs and optional attachment |
| `/api/owner/diary-templates` | POST; owner | Save a reusable private diary template with activity types and draft text |
| `/api/owner/homework/:id/check`, `/api/owner/daily-close` | POST; owner | Check `{studentId,status,remarks}`; close `{day,students,confirmed:true}` |
| `/api/owner/revision-reminders` | POST; owner | Schedule an explicitly selected learner’s reminder with `{studentId,day,title}`. |
| `/api/owner/progress/:student`, `/api/owner/progress` | GET enrolled progress, POST update; owner | `{assignments,mode,percent,phase,completed,correct,baseline,revision}` |
| `/api/owner/tests`, `/api/owner/tests/:id`, `/api/owner/tests/:id/result`, `/api/owner/tests/:id/publish` | POST schedule, GET details, PUT draft result, POST publication; owner | Date, subject, total and selected students; publish confirmed verified results |
| `/api/owner/fees`, `/api/owner/fees/plans/:student`, `/api/owner/fees/reconcile` | GET invoices, PUT plan, POST reconcile; owner | Filter invoice status; integer paisa, anchor and dates; reconcile `{months,studentId?,after?}` → `{ok,next}` |
| `/api/owner/fees/payments`, `/api/owner/fees/payments/:id/reverse`, `/api/owner/fees/proofs/:id/reject` | POST; owner, fresh verification for reversal | Payment uses client idempotency key, family, amount, confirmed allocations or oldest-first, method/date and verified reference; reverse with reason |
| `/api/parent/children`, `/api/student/children`, role-specific `/children/:id` | GET; same role, linked child or own record | Child chooser and scoped attendance, coverage, daily reports and tests; parent-only fee summary. Use `attendanceBefore`, `testBefore` and `before` for the corresponding independent histories |
| `/api/parent/fees/:student`, `/api/parent/leave`, `/api/parent/proofs` | GET fees, GET/POST leave, POST proof; linked guardian | Leave accepts `{studentId,from,to,reason,requestKey}`. Proof accepts `{studentId,attachmentId,reference}`. A valid retry returns the original ID. An Owner alert is in the same transaction. |
| `/api/receipts/:id` | GET; owner or linked guardian | `{rows,total}`; guardian totals include authorized allocations |
| `/api/owner/notices`, `/api/owner/notices/preview` | GET/POST notices, POST preview; owner | Draft/published/archived notices with optional vetted HTTPS link, file, pin and target classes; preview returns accounts/devices |
| `/api/announcements`, `/api/announcements/:id/read` | GET feed, POST acknowledge; signed in | Shared published materials; acknowledgment binds current version |
| `/api/notifications`, `/api/notifications/unread`, `/api/notifications/:id/read` | GET feed or count, POST read; signed in | Account-private feed and cursor. Owner review events require the Owner role and their own recipient row. Unauthorized reads return 404. |
| `/api/push/config`, `/api/push/subscription`, `/api/push/test` | GET config, PUT/DELETE subscription, POST test; signed in | Effective enablement/public key, browser subscription DTO, test feed event |
| `/api/files`, `/api/files/:id` | POST owner/guardian; GET by attachment ACL | Binary body with `Content-Type` and optional URL-encoded `X-File-Name`. Owner-only `X-File-Purpose: achievement_photo` requires sanitized WebP; returns `{id,name}`. Authorized response is a download. |
| `/api/public/achievements/:id/photo` | GET; public while currently published with consent | Serves a dedicated re-encoded WebP with private/no-store headers; returns 404 for revoked, unpublished or unknown photos |
| `/api/public/profile`, `/api/public/inquiries` | GET profile, POST inquiry; public | Approved classes, courses, achievements and contact; inquiry `{courseId,name,contact,message,consent:true}` |
| `/api/owner/marketing`, `/api/owner/marketing/inquiries/:id/close` | GET marketing, POST course/achievement/promotion or close; owner | Course, achievement or promotion DTO; private inquiries |
| `/api/owner/audit`, `/api/owner/backup-tables`, `/api/owner/backup` | GET; owner with fresh verification for exports | Audit cursor; export table allowlist and `?table=...&after=...` row cursor |

Published community materials can be opened by all signed-in users. Private attachments require a matching report, proof, guardian payment setting or owner scope. Public inquiries and the owner audit are excluded from public profile responses.

## Shared profiles, school diary and custom messages

- `GET /api/auth/session` supplies the active account and its current scope. `GET /api/auth/profiles`, `POST /api/auth/profiles/select` and `DELETE /api/auth/profiles/:id` enumerate, select and remove profiles belonging to the current installation.
- On a shared installation, private requests present the active scope via `X-Academy-Profile`. The Worker compares it to its own authenticated active session. An outdated scope returns 409. Shared attachment links include the same scope in their site-local URL. An installation cookie and explicit recipient authorization control access.
- `POST /api/notifications/open` accepts an opaque notification ID. An authorized recipient on the current installation may open the linked destination. Missing or unauthorized items return 404.
- `GET /api/owner/school-diary` presents the eligible roster. `PUT /api/owner/school-diary/:id` saves a versioned entry. `PATCH /api/owner/students/:id/study` updates the mode or Student portal access. Parent and Student learner responses expose the relevant study mode and authorized diary data.
- `GET /api/owner/messages` returns composer options and recent history. `POST /api/owner/messages/preview` counts recipients. `POST /api/owner/messages` uses its client-generated request ID and body fingerprint, and stores recipients with the message atomically.
- The historical Owner proof and leave endpoints still serve past records. New `POST /api/parent/proofs` and `POST /api/parent/leave` requests return 403. Owners record verified payments through `POST /api/owner/fees/payments`.

## Master subjects, lifecycle and activation diagnostics

- `GET/POST /api/owner/master-subjects` lists reusable subjects, class assignments and unresolved mappings or creates a normalized name. `PATCH /api/owner/master-subjects/:id` renames, archives or restores a master identity.
- `PUT /api/owner/classes/:id/subjects` replaces the class defaults using `{masters:[masterId]}`. Existing curriculum and student subject rows survive removal from defaults. `POST /api/owner/classes/:id/subjects/:master` enables optional student-specific selection and returns the class-specific ID. `POST /api/owner/subjects/:id/resolve` maps the original class subject with `{master:masterId}`.
- `GET /api/owner/students?status=active|inactive|archived|all` defaults to active. `PATCH /api/owner/students/:id/status` accepts `{status,effectiveOn?,reason?}` and restores billing prospectively. `DELETE /api/owner/students/:id` requires recent passkey verification and `{reference}`, and rejects linked or historical data with 409.
- Attendance uses explicit marks or confirmed bulk marking. Old live check-in and check-out input returns 422 with an actionable message. Historical timestamps remain readable.
- `POST /api/auth/activate` accepts an optional random client attempt identifier and returns `{ok,scope}`. Safe diagnostics are exposed as `error.diagnostic`. A retry requires the exact invitation and original attempt. `POST /api/owner/invites` supports `replace:true` to cancel earlier unused links without revoking prior sessions.

`DELETE /api/owner/classes/:id/subjects/:master` retires an optional or default class assignment for new enrollments. The class subject ID and all academic references remain intact.

## Installability and device notification readiness

- `GET /api/public/android-release` returns `{ release: null }` until a production APK is staged. A published response includes version, SHA-256, size and the fixed Academy download path. `GET /.well-known/assetlinks.json` returns the Android association for the staged signer. Both the association and `/downloads/academy.apk` return a JSON 404 without a staged release.
- `GET /api/push/config` returns browser registration support, the VAPID public key when configured, readiness for the current profile, whether explicit profile consent is needed, and the endpoint digest for an already-associated subscription.
- `PUT /api/push/readiness` reports `default`, `granted`, `denied`, `unsupported` or `unknown` for the authenticated device session. All profile writes use the existing shared-device scope check.
- `PUT /api/push/subscription` keeps its standard Web Push payload. The optional `manual` field defaults to true for existing clients. Automatic repair sends false. A provider-invalidated endpoint returns HTTP 409 with diagnostic `PUSH-EXPIRED`. `DELETE /api/push/subscription` opts out the active profile and preserves the shared subscription for any other consenting profile.

## Web and native release versions

The public web-release endpoint reports the Worker build revision. The Android release endpoint returns a null release until the signed APK is available. A published direct release includes package ID, version name and code, minimum version code, channel, publish date, byte size, SHA-256, signer fingerprint, fixed download path, notes, availability, verification and policy. The wrapper determines its own installed version locally. Owner Settings can read the release metadata.

## Owner assessment API

Owner session, central same-origin policy and no-store headers apply to all endpoints under `/api/owner/assessment/`. The input schema is versioned by `shared/assessment/schema.ts`. Catalogue enumerates Academy classes/subjects and available reviewed resources. Questions use catalogue, medium, optional type/chapter/text and offset. Generate takes metadata, selection, optional reviewed pattern ID and current draft revision. Papers list and show saved versions; edit, finalize and duplicate produce snapshots. Schedule links a finalized paper to an existing physical test and result roster. Import validates or applies a versioned dataset. See [Assessment architecture](assessment/ARCHITECTURE.md) and the [import contract](assessment/IMPORT_GUIDE.md).
