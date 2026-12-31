const $ = (id) => document.getElementById(id);

let lastText = null; // stops Enter + leaving the box from loading the same feed twice
let running = null;  // AbortController of the load in progress

// textContent, never innerHTML: posts are untrusted
function el(tag, text, props = {}) {
  const node = Object.assign(document.createElement(tag), props);
  if (text) node.textContent = text;
  return node;
}

function setStatus(lines, { retry = false } = {}) {
  $('status').replaceChildren(...lines.map(({ text, error }) => el('p', text, { className: error ? 'error' : '' })));
  $('retry').hidden = !retry;
}

function timeAgo(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function mediaFor({ media, text, platform, url }) {
  if (!media) return null;
  if (media.type === 'image') {
    const image = el('img', '', { className: 'media', src: media.src, alt: media.alt, loading: 'lazy' });
    image.addEventListener('error', () => image.remove());
    return image;
  }
  if (media.type === 'video') {
    const video = el('video', '', { className: 'media', src: media.src, controls: true, preload: 'none', title: media.alt });
    if (media.poster) video.poster = media.poster;
    return video;
  }
  if (media.type === 'linked-video') {
    const link = el('a', '', { className: 'media linked-video', href: url, target: '_blank', rel: 'noopener' });
    link.append(
      el('img', '', { src: media.poster, alt: media.alt, loading: 'lazy' }),
      el('span', '▶', { className: 'play', ariaHidden: 'true' }),
      el('span', `Watch on ${platform}`, { className: 'watch' }),
    );
    return link;
  }
  // YouTube's player is heavy, so it loads only when the video is played.
  const button = el('button', '', { type: 'button', className: 'media youtube', ariaLabel: `Play ${text}` });
  button.append(el('img', '', { src: media.poster, alt: '', loading: 'lazy' }), el('span', '▶', { className: 'play' }));
  button.addEventListener('click', () => button.replaceWith(el('iframe', '', {
    className: 'media youtube', src: `${media.src}?autoplay=1`, title: text, allow: 'autoplay; encrypted-media; fullscreen', allowFullscreen: true,
  })));
  return button;
}

function card(item) {
  const article = el('article');
  const media = mediaFor(item);
  const body = el('div', '', { className: 'body' });
  const creator = el('div', '', { className: 'creator' });
  creator.append(el('span', item.platform, { className: `platform ${item.platform}` }), el('strong', item.creator));
  if (item.handle) creator.append(el('span', item.handle, { className: 'handle' }));
  const meta = el('div', '', { className: 'meta' });
  meta.append(
    el('time', timeAgo(item.publishedAt), { dateTime: item.publishedAt, title: new Date(item.publishedAt).toLocaleString() }),
    ' · ',
    el('a', `View on ${item.platform}`, { href: item.url, target: '_blank', rel: 'noopener' }),
  );
  body.append(creator);
  if (item.text) body.append(el('p', item.text, { className: item.platform === 'YouTube' ? 'text' : 'text long' }));
  body.append(meta);
  if (media) article.append(media);
  article.append(body);
  return article;
}

function showFeed({ topics, dropped, items, sources }) {
  $('feed').replaceChildren(...items.map(card));
  const counts = sources.filter((s) => s.count).map((s) => `${s.name} ${s.count}`).join(', ');
  const failed = sources.filter((s) => s.error);
  const lines = [];
  if (items.length) lines.push({ text: `Showing “${topics.join('” or “')}”. Found: ${counts}.` });
  else if (failed.length < sources.length) lines.push({ text: `No recent posts found for “${topics.join('” or “')}”. Try another keyword.` });
  if (dropped.length) lines.push({ text: `Up to ${topics.length} keywords at a time. Not used: ${dropped.join(', ')}.` });
  for (const { error, staleSince } of failed) {
    const copy = staleSince ? ` Showing a copy saved at ${new Date(staleSince).toLocaleTimeString()}.` : '';
    lines.push({ text: error + copy, error: true });
  }
  setStatus(lines, { retry: failed.length > 0 });
}

// ---- Load: runs whenever the keywords change
async function load({ force = false } = {}) {
  const text = $('topics').value.trim();
  if (text === lastText && !force) return;
  lastText = text;
  history.replaceState(null, '', `?${new URLSearchParams({ q: text })}`); // so a reload keeps this topic
  running?.abort();
  const mine = running = new AbortController();
  $('feed').classList.add('loading');
  setStatus([{ text: 'Loading…' }]);
  try {
    let response, data;
    try {
      response = await fetch(`/api/feed?${new URLSearchParams({ q: text })}`, { signal: mine.signal });
      data = await response.json();
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw Object.assign(new Error("Couldn't reach the server. Check your connection and try again."), { retry: true });
    }
    if (!response.ok) throw Object.assign(new Error(data.error), { retry: response.status >= 500 });
    showFeed(data);
    scrollTo(0, 0);
  } catch (error) {
    if (error.name === 'AbortError') return; // newer keywords replaced these
    $('feed').replaceChildren();
    setStatus([{ text: error.message, error: true }], { retry: error.retry });
  } finally {
    if (running === mine) $('feed').classList.remove('loading');
  }
}

// "change" fires on Enter or when leaving the box, not on every keystroke.
$('topics').addEventListener('change', () => load());
$('form').addEventListener('submit', (event) => { event.preventDefault(); load(); });
$('retry').addEventListener('click', () => load({ force: true }));

// After a reload, search again for the topic in the page address. A first visit starts empty.
$('topics').value = new URLSearchParams(location.search).get('q') ?? '';
if ($('topics').value) load();
