# Vruttaant Roadmap: From Prototype to Production

_Last updated: 14 December 2026_

## Vision

Vruttaant is a short-format news app in the spirit of Inshorts, built **regional-first**:
readers choose their language, their topics and their place (state / district), and get a
concise, neutral "chronicle" of what matters to them, in their own script.

## Where we stand (December 2026)

| Area | State |
|---|---|
| Backend (Node/Express/MongoDB/Redis) | ~7.5k lines; 54 test suites / 776 tests passing; lint clean (warnings only) |
| Ingestion | Cheerio scraping of 30+ sources across 11 languages (en, hi, bn, mr, te, ta, gu, ur, kn, or, ml); AI summaries + category classification |
| Product features | Auth (JWT + Google/Apple), bookmarks, FCM push, daily digest, trending, recommendations, analytics, badges, cohorts, admin API |
| Android app (Kotlin/Compose) | ~4.2k lines; swipe feed, topic onboarding, bookmarks, settings, offline cache; UI strings in en/hi only |
| Activity | Last feature work 22 June 2026; only Dependabot updates since |

The README's claim that the platform is "complete and ready for production" is not accurate
yet; the gaps below need closing first.

## Production blockers

1. **Content sourcing (highest risk).** Homepages are scraped, images stored and articles
   rewritten by an LLM. At scale this invites legal notices, IP blocks and constant parser
   breakage. Move to RSS / official feeds, honour `robots.txt`, always attribute and link to
   the original, and pursue publisher agreements.
2. **Unofficial translation endpoint.** `translateWithGoogleFree` in
   `backend/src/services/newsIngestionService.js` calls `translate.googleapis.com` with
   `client=gtx`, which is not a sanctioned API. Replace with a paid MT service, self-hosted
   AI4Bharat IndicTrans2, or the existing LLM.
3. **App UI only in English and Hindi.** `Localizations.kt` hard-codes two languages. Move
   to Android string resources (`values-xx`), per-app language support, Indic fonts and RTL
   layout for Urdu.
4. **No story model.** Each `(url, language)` is a separate card, so one event covered by
   many outlets appears many times. Introduce a canonical **Story** that clusters articles
   across sources and languages, with per-language versions.
5. **Scheduled jobs run in the web process.** `node-cron` jobs (news sync, trend score,
   digest) would run once per instance. Move them to a dedicated worker with a Redis-backed
   queue (e.g. BullMQ).
6. **Android release config.** `applicationId = "com.example.mobile_app"` (rejected by Play),
   release signed with the debug key, minification off, cleartext traffic allowed, built APK
   committed to git.
7. **Smaller items.** Recommendations learn only from bookmarks though swipe/dwell
   events are already captured; admin API has no UI.

## Differentiator

The tagline promises **local** events, but users have no location today. Language +
district + topics is what sets Vruttaant apart. Audio summaries (Indic text-to-speech) are a
strong second.

## Phases

### Phase 0 — Stabilise (1–2 weeks)

Goal: an honest, shippable base.

- [x] Correct README status and feature claims; align documented and CI Node versions (Node 24 LTS, `.nvmrc`)
- [x] Application ID `in.vruttaant.app`
- [ ] Register `in.vruttaant.app` in Firebase and replace `mobile_app/app/google-services.json` (manual)
- [x] Release keystore via CI secrets or local `keystore.properties`; R8 minification + keep rules
- [x] Disable cleartext traffic for release builds (allowed in debug only)
- [x] Exclude sign-in tokens and feed cache from Android backup
- [x] Remove committed APK from git; Release workflow builds APK + AAB on `v*` tags
- [x] Split scheduled jobs into a separate worker process with Redis locking (`npm run worker`)
- [x] Render blueprint: free `vruttaant-api` running jobs; paid `vruttaant-worker` ready for later
- [ ] Separate staging and production environments on Render

### Phase 1 — Content pipeline v2

Goal: legal, reliable, de-duplicated news.

- [x] Feed-first ingestion (RSS / Atom / news sitemaps, auto-discovered); HTML scraping only as a fallback
- [x] `robots.txt` compliance with an honest `VruttaantBot` user agent; per-source `feedUrl`
- [ ] Attribution + link-out on every card (verify in the app)
- [ ] Do not re-host publisher images without permission; use thumbnails/links per agreement
- [x] Replace unofficial translation with the existing AI model (swappable provider); translations cached in MongoDB
- [x] Story clustering across sources (title-word similarity within a language; "also reported by" credits). Cross-language clustering with embeddings is still to do
- [x] Summary quality gates (length, script/language, numbers not in source, copying, tone) and a human review queue
- [x] Admin / editorial web panel at `/admin` (review queue, approve/edit/take down, sources list)

### Phase 2 — Regional-first product

Goal: the reason to choose Vruttaant.

- [x] App UI in the launch languages (English, Hindi, Kannada); a unit test keeps all three complete. Native-speaker review pending (MANUAL_TASKS 3a)
- [x] Location preference (state / district) and region tagging of stories (all states and union territories; Karnataka districts)
- [x] Follow / mute sources, mute topics (API). The app has "hide this source"; a follow button and sub-topics are still to do
- [x] Notifications per language, region and topic; respect quiet hours
- [x] Ranking that learns from reading time and quick swipes, not only bookmarks ("For you" sort)
- [x] Audio summaries with the phone's own voice (Listen button). Cloud voices are decision D5

### Phase 3 — Launch

Goal: a public Play Store release.

- [x] Privacy policy, terms, in-app consent and account deletion (DPDP Act 2023). Pages are
      drafts for legal review (manual task 8); account deletion, data download and a
      personalisation switch work in the app and API
- [x] Play Console data safety answers prepared in [PLAY_DATA_SAFETY.md](./PLAY_DATA_SAFETY.md);
      filling in the form is manual task 9
- [x] Crash reporting: Sentry in the Android app (decision D6), on once the DSN secret is set
      (manual task 2a); the backend already reports to Sentry with `SENTRY_DSN`. Product analytics: the existing reading events
      cover it for now, with the personalisation switch respected
- [ ] Managed MongoDB (Atlas) and Redis; backups verified; alerting live
- [ ] Load test against production-like infra; SLOs agreed
- [ ] Play testing tracks: internal → closed → open → production

### Phase 4 — Growth

- [x] Shareable story pages with link previews; the app's Share button links to them
- [x] Web reader at `/read` (English, Hindi, Kannada; state filter)
- [x] Push notifications that work end to end: permission on Android 13+, token sent after
      sign-in, channel in the reader's language, shown while the app is open
- [ ] Home-screen widget and offline packs: the app already keeps the last feed for offline
      reading; a widget needs a device to test on, so it waits until the release build is verified
- [ ] iOS app
- [ ] Publisher partnership programme and revenue model (ads / sponsorships)

## Decisions and manual work

- [DECISIONS.md](./DECISIONS.md): decisions and their answers. Content: feeds + links. Translation:
  existing AI model. Launch languages: English, Hindi, Kannada. Hosting: free for now.
  Crash reporting: Sentry.
  Publisher: Sachin Joshi, as an individual (D7).
  Open: D5 (voice).
- [MANUAL_TASKS.md](./MANUAL_TASKS.md): work that needs your accounts or devices (Firebase,
  signing keys, Render, domain, Play Console).
