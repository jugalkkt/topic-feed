// Asks every platform at once and mixes the answers into one feed.
import { SOURCES } from './sources.js';
import { UserError } from './topics.js';

const CACHE_MS = 10 * 60 * 1000;
const CACHE_ENTRIES = 200;

const cache = new Map();
export const clearCache = () => cache.clear();

/** Never throws: a platform that fails returns its older copy or nothing, plus the reason. */
async function loadSource({ name, load }, topics) {
  const key = JSON.stringify([name, ...topics.toSorted()]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.savedAt < CACHE_MS) return { name, items: hit.items, error: null, staleSince: null };
  try {
    const items = (await load(topics)).toSorted((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    cache.delete(key);
    cache.set(key, { items, savedAt: Date.now() });
    if (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value);
    return { name, items, error: null, staleSince: null };
  } catch (error) {
    console.warn(`${name} failed:`, error.message);
    return {
      name,
      items: hit?.items ?? [],
      error: error instanceof UserError ? error.message : `${name} is not responding right now.`,
      staleSince: hit?.savedAt ?? null,
    };
  }
}

/** Platforms take turns, so a busy one cannot bury the others. Repeated text is shown once. */
function mix(lists) {
  const seen = new Set();
  const mixed = [];
  for (let i = 0; i < Math.max(...lists.map((list) => list.length)); i++) {
    for (const list of lists) {
      const item = list[i];
      if (!item) continue;
      const text = item.text.toLowerCase().replace(/\s+/g, ' ').trim();
      if (text && seen.has(text)) continue;
      seen.add(text);
      mixed.push(item);
    }
  }
  return mixed;
}

export async function getFeed(topics, sources = SOURCES) {
  const loaded = await Promise.all(sources.map((source) => loadSource(source, topics)));
  return {
    items: mix(loaded.map(({ items }) => items)),
    sources: loaded.map(({ name, items, error, staleSince }) => ({ name, count: items.length, error, staleSince })),
  };
}
