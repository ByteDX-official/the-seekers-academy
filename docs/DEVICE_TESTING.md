# Manual phone and installation checks

Use fictional accounts on an approved HTTPS staging origin. A phone needs a real origin and a browser with service-worker support. Browser emulation covers the application instructions and mocked prompt states.

| Device or case | What to verify |
| --- | --- |
| Chrome on Android | Open a complete invitation from the system browser. Confirm the account opens and survives an app restart. Use **Install Academy App** if Chrome offers a prompt. Otherwise open Chrome’s menu and look for **Install app** or **Add to Home screen**. Test declining and reopening help. |
| Samsung Internet | Confirm that the browser-specific guide is shown. Check **Menu → Add page to → Home screen** on the installed version available to you. If the browser declines, continue using it normally. |
| iPhone Safari | Open **Share → Add to Home Screen**. Open the icon and check whether the original browser session is available. If that iOS version separates storage, install first before using an unredeemed invitation in the installed app, or ask the Owner for a fresh invitation specifically for it. |
| Older or unsupported browser | Check whether the public and family app open. If Owner passkeys are unavailable, verify the capability message. Test a phone with a screen lock and access to its existing passkey. |
| WhatsApp and embedded browsers | Open an invitation, copy it or use **Open in browser** from the chat menu, and paste the full link in Chrome or Safari if necessary. Verify a link without its fragment shows the invitation-entry flow instead of creating a session. |
| Broken connection | Begin an activation with a fictional link, interrupt the response, and retry in the same tab within five minutes. Check that the same account and device are recovered. A link already used in another tab correctly requests the original browser or a replacement invitation. |
| Expired invitation | Confirm that the diagnostic remains non-sensitive. Ask the Owner to create a new invitation or cancel earlier unused links. Existing activated siblings and the already-authorized browser should keep working. |
| Shared phone and updates | Authorize distinct Parent and Student profiles, switch between them in two tabs, and confirm revoked profiles cannot reopen private records. Accept a waiting app update without clearing storage. |
| Installed app notifications | On real Android and iOS, explicitly enable push in Profile. Check safe text, tapping to an authorized profile, and the OS badge where supported. Test denial and confirm in-app updates still work. |
| Accessibility and display | Check 320 px equivalent or a small phone, 200% browser or system text scaling where available, a keyboard, and the bottom safe area. Check Urdu RTL and Roman Urdu LTR, including long student names and syllabus subjects. |

If activation is blocked, report the displayed diagnostic code, approximate time, OS version, browser/version, and whether the link opened from a chat. Share those details privately with the Academy. Invitation links, cookies and passkey or recovery values are private.
