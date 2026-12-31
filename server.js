// Runs the app on your own computer: serves the page and the feed endpoint.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import feed from './api/feed.js';

const FILES = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
};

export const server = http.createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  if (request.method === 'GET' && path === '/api/feed') return feed(request, response);
  if (request.method === 'GET' && Object.hasOwn(FILES, path)) {
    const [file, type] = FILES[path];
    const content = await readFile(new URL(`./public/${file}`, import.meta.url));
    response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    return response.end(content);
  }
  response.writeHead(404, { 'Content-Type': 'text/plain' });
  response.end('Not found.');
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.loadEnvFile(fileURLToPath(new URL('./.env', import.meta.url)));
  } catch { /* no .env file: the feed still works, without YouTube */ }
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST || 'localhost';
  server.listen(port, host, () => console.log(`Topic feed is running at http://${host}:${port}`));
}
