// One function per platform. Each takes keywords and returns items in the same shape:
//   { id, platform, creator, handle, text, url, publishedAt, media }
// To add a platform, write its function and add it to SOURCES.
import { UserError, withoutFiller } from './topics.js';

const YOUTUBE_URL = process.env.YOUTUBE_URL || 'https://www.googleapis.com/youtube/v3/search';
const BLUESKY_URL = process.env.BLUESKY_URL || 'https://api.bsky.app/xrpc/app.bsky.feed.searchPosts';
const MASTODON_URL = process.env.MASTODON_URL || 'https://mastodon.social';
const USER_AGENT = 'topic-feed-prototype/1.0';
const TIMEOUT_MS = 10000;
const PER_SOURCE = 25;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status, body });
  return body;
}

const isWebLink = (url) => /^https?:\/\//i.test(url || ''); // checks that link start with http:// or https://

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodeEntities = (text) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) => {
  const code = dec ? Number(dec) : parseInt(hex, 16);
  if (name) return ENTITIES[name.toLowerCase()] ?? whole;
  return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
});
const htmlToText = (html) => decodeEntities(
  html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]*>/g, ''),
).trim();

// ---- YouTube: official Data API. Needs a free key, which allows 100 searches a day.
export async function youtube(topics) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new UserError(503, 'YouTube is not connected. Add a free API key (see the README).');
  const params = {
    part: 'snippet', type: 'video', videoEmbeddable: 'true', order: 'relevance', maxResults: PER_SOURCE,
    publishedAfter: new Date(Date.now() - WEEK_MS).toISOString(),
  };
  let answers;
  try {
    // One search per topic. A single "a|b" search is cheaper, but one topic can crowd out the other.
    answers = await Promise.all(topics.map((q) =>
      getJson(`${YOUTUBE_URL}?${new URLSearchParams({ ...params, q })}`, { 'X-Goog-Api-Key': key })));
  } catch (error) {
    const details = JSON.stringify(error.body ?? '');
    if (/quotaExceeded|rateLimitExceeded|RATE_LIMIT/.test(details)) {
      throw new UserError(503, "YouTube's free daily limit is used up. It resets at midnight Pacific time.");
    }
    if (/API_KEY|accessNotConfigured|SERVICE_DISABLED/.test(details)) {
      throw new UserError(503, 'YouTube rejected the API key. Check it in .env and that YouTube Data API v3 is enabled.');
    }
    throw error;
  }
  const videos = new Map(answers.flatMap((answer) => answer.items).map((video) => [video.id.videoId, video]));
  return [...videos.values()].map(({ id, snippet }) => ({
    id: `youtube/${id.videoId}`,
    platform: 'YouTube',
    creator: decodeEntities(snippet.channelTitle),
    handle: null,
    text: decodeEntities(snippet.title),
    url: `https://www.youtube.com/watch?v=${id.videoId}`,
    publishedAt: new Date(snippet.publishedAt).toISOString(),
    media: {
      type: 'youtube',
      src: `https://www.youtube.com/embed/${id.videoId}`,
      poster: (snippet.thumbnails.high || snippet.thumbnails.default).url,
      alt: '',
    },
  }));
}

// ---- Bluesky: public search, no key.
// "!no-unauthenticated" is set by people who do not want logged-out visitors to see their posts.
const BLUESKY_HIDDEN = new Set(['!no-unauthenticated', '!hide', '!warn', 'porn', 'sexual', 'nudity', 'graphic-media']);

function blueskyMedia(embed) {
  const media = embed?.media || embed; // a quote post keeps its own media one level down
  if (media?.images?.length) return { type: 'image', src: media.images[0].thumb, alt: media.images[0].alt || '' };
  if (media?.external?.thumb) return { type: 'image', src: media.external.thumb, alt: media.external.title || '' };
  // Bluesky's video format does not play in every browser, so the page links to the original instead.
  if (media?.thumbnail) return { type: 'linked-video', poster: media.thumbnail, alt: media.alt || '' };
  return null;
}

export async function bluesky(topics) {
  const answers = await Promise.all(topics.map(withoutFiller).map((q) =>
    getJson(`${BLUESKY_URL}?${new URLSearchParams({ q, sort: 'latest', limit: PER_SOURCE })}`)));
  const posts = new Map(answers.flatMap((answer) => answer.posts).map((post) => [post.uri, post]));
  return [...posts.values()]
    .filter(({ labels = [], author }) => ![...labels, ...(author.labels || [])].some(({ val }) => BLUESKY_HIDDEN.has(val)))
    .map((post) => {
      // The author's app sets createdAt, so a wrong or future date is possible.
      const times = [post.record.createdAt, post.indexedAt].map(Date.parse).filter(Number.isFinite);
      return {
        id: post.uri,
        platform: 'Bluesky',
        creator: post.author.displayName || post.author.handle,
        handle: `@${post.author.handle}`,
        text: post.record.text || '',
        url: `https://bsky.app/profile/${post.author.did}/post/${post.uri.split('/').pop()}`,
        publishedAt: new Date(Math.min(...times)).toISOString(),
        media: blueskyMedia(post.embed),
      };
    });
}

// ---- Mastodon: public hashtag timeline, no key. Keyword search needs an account, hashtags do not.
const toHashtag = (topic) => withoutFiller(topic).replace(/[^\p{L}\p{M}\p{N}_]/gu, '');

function mastodonMedia(attachments) {
  const found = attachments.find(({ type }) => ['image', 'video', 'gifv'].includes(type));
  if (!found) return null;
  const alt = found.description || '';
  if (found.type === 'image') return { type: 'image', src: found.preview_url || found.url, alt };
  return { type: 'video', src: found.url, poster: found.preview_url, alt };
}

export async function mastodon(topics) {
  const [first, ...others] = topics.map(toHashtag);
  const params = new URLSearchParams({ limit: PER_SOURCE });
  for (const tag of others) params.append('any[]', tag);
  const statuses = await getJson(`${MASTODON_URL}/api/v1/timelines/tag/${encodeURIComponent(first)}?${params}`);
  return statuses
    .filter((status) => !status.sensitive && isWebLink(status.url))
    .map((status) => ({
      id: `mastodon/${status.id}`,
      platform: 'Mastodon',
      creator: status.account.display_name || status.account.username,
      handle: `@${status.account.acct}`,
      text: htmlToText(status.content),
      url: status.url,
      publishedAt: status.created_at,
      media: mastodonMedia(status.media_attachments),
    }));
}

export const SOURCES = [
  { name: 'YouTube', load: youtube },
  { name: 'Bluesky', load: bluesky },
  { name: 'Mastodon', load: mastodon },
];
