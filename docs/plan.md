# Topic-based social feed: build plan

**Spec:** [design.md](design.md). Node 20.12+, plain JavaScript, no dependencies, same
layout as task1. Tests use canned replies; the app has no sample data.

## Review focus
1. The YouTube key is missing or its daily limit is used up: other platforms still show, with a clear reason.
2. One platform times out: the feed still loads.
3. Input that is only punctuation, only filler, or has more than four keywords.
4. Post text containing HTML: always shown as text.
5. Fast topic changes: an old reply never replaces a newer one.

## Tasks
- [x] **1. Topics** (`lib/topics.js`, `test/topics.test.js`):
      `parseTopics(text) -> { topics: string[], dropped: string[] }`; throws `UserError(400)` when nothing is usable.
- [x] **2. Sources** (`lib/sources.js`, `test/sources.test.js`):
      `youtube(topics)`, `bluesky(topics)`, `mastodon(topics)` `-> Promise<Item[]>`; `SOURCES: { name, load }[]`.
- [x] **3. Feed** (`lib/feed.js`, `test/feed.test.js`):
      `getFeed(topics) -> { items, sources: { name, count, error, staleSince }[] }`. Never rejects because one source failed.
- [x] **4. Server and page** (`server.js`, `public/`): `GET /api/feed?q=`.
- [x] **5. Check in a browser** with live data: change topics, play a video, break each source.
- [x] **6. README** (`README.md`).
