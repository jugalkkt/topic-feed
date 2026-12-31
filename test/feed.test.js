import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { getFeed, clearCache } from '../lib/feed.js';

const item = (platform, id, minute, text = `${platform} ${id}`) =>
  ({ id: `${platform}/${id}`, platform, text, publishedAt: `2026-01-01T00:${minute}:00.000Z` });
const source = (name, items) => {
  const self = { name, calls: 0, load: async () => { self.calls++; if (items instanceof Error) throw items; return items; } };
  return self;
};
const realNow = Date.now, realWarn = console.warn;
beforeEach(() => { clearCache(); console.warn = () => {}; });
afterEach(() => { Date.now = realNow; console.warn = realWarn; });

test('platforms take turns, newest first within each', async () => {
  const a = source('A', [item('A', 1, 10), item('A', 2, 50), item('A', 3, 30)]);
  const b = source('B', [item('B', 1, 5)]);
  assert.deepEqual((await getFeed(['x'], [a, b])).items.map((i) => i.id), ['A/2', 'B/1', 'A/3', 'A/1']);
});
test('drops posts with the same text', async () => {
  const a = source('A', [item('A', 1, 10, 'Same  text'), item('A', 2, 9, '')]);
  const b = source('B', [item('B', 1, 5, 'same text'), item('B', 2, 4, '')]);
  assert.deepEqual((await getFeed(['x'], [a, b])).items.map((i) => i.id), ['A/1', 'A/2', 'B/2']);
});
test('one failing platform does not break the feed', async () => {
  const feed = await getFeed(['x'], [source('A', new Error('boom')), source('B', [item('B', 1, 5)])]);
  assert.equal(feed.items.length, 1);
  assert.equal(feed.sources[0].error, 'A is not responding right now.'); // no internal details
  assert.equal(feed.sources[1].error, null);
});
test('reuses the cache whatever the keyword order, then refreshes', async () => {
  const a = source('A', [item('A', 1, 10)]);
  await getFeed(['x', 'y'], [a]);
  await getFeed(['y', 'x'], [a]);
  assert.equal(a.calls, 1);
  Date.now = () => realNow() + 11 * 60 * 1000;
  await getFeed(['x', 'y'], [a]);
  assert.equal(a.calls, 2);
});
test('shows a labelled older copy when a platform goes down', async () => {
  await getFeed(['x'], [source('A', [item('A', 1, 10)])]);
  Date.now = () => realNow() + 11 * 60 * 1000;
  const feed = await getFeed(['x'], [source('A', new Error('down'))]);
  assert.equal(feed.items.length, 1);
  assert.ok(feed.sources[0].staleSince);
  assert.ok(feed.sources[0].error);
});
