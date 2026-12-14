# Manual Tasks

Work that needs your accounts, devices or money, so it can't be done from code.
Tick items off as you go. Decisions waiting on you are in [DECISIONS.md](./DECISIONS.md).

_Last updated: 14 December 2026_

## Needed before the first release build

### 1. Register the new app ID in Firebase
The app is registered as `in.vruttaant.app` in the Firebase project `vruttant-app-c9d3b`. The
backend's `FIREBASE_SERVICE_ACCOUNT_JSON` must come from that same project, or pushes fail.

- [x] Firebase console → Project settings → Add app → Android → package `in.vruttaant.app`
      (Firebase project `vruttant-app-c9d3b`)
- [x] Download the new `google-services.json` and replace `mobile_app/app/google-services.json`
- [x] Commit it (it holds no secrets)
- [ ] Firebase `vruttant-app-c9d3b` → Project settings → Service accounts → Generate new private key;
      paste the whole file into Render as `FIREBASE_SERVICE_ACCOUNT_JSON`
- [ ] Google Cloud console → APIs & Services → Credentials → restrict the Android key to `in.vruttaant.app`

### 2. Create the release signing key and add GitHub secrets
Without these, the Release workflow produces unsigned builds that can't go to the Play Store.

- [ ] Create the upload key and keep it outside the repository, with a backup:
  ```bash
  keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
  ```
- [ ] GitHub → repository Settings → Secrets and variables → Actions → add:
  - `ANDROID_KEYSTORE_BASE64`: output of `base64 -w0 upload.jks`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS` (`upload` if you used the command above)
  - `ANDROID_KEY_PASSWORD`

### 2a. Set up Sentry for crash reports (decision D6)
The app reports crashes to Sentry only when the build has a DSN. Without these secrets the
release build still works, just without crash reports.

- [ ] sentry.io → create an account (free plan) and two projects: **Node.js** `vruttaant-api`
      and **Android** `vruttaant-android`
- [ ] In each project: Settings → Security & Privacy → turn on **Prevent storing of IP addresses**
- [ ] Render → `vruttaant-api` → Environment: set `SENTRY_DSN` to the `vruttaant-api` DSN
      (Settings → Client Keys (DSN))
- [ ] GitHub → Settings → Secrets and variables → Actions → add:
  - `ANDROID_SENTRY_DSN`: the `vruttaant-android` DSN
  - `SENTRY_AUTH_TOKEN`: Sentry → Settings → Auth Tokens → Create (organization token)
  - `SENTRY_ORG`: your organization slug (in the Sentry URL)
  - `SENTRY_ANDROID_PROJECT`: `vruttaant-android`
- [ ] After the next tagged release, check the Release workflow shows no Sentry warnings

### 3. Test a release build on a real phone
Release builds now use R8 code shrinking, which can break things at runtime that the build can't catch.

- [ ] Download the APK from a CI run (PR → Checks → Mobile Checks → Artifacts) or a GitHub Release
- [ ] Install it and check: feed loads and swipes, login, bookmarks, share, language switch, push notification

### 3a. Check the Hindi and Kannada app text (Phase 2)

The app's own text (buttons, settings, messages) is now in English, Hindi and Kannada, in
`mobile_app/app/src/main/java/com/example/vruttaant/ui/theme/Localizations.kt`.
The Kannada text is new and was not written by a native speaker.

- [ ] Ask a native Kannada reader, and a Hindi reader, to go through the app in their language and note wording that sounds wrong or too formal
- [ ] Send me the corrections, or edit the `kn` / `hi` maps directly (a unit test checks every key is present)

### 3b. Try Listen on a phone

- [ ] On a phone, open a Kannada story and tap the headphones button. If it says read-aloud is not available, install the voice: Settings → System → Languages → Text-to-speech → Google → Install voice data → Kannada
- [ ] Note whether the voice is good enough in Kannada and Hindi (this answers decision D5)

### 3c. Close the CodeQL alert for the crawler (one click)

CodeQL reports "server-side request forgery" where the crawler fetches a source URL
(`backend/src/services/publicFetch.js`). Fetching admin-entered source URLs is the crawler's
job. The code now only reaches public internet addresses (checked at connection time and on
every redirect), the ingest endpoint is admin-only, and `robots.txt` is respected. CodeQL cannot
see those checks, so the alert stays open until someone dismisses it.

- [ ] GitHub → Security → Code scanning → the "Server-side request forgery" alert in `publicFetch.js`
  → Dismiss → "Won't fix", with the note: *Admin-only source URLs; public addresses enforced in the
  connection lookup and on each redirect (publicFetch.js).*

## Needed for the hosted backend

### 4. Set up Render from the blueprint
`render.yaml` defines one free web service, `vruttaant-api`, which also runs the scheduled jobs.
Syncing it creates a **new** service; the existing `vruttaant-app.onrender.com` is not changed.

- [ ] Render → Blueprints → sync `render.yaml`
- [ ] On `vruttaant-api`, enter the secrets: `MONGODB_URI`, `REDIS_URL`, `JWT_ACCESS_SECRET`,
      `JWT_REFRESH_SECRET`, `LLM_API_KEY`, `SENTRY_DSN`, `CORS_ALLOWED_ORIGINS`,
      `FIREBASE_SERVICE_ACCOUNT_JSON`, and `GOOGLE_OAUTH_CLIENT_ID` / `APPLE_SERVICE_ID` if social login is used
- [ ] Free plan for now (decision D4): the blueprint creates only `vruttaant-api`, which also runs
      the scheduled jobs. The paid worker is ready in `render.yaml` (commented) for later
- [ ] Check `https://<new-service>.onrender.com/ready` returns 200
- [ ] Once the new service works, delete the old `vruttaant-app` service

### 5. Domain for the API
The production app build points at `https://api.vruttaant.app` (`mobile_app/env/production.json`).

- [ ] Confirm you own `vruttaant.app` (or tell me the domain to use instead)
- [ ] Add `api.vruttaant.app` as a custom domain on `vruttaant-api` in Render and create the DNS record it asks for

### 6. Daily digest (optional, when you want it on)
- [ ] Get SMTP credentials (e.g. from your email provider) and set `EMAIL_HOST`, `EMAIL_PORT`,
      `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` on `vruttaant-api` (or on the worker, once there is one)
- [ ] Set `ENABLE_DAILY_DIGEST=true` on the same service

### 7. Crawler information page
The backend now identifies itself to news sites as `VruttaantBot/1.0 (+https://vruttaant.app/bot)`.
Publishers check that URL to see who is crawling them and how to opt out.

- [ ] Publish a short page at `https://vruttaant.app/bot`: what Vruttaant is, that it reads public
      feeds, respects `robots.txt` (user agent token `VruttaantBot`), links back to every article,
      and a contact email for publishers
- [ ] Or tell me another URL to use and I'll change `CRAWLER_USER_AGENT`

## Needed before public launch (Phase 3)

### 8. Get the legal pages reviewed and filled in

The backend now serves draft pages at `/privacy`, `/terms` and `/account-deletion` (source in
`backend/public/legal/`). They describe what the app really does, but they are not legal advice.

- [x] Answer decision D7 (who publishes the app, contact emails)
- [x] Replace the [square bracket] placeholders in the three files (only the lawyer's section in the terms is left)
- [ ] Have a lawyer review them against the DPDP Act 2023 and the DPDP Rules, and complete the
      liability section of the terms
- [ ] Remove the yellow "Draft for legal review" box from each page
- [ ] Check `contact.vruttaant@gmail.com` regularly: the pages name it for privacy, grievances,
      account deletion, publishers and support. Grievances need a reply within 7 days

If you change the policy text later, bump `PRIVACY_POLICY_VERSION` on the server and in
`NetworkModels.kt` together (a test checks they match); readers are then asked to accept again.

### 9. Play Console: account, data safety and account deletion

- [ ] Google Play Console developer account (one-time fee) and enrol in Play App Signing
- [ ] Data safety form: copy the answers from [PLAY_DATA_SAFETY.md](./PLAY_DATA_SAFETY.md)
- [ ] App content → Data deletion: give `https://<your API domain>/account-deletion`
- [ ] Privacy policy URL: `https://<your API domain>/privacy`
- [ ] Content rating questionnaire (News app)
- [ ] News apps declaration (Policy → App content → News apps), if Play asks for it

### 10. Try the privacy features on a phone

- [ ] Settings → Privacy: turn "Personalise with my reading activity" off and on
- [ ] Download my data: the file should save and open as JSON
- [ ] Delete account with a test account: the app signs out and the account can't sign in again

### 11. Sharing and notifications (Phase 4)

- [ ] On Render, set `PUBLIC_BASE_URL` to your public API address, so shared links and previews
      use it
- [ ] Share a story from the app to WhatsApp and check the preview shows the title and summary
- [ ] On an Android 13+ phone: allow notifications when asked, sign in, then send a test from the
      admin notification endpoint and check it arrives with the app open and closed
- [ ] Open `https://<your API domain>/read` in a phone browser and switch languages

## Later
- [ ] Managed MongoDB (Atlas) on a paid tier with backups, and managed Redis
