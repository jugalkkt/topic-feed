# Topic-based social feed: design

**Goal:** a focused prototype for NESCA Round 1, Scenario 2. Enter keywords or
tags and scroll one feed of real, recent posts and videos from several platforms.

**Not included:** accounts, likes, saved posts, database, AI model, framework.

## Approaches considered
| Option | Trade-off |
|---|---|
| **YouTube + Bluesky + Mastodon (chosen)** | Real videos, images and posts through official APIs. YouTube needs a free key and allows 100 searches a day. |
| Bluesky + Mastodon only | No setup at all, but very little video. |
| Instagram, Facebook, Reddit | Left out. Reddit refused keyless requests. Scraping Meta's sites would mean bypassing access restrictions. |

## Flow
    browser -> GET /api/feed?q=... -> api/feed.js   (through server.js when run locally)
      api/feed.js -> lib/topics.js     (text -> up to 4 keywords)
      api/feed.js -> lib/feed.js       (cache, failures, mixing)
        lib/feed.js -> lib/sources.js  (one function per platform -> items)
    browser <- JSON: items, plus the status of each platform

Every platform's content becomes the same shape:
`{ id, platform, creator, handle, text, url, publishedAt, media }`, where media is
`null` or `{ type: 'image' | 'video' | 'youtube' | 'linked-video', src, poster, alt }`.
A `linked-video` (Bluesky) shows a play button and opens the original.

## Decisions
- **Server in the middle**, so the YouTube key stays private and the cache is shared.
- **Any keyword matches.** Separate them with commas or `#`. YouTube gets the full
  phrase: searching just "ai" returned AI dramas, "latest ai updates" returned AI
  news. Bluesky and Mastodon match words literally, so "latest", "newest", "recent"
  and "updates" are dropped for them ("climate change" becomes #climatechange).
- **Four keywords at most**, which is Mastodon's default limit per request.
- **Platforms take turns, newest first within each.** Sorting everything by time
  would bury YouTube, because Bluesky gets a new AI post every few seconds.
- **YouTube: most relevant videos of the last 7 days, one search per keyword.** One
  combined search would save the daily limit, but in testing "photography, football"
  returned only football.
- **10-minute cache**, in memory and, on Vercel, in its shared cache. If a platform fails, use its older copy and say so. If there
  is none, show the other platforms and name the missing one. Never invented posts.
- **The topic is kept in the page address** (`/?q=chess`), so a reload keeps it. A
  first visit starts empty.
- **Refresh on Enter or leaving the box**, not each keystroke, to save the limit.

## Respecting each source
- **YouTube:** every video is labelled YouTube, its title is not altered, it plays
  in YouTube's own player, and the page links to YouTube's terms and Google's privacy policy.
- **Bluesky:** posts by people who ask not to be shown to logged-out visitors are removed.
- **Bluesky and Mastodon:** posts marked adult or sensitive are removed.
