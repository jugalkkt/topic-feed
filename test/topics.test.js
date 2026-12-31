import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTopics, withoutFiller } from '../lib/topics.js';

const topics = (text) => parseTopics(text).topics;

test('splits on commas and hashtags', () => {
  assert.deepEqual(topics('AI, climate change'), ['ai', 'climate change']);
  assert.deepEqual(topics('#AI #Technology'), ['ai', 'technology']);
  assert.deepEqual(topics('c#, node.js'), ['c#', 'node.js']);
});
test('drops filler words, but not when nothing else is left', () => {
  assert.deepEqual(topics('latest AI updates'), ['latest ai updates']); // YouTube searches the full phrase
  assert.equal(withoutFiller('latest ai updates'), 'ai');
  assert.equal(withoutFiller('updates'), 'updates');
});
test('removes repeats and keeps at most four', () => {
  assert.deepEqual(parseTopics('ai, AI, a, b, c, d'), { topics: ['ai', 'a', 'b', 'c'], dropped: ['d'] });
});
test('accepts other scripts', () => assert.deepEqual(topics('कृत्रिम, 人工智能'), ['कृत्रिम', '人工智能']));
test('rejects input with nothing to search for', () => {
  for (const bad of ['', '  ', ', #', '!!!']) assert.throws(() => parseTopics(bad), { status: 400 });
});
test('rejects very long input', () => assert.throws(() => parseTopics('a'.repeat(201)), { status: 400 }));
