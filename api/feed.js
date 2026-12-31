// GET /api/feed?q=... -> the mixed feed as JSON.
// server.js uses this locally. Vercel runs it directly, because it is in the api folder.
import { parseTopics, UserError } from '../lib/topics.js';
import { getFeed } from '../lib/feed.js';

export default async function feed(request, response) {
  const send = (status, body, cache = 'no-store') => {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache });
    response.end(JSON.stringify(body));
  };
  try {
    const query = request.url.split('?')[1];
    const { topics, dropped } = parseTopics(new URLSearchParams(query).get('q') ?? '');
    const result = await getFeed(topics);
    // Vercel's shared cache keeps complete answers for 10 minutes, which saves YouTube searches.
    const complete = result.sources.every(({ error }) => !error);
    send(200, { topics, dropped, ...result }, complete ? 'public, max-age=0, s-maxage=600' : 'no-store');
  } catch (error) {
    if (error instanceof UserError) return send(error.status, { error: error.message });
    console.error(error);
    send(500, { error: 'Something went wrong on our side. Please try again.' });
  }
}
