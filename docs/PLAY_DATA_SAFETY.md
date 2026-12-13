# Play Console: Data safety answers

Answers for **Play Console → App content → Data safety**, based on what the app and backend do
as of the Phase 3 pull request. If a later change adds an SDK or collects something new,
update this file and the form together. Decision D6 (crash reporting) changes these answers.

_Last checked against the code: 13 December 2026_

## Overview questions

| Question | Answer | Why |
|---|---|---|
| Does your app collect or share any of the required user data types? | **Yes** | Accounts, preferences, reading activity, push tokens |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | The release build allows HTTPS only (Phase 0) |
| Do you provide a way for users to request that their data is deleted? | **Yes** | In the app (Settings → Privacy → Delete account) and on the web at `/account-deletion` |
| Account creation methods | Username and password; OAuth (Google, Apple) | Reading works without an account |
| Delete account URL | `https://<your API domain>/account-deletion` | Served by the backend |

## Data types

"Shared" in Play's sense means passed to a third party for its own use. Processors acting for
you (hosting, database, Firebase Cloud Messaging, the AI service) are not sharing, so every row
below is **collected, not shared**.

| Play category → data type | Collected | Optional? | Purposes | Notes |
|---|---|---|---|---|
| Personal info → Email address | Yes | Optional (only with an account) | Account management | Stored with a password hash or a Google / Apple sign-in ID |
| Personal info → User IDs | Yes | Optional | Account management | Account ID; Google / Apple subject IDs |
| Location → Approximate location | Yes | Optional | App functionality, Personalisation | Only the home state and district the reader picks; the app has no location permission and never reads GPS |
| App activity → App interactions | Yes | Required while reading; linked to the account only with personalisation on | Analytics, Personalisation | Story opened, time on story, share, translate, bookmark |
| App activity → Other user-generated content | Yes | Optional | App functionality | Bookmarks, followed and hidden sources |
| App info and performance → Crash logs | **No** | — | — | Until decision D6; then **Yes**, Analytics |
| App info and performance → Diagnostics | No | — | — | Request logs on the server hold no device data |
| Device or other IDs | Yes | Optional (only for signed-in readers) | App functionality | Firebase Cloud Messaging push token, platform, app version and the phone's maker and model name |

**Not collected:** name, phone number, address, precise location, contacts, photos, files,
messages, health, financial info, web browsing history, installed apps, audio. "Listen" uses the
phone's own text-to-speech; nothing is sent to the server for it.

## Processing questions for each collected type

- **Is this data processed ephemerally?** No.
- **Is collection required or optional?** As in the "Optional?" column above.
- **Ephemeral / encrypted / deletable:** encrypted in transit; deleted with the account.

## Things to double-check when filling the form

1. Firebase Cloud Messaging's own data collection: see Google's published guidance for Firebase
   SDKs ("Data disclosure for Firebase") and match it. With only Messaging in use, that is
   the Firebase installation ID and push token, covered by "Device or other IDs" above.
2. If you add Crashlytics or Sentry (D6), add **Crash logs** and **Diagnostics** with purpose
   **Analytics**.
3. If you add ads or a third-party analytics SDK later, the "shared" answers change.
