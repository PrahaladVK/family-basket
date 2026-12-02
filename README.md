# Family Basket

A shared family grocery list for **iPhone and Android**, free to run forever.

- One list (or several) shared by the whole family, live, and working offline
- Invite people with a **QR code**; the admin can remove people or reset the code
- Items sorted into aisle sections automatically, in English or any Indian script
- **Notifications:** someone added items, someone is going shopping or finished, and reminders you can set for anyone in the family
- **23 display languages** (English + all 22 scheduled Indian languages), including right-to-left Urdu, Kashmiri and Sindhi
- **Item translation:** press and hold (or hover) to see an item in your chosen language
- **Download / import** as spreadsheet (.csv), full backup (.json), or plain text

**To set it up, see [SETUP.md](SETUP.md).**

## How it's built

| Folder | What |
|---|---|
| `src/` | The app: an installable web app (PWA), plain JavaScript + Vite |
| `src/i18n/` | One file per language; `notify.js` holds notification text |
| `worker/` | Cloudflare Worker: push notifications (Web Push), reminders (cron), translation (Workers AI) |
| `firestore.rules` | Who can read and write what |
| `tests/` | Security rules, push encryption, translations and item sorting tests (`npm test`) |

## Security

- **Firestore security rules** ([`firestore.rules`](firestore.rules)): only signed-in members of a family can read or change its lists. Joining needs the family's current invite code, only the owner can rename the family or reset the code, and every field is type- and size-checked.
- **Rules are tested**: [`tests/rules.test.mjs`](tests/rules.test.mjs) runs against the Firestore emulator and checks that outsiders, non-members and non-owners are refused.
- **Firebase Authentication** for sign-in; the app's Firebase config is served by Firebase Hosting rather than stored in the code.
- **Encrypted push notifications**: the Worker signs requests with VAPID and encrypts each message (Web Push, aes128gcm), so the push service can't read them.
- **Locked-down Worker**: it only accepts requests from the app's own domains (CORS allowlist), and private keys stay out of the repository.
