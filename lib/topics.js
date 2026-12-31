// Turns what the user typed into a short list of keywords.
const MAX_TOPICS = 4; // Mastodon's default limit per request
const MAX_LENGTH = 200;
const FILLER = new Set(['latest', 'newest', 'recent', 'updates']); // the feed is always recent

/** An error whose message is safe and useful to show to the user. */
export class UserError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** "latest ai updates" -> "ai", for platforms that match words literally. */
export function withoutFiller(topic) {
  return topic.split(' ').filter((word) => !FILLER.has(word)).join(' ') || topic;
}

/** "latest AI updates, #robots" -> { topics: ['latest ai updates', 'robots'], dropped: [] } */
export function parseTopics(text) {
  if (text.length > MAX_LENGTH) throw new UserError(400, 'That is too long. Try a few short keywords.');
  const topics = text.toLowerCase()
    .split(/,|#(?=[\p{L}\p{N}])/u) // a comma, or a # that starts a tag (but not "c#")
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .filter((topic) => /[\p{L}\p{N}]/u.test(topic));
  const unique = [...new Set(topics)];
  if (!unique.length) throw new UserError(400, 'Enter at least one keyword or tag, such as "AI" or "#climate".');
  return { topics: unique.slice(0, MAX_TOPICS), dropped: unique.slice(MAX_TOPICS) };
}
