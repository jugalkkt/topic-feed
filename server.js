import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseTopics, UserError } from './lib/topics.js';
import { getFeed } from './lib/feed.js';

const FILES = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
};

export const server = http.createServer(async (request, response) => {
  const send = (status, type, content) => {
    response.writeHead(status, { 'Content-Type': `${type}; charset=utf-8` });
    response.end(content);
  };
  try {
    const [path, query] = request.url.split('?');
    if (request.method === 'GET' && path === '/api/feed') {
      const { topics, dropped } = parseTopics(new URLSearchParams(query).get('q') ?? '');
      return send(200, 'application/json', JSON.stringify({ topics, dropped, ...(await getFeed(topics)) }));
    }
    if (request.method === 'GET' && Object.hasOwn(FILES, path)) {
      const [file, type] = FILES[path];
      return send(200, type, await readFile(new URL(`./public/${file}`, import.meta.url)));
    }
    throw new UserError(404, 'Not found.');
  } catch (error) {
    if (!(error instanceof UserError)) console.error(error);
    const message = error instanceof UserError ? error.message : 'Something went wrong on our side. Please try again.';
    send(error.status || 500, 'application/json', JSON.stringify({ error: message }));
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.loadEnvFile(fileURLToPath(new URL('./.env', import.meta.url)));
  } catch { /* no .env file: the feed still works, without YouTube */ }
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST || 'localhost';
  server.listen(port, host, () => console.log(`Topic feed is running at http://${host}:${port}`));
}
