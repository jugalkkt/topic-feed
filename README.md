# Topic feed: recent posts and videos on any topic

Enter keywords or tags and scroll one feed of real, recent content from YouTube,
Bluesky and Mastodon.

**Live app:** https://topic-feed-chi.vercel.app

**Demo (46 seconds, no sound):** click the picture to watch.

[![Watch the demo video](demo/preview.jpg)](https://github.com/jugalkkt/topic-feed/blob/main/demo/topic-feed-demo.mp4)

## Run it
Needs [Node.js](https://nodejs.org) 20.12 or newer and an internet connection. There is nothing to install.

```bash
npm start
```

Then open http://localhost:3001. Bluesky and Mastodon work straight away. YouTube needs a free key:

1. In [Google Cloud Console](https://console.cloud.google.com), create a project and enable **YouTube Data API v3**.
2. Under **Credentials**, create an **API key**, and restrict it to YouTube Data API v3.
3. Copy `.env.example` to `.env`, paste the key after `YOUTUBE_API_KEY=`, and restart.

`.env` is ignored by git. Never commit it.

## Try this
1. Search `latest AI updates`. Scroll, and play a video.
2. Change it to `#cricket, climate change` and press Enter. The feed refreshes.
3. Open **View on ...** on any card to see the original.

To see what happens when a platform is down (macOS and Linux):

```bash
MASTODON_URL=http://localhost:9 npm start
```

Run the tests with `npm test`. They use canned replies. The app itself has no sample data.

## How it works
| File | Job |
|---|---|
| `server.js` | Runs the app on your computer: the page and the endpoint |
| `api/feed.js` | The one endpoint, `/api/feed?q=...`. Vercel runs this file directly |
| `lib/topics.js` | Turns the typed text into up to four keywords |
| `lib/sources.js` | One function per platform; each returns items in the same shape |
| `lib/feed.js` | Caching, failures, and mixing the platforms into one feed |
| `public/` | The page, in plain JavaScript |

[docs/design.md](docs/design.md) explains the decisions.

## Known limits
- YouTube allows 100 searches a day on a free key, and each keyword uses one. Repeats within 10 minutes come from a cache.
- Instagram and Facebook are not included. [The design](docs/design.md) explains why.
- Mastodon matches hashtags only, so symbols are lost: `C++` becomes `#c`.
- Matching is by word, not meaning, so spam and off-topic posts can appear.
- Bluesky videos show a play button that opens them on Bluesky.
- The feed shows up to 25 items per platform (per keyword on YouTube and Bluesky), with no "load more".
