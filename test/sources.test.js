import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { youtube, bluesky, mastodon } from '../lib/sources.js';

// Canned replies stand in for the network. They follow each API's real format.
const realFetch = globalThis.fetch;
const realKey = process.env.YOUTUBE_API_KEY;
let calls;
const reply = (body, status = 200) => {
  calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: new URL(url), headers: options.headers });
    return new Response(JSON.stringify(body), { status });
  };
};
beforeEach(() => { process.env.YOUTUBE_API_KEY = 'test-key'; });
afterEach(() => {
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.YOUTUBE_API_KEY; else process.env.YOUTUBE_API_KEY = realKey;
});

test('YouTube: searches each topic, key kept out of the address', async () => {
  reply({ items: [{ id: { videoId: 'abc' }, snippet: {
    title: 'Q&amp;A: what&#39;s new', channelTitle: 'Chan', publishedAt: '2026-01-01T00:00:00Z',
    thumbnails: { high: { url: 'https://i.ytimg.com/a.jpg' } } } }] });
  const items = await youtube(['latest ai updates', 'robots']);
  const [item] = items;
  assert.deepEqual(calls.map((c) => c.url.searchParams.get('q')), ['latest ai updates', 'robots']);
  assert.equal(items.length, 1); // the same video matched both topics
  assert.ok(!calls[0].url.href.includes('test-key'));
  assert.equal(calls[0].headers['X-Goog-Api-Key'], 'test-key');
  assert.equal(item.text, "Q&A: what's new");
  assert.equal(item.url, 'https://www.youtube.com/watch?v=abc');
  assert.deepEqual([item.media.type, item.media.src], ['youtube', 'https://www.youtube.com/embed/abc']);
});
test('YouTube: explains a missing key and a used-up limit', async () => {
  reply({ error: { errors: [{ reason: 'quotaExceeded' }] } }, 403);
  await assert.rejects(youtube(['ai']), /daily limit/);
  reply({ error: { errors: [{ reason: 'badRequest' }], details: [{ reason: 'API_KEY_INVALID' }] } }, 400);
  await assert.rejects(youtube(['ai']), /rejected the API key/);
  delete process.env.YOUTUBE_API_KEY;
  await assert.rejects(youtube(['ai']), /API key/);
  assert.equal(calls.length, 1); // the missing key made no request
});

const post = (id, extra = {}, labels = [], authorLabels = []) => ({
  uri: `at://did:plc:x/app.bsky.feed.post/${id}`, indexedAt: '2026-01-02T00:00:00Z', labels,
  author: { did: 'did:plc:x', handle: 'a.example', displayName: 'Ann', labels: authorLabels },
  record: { text: `post ${id}`, createdAt: '2026-01-01T00:00:00Z' }, ...extra,
});
test('Bluesky: searches each topic and reads images', async () => {
  reply({ posts: [post('1', { embed: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://cdn.bsky.app/t.jpg', alt: 'cat' }] } })] });
  const items = await bluesky(['latest ai updates', 'robots']);
  assert.deepEqual(calls.map((c) => c.url.searchParams.get('q')), ['ai', 'robots']);
  assert.equal(items.length, 1); // the same post matched both topics
  assert.equal(items[0].url, 'https://bsky.app/profile/did:plc:x/post/1');
  assert.deepEqual(items[0].media, { type: 'image', src: 'https://cdn.bsky.app/t.jpg', alt: 'cat' });
});
test('Bluesky: marks videos as videos, also inside quote posts', async () => {
  const video = { $type: 'app.bsky.embed.video#view', thumbnail: 'https://video.bsky.app/t.jpg', alt: 'a robot' };
  reply({ posts: [post('1', { embed: video }), post('2', { embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: video } })] });
  const expected = { type: 'linked-video', poster: 'https://video.bsky.app/t.jpg', alt: 'a robot' };
  assert.deepEqual((await bluesky(['ai'])).map((i) => i.media), [expected, expected]);
});
test('Bluesky: hides logged-out opt-outs and adult posts', async () => {
  reply({ posts: [post('1', {}, [], [{ val: '!no-unauthenticated' }]), post('2', {}, [{ val: 'porn' }]), post('3', {}, [], [{ val: 'bot' }])] });
  assert.deepEqual((await bluesky(['ai'])).map((i) => i.text), ['post 3']);
});
test('Bluesky: a future date set by the author is not trusted', async () => {
  reply({ posts: [post('1', { record: { text: 'x', createdAt: '2099-01-01T00:00:00Z' } })] });
  assert.equal((await bluesky(['ai']))[0].publishedAt, '2026-01-02T00:00:00.000Z');
});

const status = (extra) => ({
  id: '1', url: 'https://m.example/@b/1', created_at: '2026-01-01T00:00:00.000Z', sensitive: false,
  content: '<p>Hi &amp; <a href="x">#<span>AI</span></a></p><p>Two<br>&lt;script&gt;</p>',
  account: { display_name: '', username: 'bob', acct: 'bob@m.example' }, media_attachments: [], ...extra,
});
test('Mastodon: turns topics into hashtags and HTML into text', async () => {
  reply([status()]);
  const [item] = await mastodon(['climate change', 'latest ai updates']);
  assert.ok(calls[0].url.pathname.endsWith('/tag/climatechange'));
  assert.deepEqual(calls[0].url.searchParams.getAll('any[]'), ['ai']);
  assert.equal(item.text, 'Hi & #AI\n\nTwo\n<script>');
  assert.equal(item.creator, 'bob');
});
test('Mastodon: reads video, skips sensitive posts and unsafe links', async () => {
  const video = { type: 'video', url: 'https://f.example/v.mp4', preview_url: 'https://f.example/p.jpg', description: 'clip' };
  reply([status({ media_attachments: [video] }), status({ sensitive: true }), status({ url: 'javascript:alert(1)' })]);
  const items = await mastodon(['ai']);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0].media, { type: 'video', src: 'https://f.example/v.mp4', poster: 'https://f.example/p.jpg', alt: 'clip' });
});
