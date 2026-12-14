# Open Decisions

Each decision has its own section. Open decisions are raised with you in conversation;
answers are recorded here with the date. Until a decision is answered, work continues on
its **interim default**, chosen so nothing has to be thrown away whichever option is picked.

Manual work for you is in [MANUAL_TASKS.md](./MANUAL_TASKS.md).

_Last updated: 14 December 2026_

| ID | Decision | Status | Blocks |
|---|---|---|---|
| D1 | Content sourcing strategy | **Decided**: feeds + links | — |
| D2 | Translation provider | **Decided**: existing AI model | — |
| D3 | Launch languages | **Decided**: English, Hindi, Kannada | — |
| D4 | Hosting budget and Render plan | **Decided**: free for now | — |
| D5 | Voice for audio summaries | **Open**: interim on-device voice | Nothing; changes the Listen button's voice only |
| D6 | Crash reporting tool | **Decided**: Sentry | — |
| D7 | Legal entity and contacts on the policy pages | **Decided**: Sachin Joshi, as an individual | — |

---

## D1. Content sourcing strategy

**Question:** Where does Vruttaant's news come from?

| Option | What it means | Trade-off |
|---|---|---|
| **A. Feeds and links only** | RSS / news sitemaps; respect `robots.txt`; short AI summary in our own words; credit and link to the original | Lowest legal risk, free, works now. We don't control what publishers put in feeds. |
| **B. A + publisher partnerships** | Same, plus licensing agreements with selected publishers for fuller content and images | Best content quality. Needs outreach and possibly fees. |
| **C. In-house editorial team** | Your own writers produce the summaries (as Inshorts does) | Highest quality and control. Ongoing staff cost. |

**Recommendation:** A now, adding B once the app has readers to show publishers.

**Interim default:** A. Feed-first ingestion, `robots.txt` respected, attribution and link-out
on every card, publisher images shown by link only (not re-hosted).

**Your answer:** **Decided 13 Dec 2026: A, feeds and links only.** Feed-first ingestion, `robots.txt` respected, our own short summary, attribution and link-out on every card, publisher images by link only. Revisit partnerships (B) once there are readers.

---

## D2. Translation provider

**Question:** What replaces the unofficial `translate.googleapis.com` endpoint the backend uses today?

| Option | Cost | Trade-off |
|---|---|---|
| **A. The AI model already used for summaries** | Per article, via your existing `LLM_API_KEY` | No new account; good quality for Indian languages; summary and translation can be one call |
| **B. Google Cloud Translation API** | Low per-character fee | Reliable and fast; needs a Google Cloud billing account |
| **C. Self-hosted IndicTrans2 (AI4Bharat)** | No per-use fee; GPU server cost | Strong for Indian languages; you run and maintain a GPU server |

**Recommendation:** A. The code will keep the provider swappable, so moving to B or C later is a configuration change.

**Interim default:** A, with translations cached so each article is translated once per language.

**Your answer:** **Decided 13 Dec 2026: A, the existing AI model** (`LLM_API_KEY`), behind a swappable provider interface, with translations cached per article and language.

---

## D3. Launch languages

**Question:** Which languages ship in the first public release?

The backend already has sources for 11 languages (en, hi, bn, mr, te, ta, gu, ur, kn, or, ml),
but the app's own screens exist only in English and Hindi. Each launch language needs app
translations, font checks, and enough good sources to fill a feed.

| Option | Languages |
|---|---|
| **A. Focused (recommended)** | English, Hindi, Marathi + one southern language (you pick: Tamil, Telugu, Kannada or Malayalam) |
| **B. Broad** | All 11 at launch |
| **C. Custom** | Your own list |

**Recommendation:** A. Fewer languages done well beat many done thinly.

**Interim default:** Build the translation system so any language can be added, and keep all
11 working in the backend. App screen translations come after you decide.

**Your answer:** **Decided 13 Dec 2026: English, Hindi and Kannada** at launch. Other backend languages stay working but are not polished for launch; more can be added later.

---

## D4. Hosting budget and Render plan

**Question:** What can you spend each month on hosting and AI while building toward launch?

The background worker (news sync, trends, digest) needs a paid Render plan. Free web services
sleep when idle, so on the free plan jobs only run while someone is using the API.

| Option | Setup | Trade-off |
|---|---|---|
| **A. Free for now** | One free web service with `RUN_JOBS_IN_WEB=true` | Nothing to pay; news only refreshes while the service is awake |
| **B. Small paid** | Paid web service + paid worker on Render | Reliable news refresh, no cold starts; small fixed monthly cost |
| **C. Set a monthly cap** | Tell me a number; I'll size hosting, AI summaries and translation to fit | Most predictable |

**Recommendation:** A until real testers use the app, then B.

**Interim default:** Code supports both; nothing is deployed or paid for by Claude.

**Your answer:** **Decided 13 Dec 2026: A, free for now.** One free Render web service with `RUN_JOBS_IN_WEB=true`; no paid worker yet. Move to B when real testers use the app.

---

## D5. Voice for audio summaries

**Question:** Which voice should read stories aloud?

The Listen button (Phase 2) uses the phone's own text-to-speech voice for the story's language. It costs nothing and sends nothing to a server. Most Android phones with Google's speech services have English (India), Hindi and Kannada voices, but quality varies, and a phone may first need to download the voice data.

| Option | Setup | Trade-off |
|---|---|---|
| **A. Phone voice (current)** | Nothing more | Free and private; voice quality depends on the phone |
| **B. Cloud voice, generated once per story** | A text-to-speech service (e.g. Google Cloud Text-to-Speech or Bhashini) creates an audio file per story; the app plays it | Better, consistent voices; pay per character, plus storage for the audio files |

**Recommendation:** A for launch. Revisit B if testers say the phone voice is poor in Kannada or Hindi.

**Interim default:** A. The app only needs a different player for B; the rest stays.

**Your answer:** _(open)_

---

## D6. Crash reporting tool

**Question:** Which service should collect crash reports from the Android app?

Today a crash on a tester's phone is invisible unless they tell you. Crash reports also change the Play data safety form, because they are data collected from the device.

| Option | Setup | Trade-off |
|---|---|---|
| **A. Firebase Crashlytics** | Uses the Firebase project the app already has for notifications; one Gradle plugin | Free, no new account; data goes to Google |
| **B. Sentry** | A Sentry account; the backend is already wired for it (`SENTRY_DSN`), so the same account covers both | Free tier with monthly limits; app and server errors in one place |
| **C. None for now** | Nothing | Rely on Play Console's built-in crash list (Android vitals), which is less detailed and slower |

**Recommendation:** B, if you are willing to create a Sentry account: the backend already reports errors to Sentry once `SENTRY_DSN` is set, so one account covers the server and the app. Otherwise A, which needs no new account.

**Your answer:** **Decided 14 Dec 2026: B, Sentry.** The Android app reports crashes and ANRs to Sentry in release builds when a DSN is set at build time (CI secret `ANDROID_SENTRY_DSN`); no personal data, screenshots or tracing. The Release workflow uploads the R8 mapping so stack traces are readable. Setup is manual task 2a; the data safety answers now list Crash logs and Diagnostics.

---

## D7. Legal entity and contacts on the policy pages

**Question:** Who publishes Vruttaant, and which contacts go on the privacy policy, terms and Play listing?

The draft pages at `/privacy`, `/terms` and `/account-deletion` have placeholders in [square brackets]: the legal name and address, the privacy, grievance, publisher and support email addresses, the Grievance Officer's name, how many days you take to reply, server log retention, and the city for court jurisdiction. The DPDP Act requires a named contact for grievances.

**Options:** publish as an individual, or as a company (sole proprietorship, LLP or private limited). This is a legal and tax choice, so it is yours, ideally with a lawyer or accountant.

**Recommendation:** Use one shared mailbox (for example `privacy@` your domain) for privacy, grievances and deletion requests until volume grows.

**Interim default:** placeholders stay; the pages are marked "Draft for legal review" and should not be linked from the Play listing until filled in.

**Your answer:** **Decided 14 Dec 2026: an individual, Sachin Joshi** (Bengaluru, Karnataka, India; only the city is published, to keep the home address private). One contact, `contact.vruttaant@gmail.com`, for privacy, grievances, account deletion, publishers and support; Sachin Joshi is the Grievance Officer. Replies within 7 days, server logs kept 15 days, courts at Bengaluru. The pages stay marked "Draft for legal review" until a lawyer has read them (manual task 8). Publishing as an individual means a personal Play developer account, which must run a closed test with 12 testers for 14 days before production.
