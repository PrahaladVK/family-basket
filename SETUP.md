# Family Basket: setup guide

A shared grocery list for your family that works on **iPhone and Android** and is **free forever**:

| Part | Service | Cost |
|---|---|---|
| Sign-in, the shared lists, hosting the app | Firebase "Spark" plan | Free, no card, no time limit |
| Phone notifications, reminders, item translation | Cloudflare Workers free plan | Free, no card, no time limit |

If a free daily limit is ever reached, that feature pauses until the next day. Nothing is ever charged. A family of 5 households uses roughly 1% of the limits.

Setup takes about 20 minutes, once. Every command below is run in a terminal opened in this folder (`D:\Projects\family-basket`).

---

## 1. Create the Firebase project (5 min)

1. Go to <https://console.firebase.google.com> and sign in with your Google account.
2. **Create a project** → name it, for example `family-basket` → you can turn off Google Analytics → **Create**.
3. In the left menu, open **Build → Authentication → Get started**, then enable:
   - **Google**: pick your email as the support email → Save
   - **Email/Password**: turn on the first switch → Save
4. Open **Build → Firestore Database → Create database**:
   - Location: **asia-south1 (Mumbai)** (closest to India)
   - Start in **production mode** (the app's own security rules are uploaded in step 4)
5. Open **Project settings** (gear icon) → **Your apps** → the **Web `</>`** button → name it `Family Basket` → **Register app**. You don't need to copy anything from this screen.

## 2. Connect this folder to Firebase (2 min)

```bash
npx firebase login
```

```bash
npx firebase use --add
```

Pick the project you just made, and type `default` when asked for an alias.

## 3. Set up notifications and translation (5 min)

1. Create a free account at <https://dash.cloudflare.com/sign-up>. No card is needed.
2. In the Cloudflare dashboard, open **Workers & Pages** once. This sets up your free `workers.dev` address.
3. Log in from this folder:

```bash
npx wrangler login
```

4. Run the setup, using your own email address. Apple and Google require a contact address for notifications:

```bash
npm run setup:push -- you@example.com
```

When it says **✓ Notification server is live**, you're done with this step.

## 4. Put the app online (2 min)

```bash
npm run deploy
```

Your app is now at **https://YOUR-PROJECT-ID.web.app**. This is the link your family will use.

---

## 5. Start using it

**You (the admin):** open the link → sign in → **Create family list** → the invite QR code appears.

**Everyone else:** point their **phone camera** at your QR code → tap the link → sign in → **Join family**.

**Install it like a normal app** (needed on iPhone for notifications):

- **iPhone:** open the link in **Safari** → tap **Share** → **Add to Home Screen** → **Add**. Open *Basket* from the home screen and sign in again.
- **Android:** open the link in **Chrome** → tap **Install** (or ⋮ menu → **Install app**).

Then tap the bell banner, or **⋯ → Notifications → Turn on**.

### Things to know

- **Languages:** ⋯ → **Language** (23 options). It only changes the app's buttons and messages; items stay as typed.
- **Item translation:** ⋯ → **Translate items into** → pick a language. Then **press and hold** any item (or hover with a mouse on a computer) to see it in that language. Each person chooses their own.
- **Several items at once:** type `milk, eggs, bread`.
- **Offline:** works without internet; changes sync when you're back online.
- **Backups / moving the list:** ⋯ → **Download or import**. The spreadsheet (.csv) opens in Excel or Google Sheets; the full backup (.json) can be imported into a new account. Plain text lists (e.g. copied from Google Keep) can be imported too.
- **Removing someone:** 👥 → **Remove** next to their name. To stop an old QR code from working: 👥 → **Make a new invite code**.

---

## Updating the app later

After changing the code:

```bash
npm run deploy
```

After changing anything in `worker/`:

```bash
npm run deploy:push
```

## Testing on this computer (optional)

Runs everything locally with fake data, no internet accounts needed:

```bash
npm run emulators
```

```bash
npm run worker:dev
```

```bash
npm run dev:emu
```

Then open <http://localhost:5173>. Locally, translations show as `[ta] Milk` instead of the real text. Run all automated tests with:

```bash
npm test
```

## Troubleshooting

| Problem | Fix |
|---|---|
| Google sign-in does nothing on iPhone | Use the app from the **Home Screen**, and open it at `…web.app`, not another address. Email sign-in always works as a backup. |
| No notifications on iPhone | iOS 16.4 or newer is needed, and the app must be opened from the Home Screen. Check **Settings → Notifications → Basket**. |
| "Today's free limit is used up" | Nothing is lost. Changes are saved on the phone and sync the next day. |
| An invite link says "expired" | The admin made a new invite code. Ask for the new QR code. |
| Translation unavailable | The free AI allowance for the day is used up (rare). It works again the next day. |

### About the translations

English, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, Urdu, Assamese and Nepali are written for everyday use. **Konkani, Maithili, Sanskrit, Sindhi, Kashmiri, Dogri, Bodo, Santali and Manipuri are best-effort translations.** If someone in your family speaks one of these, ask them to check the words in `src/i18n/<code>.js`. Any missing or wrong phrase falls back to English.
