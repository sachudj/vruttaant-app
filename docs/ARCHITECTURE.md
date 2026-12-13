# System Architecture

## Overview
Vruttaant is a multilingual, card-based news app with a decoupled backend and mobile frontend.

```
┌─────────────────────────────────────────────────────────┐
│                    Native Android App                   │
│  (mobile_app/) - Kotlin/Compose, swipable news cards     │
└──────────────────────┬──────────────────────────────────┘
                       │
                       │ HTTP/REST
                       │
┌──────────────────────▼──────────────────────────────────┐
│             Node.js + Express Backend                    │
│              (backend/) - News API                       │
└──────────────────────┬──────────────────────────────────┘
                       │
                       │ Database Connection
                       │
┌──────────────────────▼──────────────────────────────────┐
│          MongoDB (Docker Container)                      │
│    Data persistence + Mongo Express UI (port 8081)      │
└─────────────────────────────────────────────────────────┘
```

## Project Structure

```
vruttaant-app/
├── backend/                          # Node.js Express API
│   ├── src/
│   │   ├── index.js                 # Server entry point
│   │   ├── config/
│   │   │   └── database.js          # MongoDB connection config
│   │   ├── models/
│   │   │   └── NewsCard.js          # MongoDB news card schema
│   │   ├── services/
│   │   │   └── newsIngestionService.js  # Cheerio HTML parsing
│   │   ├── controllers/
│   │   │   └── newsController.js    # Request handlers
│   │   └── routes/
│   │       └── newsRoutes.js        # API route definitions
│   ├── package.json                 # Dependencies (express, mongoose, cheerio, cors, dotenv)
│   ├── .env.example                 # Environment template
│   ├── .env                         # Local config (not in git)
│   └── node_modules/                # Installed packages
│
├── mobile_app/                       # Native Android application
│   ├── app/
│   │   ├── src/main/java/com/example/vruttaant/
│   │   │   ├── MainActivity.kt      # Launch activity entrypoint
│   │   │   ├── Navigation.kt        # Routing configuration
│   │   │   ├── data/                # Local cache, DataStore & Retrofit layers
│   │   │   └── ui/                  # Compose Views & ViewModels
│   │   └── build.gradle.kts         # App-specific build definitions
│   ├── gradle/
│   │   └── libs.versions.toml       # Cataloged libraries configuration
│   └── settings.gradle.kts          # Multi-project config
│   └── ...
│
├── docker-compose.yml               # MongoDB + Mongo Express services
├── docs/                            # Documentation (this folder)
├── README.md                        # Project overview
├── LICENSE                          # MIT License
└── .gitignore                       # Git ignore rules

```

## Technology Stack

### Backend
- **Framework**: Express.js 4.21.2
- **Database**: MongoDB 7 (Docker)
- **ODM**: Mongoose 8.18.0
- **HTML Parsing**: Cheerio 1.0.0
- **CORS**: cors 2.8.5
- **Environment**: dotenv 17.4.2
- **Runtime**: Node.js 24 LTS (pinned in `.nvmrc`)

### Mobile
- **Framework**: Jetpack Compose (UI)
- **Language**: Kotlin 2.1+ / Java 17
- **Networking**: Retrofit 2.11 / OkHttp 4
- **Target Platforms**: Android (API 24+)

### Infrastructure
- **Container**: Docker
- **Database UI**: Mongo Express 1.0.2

## Data Flow

1. **Feed Loading (Mobile)**
   - Mobile app calls `POST /api/news/ingest` through `NewsApiService`
   - Feed is rendered as vertical full-screen cards (`VerticalPager`)
   - Pull-to-refresh reloads page 0
   - Pull-up pagination appends additional batches
   - Next images are prefetched for smoother card transitions

2. **News Ingestion (Backend)**
   - The scheduled sync reads each enabled source in the `NewsSource` registry
   - **Feeds first**: the source's stored `feedUrl`, else a feed advertised on its page (`<link rel="alternate">`), else a news sitemap listed in `robots.txt`. RSS 2.0, RSS 1.0, Atom and Google News sitemaps are supported; the found feed is saved on the source
   - **HTML fallback**: only when no feed exists, the page is parsed with Cheerio
   - Every request identifies as `VruttaantBot` and is checked against the site's `robots.txt` (cached; unreachable robots.txt means "don't crawl")
   - Extracts title, summary, image URL, publish date; feed items older than `FEED_MAX_ITEM_AGE_HOURS` are skipped
   - Sends scraped content to LLM with prompt: `Summarize this news in exactly 60 words in [Language], keeping a neutral tone.`
   - Adds `aiSummary` to each card (empty fallback when LLM config is missing)
   - Persists unique cards to MongoDB (upsert strategy)

3. **Data Storage**
   - NewsCard model with fields: title, summary, aiSummary, url, imageUrl, source, language, publishedAt, scrapedAt
   - Unique index on (url, language) to prevent duplicates
   - Automatic timestamps for createdAt/updatedAt

4. **API Response**
   - Returns parsed cards with persistence status
   - Shows count of new vs. updated documents
   - Includes preview of first 5 cards

## Translation

`POST /api/v1/news/translate` goes through `translationService`. The provider is chosen by `TRANSLATION_PROVIDER` (`llm` by default: the same OpenAI-compatible model used for summaries; `none` switches translation off). Successful translations are stored in the `translationcaches` collection, keyed by provider, model, languages and the exact text, and expire after `TRANSLATION_CACHE_TTL_DAYS` (30). When translation is unavailable the original text is returned with a `fallbackReason`.

## Processes

- **Web (`npm start`)**: serves the HTTP API.
- **Worker (`npm run worker`)**: runs scheduled jobs (news sync every 2 hours, trend scores hourly, optional daily digest). Each run takes a Redis lock so jobs never run twice at once.
- Outside production the web process also runs the jobs, for a one-command local setup. `RUN_JOBS_IN_WEB` overrides this.

## Port Configuration

- **Backend**: 5000 (auto-fallback to 5001, 5002... if occupied)
- **MongoDB**: 27017
- **Mongo Express**: 8081

## Environment Variables

Set in `backend/.env`:
```
PORT=5000
MONGODB_URI=mongodb://admin:admin123@127.0.0.1:27017/vruttaant?authSource=admin
LLM_API_KEY=
LLM_API_URL=https://api.openai.com/v1/chat/completions
LLM_MODEL=gpt-4o-mini
```

## Deployment Model

Currently optimized for **local development**. Future ready for:
- Container orchestration (Kubernetes)
- Cloud MongoDB Atlas
- API Gateway / Load Balancer
- CI/CD pipeline (GitHub Actions)

## Stories and editorial review

Every ingest path (scheduled sync and `POST /api/v1/news/ingest`) saves cards through `cardPersistenceService`:

1. **Duplicates** are dropped by content fingerprint.
2. **Story grouping** (`storyClusteringService`): a new card joins an existing story from the last `STORY_WINDOW_HOURS` (48) in the same language when its title shares enough distinctive words (`STORY_SIMILARITY_THRESHOLD`, 0.5, and at least three words). The first card stays the story's main card (`isPrimary`); later cards are hidden from feeds and credited on the main card as `relatedSources` ("also reported by").
3. **Quality checks** (`summaryQualityService`) look at each AI summary: missing summary, length, wrong script for the language, numbers that are not in the publisher text, long copied passages, and sensational wording. A card with any finding gets `review.status = pending`; otherwise `auto_approved`.

Feeds, recommendations and the daily digest only show main cards that are not `rejected` (`readerVisibleFilter`). With `REVIEW_HOLDS_FLAGGED=true`, `pending` cards are also held back until an editor approves them.

Editors work in the web panel at `/admin` (static files in `backend/public/admin`), which calls `GET /api/v1/admin/review` and `POST /api/v1/admin/review/:cardId`. Rejecting a story's main card promotes the oldest remaining card of that story.

## Regions and personal ranking

When a card is saved, `regionTaggingService` records the Indian states (`regions`, ISO 3166-2:IN codes) and Karnataka districts (`districts`) its title and summaries mention. The place-name list in `src/constants/regions.js` has English, Hindi and Kannada names. Kannada names also match with case endings attached ("ಬೆಂಗಳೂರಿನಲ್ಲಿ"); Hindi and English names match whole words only. Personal names that are also place names ("Hassan") only count with the word "district".

Readers keep a home `region { state, district }`, `followedSources`, `mutedSources` and `mutedCategories` in their profile. `GET /api/v1/news/cards` hides muted sources and topics, filters with `region`, and with `sort=foryou` ranks through `recommendationEngine`. That ranking combines:

- trend score and freshness;
- preferred topics and bookmarks;
- reading affinity: per topic and source, from the last 30 days of view events. 8 seconds or more counts as a read and under 2 seconds as a skip, smoothed so a few events change little;
- the reader's home district (×1.6) or state (×1.3);
- followed sources (×1.4).

Admin notifications can target languages, states and topics. They always skip readers who switched notifications off or are in their quiet hours, in their own time zone.

## Privacy, consent and account deletion

Built for India's DPDP Act 2023 and Play's account-deletion rule.

- **Consent** lives on `User.consent`: the accepted `policyVersion` and a `personalization`
  switch (on by default). The app records the version when onboarding finishes and sends it on
  the next settings sync. When personalisation is off, `POST /analytics/events` stores the event
  without `userId` and `sessionId`, so trending counts still work but nothing links back to the
  reader, and the app stops sending its session ID.
- **Deletion** (`DELETE /user/account`, `accountPrivacyService.deleteAccount`) removes the user,
  bookmarks, notification devices, refresh tokens, badges and cohort rows, and unsets the user and
  session link on activity events. An audit log line keeps only a one-way hash of the user ID.
- **Export** (`GET /user/export`) returns the profile, preferences, consent, bookmarks, devices
  (without push tokens) and up to 5,000 activity events.
- **Legal pages** are static files in `backend/public/legal/`, served at `/privacy`, `/terms` and
  `/account-deletion`. `PRIVACY_POLICY_VERSION` on the server and in the app must match; a test
  checks this against the page too.

## Web pages and sharing

- `/story/:id` (`webController.renderStory`) is rendered on the server so link previews work
  without JavaScript: Open Graph title, summary and the publisher's image by link. Every value is
  HTML-escaped and only `http(s)` links are emitted. Rejected cards return 404.
- `/read` is a static page (`backend/public/web/`) that calls the public
  `/api/v1/news/cards` and `/api/v1/meta/regions` APIs.
- These two routes allow images from any `https:` host in their Content Security Policy;
  all other pages keep Helmet's default (same-origin images only).

## Push notifications

- Channel `news_updates` is created at app start (`NotificationChannels`), named in the reader's
  language, and named by the server in every push (`android.notification.channelId`); a test keeps
  the two equal.
- The token is sent to `POST /user/notifications/devices` after sign-in and on each app start
  (`PushRegistration`), not only in `onNewToken`, which usually fires before sign-in.
- Android 13+ asks for the notification permission once, when the reader first reaches the feed.
- While the app is open, `MyFirebaseMessagingService.onMessageReceived` shows the notification
  itself; in the background Android shows it.
