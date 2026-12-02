import test from 'node:test';
import assert from 'node:assert/strict';
import devto from '../src/utils/devto.js';

const { toPostEntry, isPublishedLocally, loadDevtoEntries, fetchJsonWithRetry } = devto;

const USERNAME = 'ashish-codejourney';

const article = (overrides = {}) => ({
  id: 4158532,
  title: 'Dot files two years later...',
  description: 'Shell config after two years',
  published_at: '2026-07-16T12:35:21Z',
  path: `/${USERNAME}/dot-files-two-years-later-2d1o`,
  tag_list: ['dotfiles', 'linux'],
  cover_image: 'https://media.dev.to/banner.png',
  ...overrides,
});

const localPost = (id, title) => ({ id, data: { title } });

const DEVTO_OVERRIDES = { 4158532: 'dot-files-two-years-later' };

test('toPostEntry maps a dev.to article onto the technical post shape', () => {
  assert.deepEqual(toPostEntry(article(), '# Body'), {
    id: 'dot-files-two-years-later-2d1o',
    data: {
      title: 'Dot files two years later...',
      date: '2026-07-16',
      description: 'Shell config after two years',
      tags: ['dotfiles', 'linux'],
    },
    body: '# Body',
  });
});

test('toPostEntry uses the given id so mapped articles keep their existing URL', () => {
  const entry = toPostEntry(article(), 'Body', 'dot-files-two-years-later');

  assert.equal(entry.id, 'dot-files-two-years-later');
});

test('toPostEntry does not carry the dev.to cover image over as a banner', () => {
  const entry = toPostEntry(article({ cover_image: 'https://media.dev.to/banner.png' }), 'Body');

  assert.equal(entry.data.banner, undefined);
});

test('isPublishedLocally treats a title differing only in case and punctuation as published', () => {
  const local = [localPost('astro-7-satteri-silent-bugs', "Astro 7 Renders Your Display Maths as a Code Block, and Won't Tell You")];
  const remote = article({
    title: "Astro 7 renders your display maths as a code block, and won't tell you",
    path: `/${USERNAME}/astro-7-renders-your-display-maths-cp0`,
  });

  assert.equal(isPublishedLocally(remote, local), true);
});

test('isPublishedLocally is false for a dev.to article with no local counterpart', () => {
  const local = [localPost('linux-terminal-setup', 'My Linux Terminal Setup')];

  assert.equal(isPublishedLocally(article(), local), false);
});

test('loadDevtoEntries returns only dev.to articles not already published locally', async () => {
  const brandNew = article({
    id: 5000001,
    title: 'Brand new article',
    path: `/${USERNAME}/brand-new-article-x1y2`,
  });
  const fetchJson = async (url) => {
    if (url.startsWith('https://dev.to/api/articles?')) {
      return [article(), brandNew];
    }
    return { body_markdown: 'Fresh body' };
  };
  const local = [localPost('linux-terminal-setup', 'My Linux Terminal Setup'), localPost('x', 'Brand new article')];

  const entries = await loadDevtoEntries({
    username: USERNAME,
    fetchJson,
    localEntries: local,
    overrides: DEVTO_OVERRIDES,
    snapshot: [],
    warn: () => {},
  });

  assert.deepEqual(
    entries.map((entry) => [entry.id, entry.body]),
    [
      ['dot-files-two-years-later', 'Fresh body'],
    ],
  );
});

test('loadDevtoEntries gives mapped articles their local id and unmapped ones their dev.to slug', async () => {
  const unmapped = article({
    id: 5000001,
    title: 'Brand new article',
    path: `/${USERNAME}/brand-new-article-x1y2`,
  });
  const fetchJson = async (url) =>
    url.startsWith('https://dev.to/api/articles?') ? [article(), unmapped] : { body_markdown: 'Body' };

  const entries = await loadDevtoEntries({
    username: USERNAME,
    fetchJson,
    localEntries: [],
    overrides: DEVTO_OVERRIDES,
    snapshot: [],
    warn: () => {},
  });

  assert.deepEqual(
    entries.map((entry) => entry.id),
    ['dot-files-two-years-later', 'brand-new-article-x1y2'],
  );
});

test('loadDevtoEntries falls back to the snapshot and warns when dev.to is unreachable', async () => {
  const warnings = [];
  const snapshot = [{ id: 'cached-post', data: { title: 'Cached' }, body: 'Old body' }];

  const entries = await loadDevtoEntries({
    username: USERNAME,
    fetchJson: async () => {
      throw new Error('network down');
    },
    localEntries: [],
    overrides: {},
    snapshot,
    warn: (message) => warnings.push(message),
  });

  assert.deepEqual(entries, snapshot);
  assert.deepEqual(warnings, ['dev.to articles skipped: network down']);
});

test('with an API key, loadDevtoEntries reads your own published articles, bypassing the stale public cache', async () => {
  const requests = [];
  const fetchJson = async (url, headers) => {
    requests.push([url, headers]);
    return [{ ...article(), body_markdown: 'Body from my published list' }];
  };

  const entries = await loadDevtoEntries({
    username: USERNAME,
    apiKey: 'secret-key',
    fetchJson,
    localEntries: [],
    overrides: DEVTO_OVERRIDES,
    snapshot: [],
    warn: () => {},
  });

  assert.deepEqual(
    entries.map((entry) => [entry.id, entry.body]),
    [['dot-files-two-years-later', 'Body from my published list']],
  );
  assert.deepEqual(requests, [
    ['https://dev.to/api/articles/me/published?per_page=1000', { 'api-key': 'secret-key' }],
  ]);
});

test('fetchJsonWithRetry sends the given headers with every request, retries included', async () => {
  const statuses = [429, 200];
  const sentHeaders = [];
  const fetch = async (_url, init) => {
    sentHeaders.push(init?.headers);
    const status = statuses.shift();
    return { ok: status === 200, status, json: async () => [] };
  };

  await fetchJsonWithRetry('https://dev.to/api/articles/me/published', {
    fetch,
    headers: { 'api-key': 'secret-key' },
    sleep: async () => {},
  });

  assert.deepEqual(sentHeaders, [{ 'api-key': 'secret-key' }, { 'api-key': 'secret-key' }]);
});

test('fetchJsonWithRetry retries a rate-limited request until it succeeds', async () => {
  const statuses = [429, 429, 200];
  const requested = [];
  const sleeps = [];
  const fetch = async (url) => {
    requested.push(url);
    const status = statuses.shift();
    return {
      ok: status === 200,
      status,
      json: async () => ({ ok: true }),
    };
  };

  const result = await fetchJsonWithRetry('https://dev.to/api/articles', {
    fetch,
    sleep: async (ms) => sleeps.push(ms),
  });

  assert.deepEqual(result, { ok: true });
  assert.equal(requested.length, 3);
  assert.equal(sleeps.length, 2);
});

test('fetchJsonWithRetry throws on a non-rate-limit error without retrying', async () => {
  const fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });

  await assert.rejects(
    fetchJsonWithRetry('https://dev.to/api/articles', { fetch, sleep: async () => {} }),
    /500 from https:\/\/dev\.to\/api\/articles/,
  );
});

const resized = (url) =>
  `https://media2.dev.to/dynamic/image/width=800%2Cheight=%2Cfit=scale-down%2Cgravity=auto%2Cformat=auto/${encodeURIComponent(url)}`;

test('resizeDevtoImages serves markdown images through the dev.to resizing CDN', () => {
  const url = 'https://dev-to-uploads.s3.amazonaws.com/uploads/articles/abc.png';
  assert.equal(devto.resizeDevtoImages(`Intro\n\n![The pipeline](${url})\n`), `Intro\n\n![The pipeline](${resized(url)})\n`);
});

test('resizeDevtoImages handles regional upload buckets and HTML img tags', () => {
  const url = 'https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/x.gif';
  assert.equal(devto.resizeDevtoImages(`<img src="${url}" alt="x">`), `<img src="${resized(url)}" alt="x">`);
});

test('resizeDevtoImages leaves links and images hosted elsewhere untouched', () => {
  const body = [
    '![Logo](https://example.com/logo.png)',
    '[the raw file](https://dev-to-uploads.s3.amazonaws.com/uploads/articles/raw.png)',
  ].join('\n');
  assert.equal(devto.resizeDevtoImages(body), body);
});

const summaryOf = (description, body) => toPostEntry(article({ description }), body).data.description;

test('a hand-written dev.to description is kept as it is', () => {
  assert.equal(summaryOf('Shell config after two years', 'Anything.'), 'Shell config after two years');
});

test('an auto-cut dev.to description is replaced by whole sentences from the post, skipping images and headings', () => {
  const body = [
    '',
    '![Astro 7 Sätteri](https://dev-to-uploads.s3.amazonaws.com/x.png)',
    '',
    '## Intro',
    '',
    'Astro 7 ships [Sätteri](https://satteri.bruits.org), a **Markdown** engine written in `Rust`. It',
    'is genuinely fast. The Astro team measured over a hundred real sites, large and small, and every single one of them built faster, some by an order of magnitude.',
  ].join('\n');
  assert.equal(
    summaryOf('Astro 7 ships Sätteri, a Markdown engine written in Rust. It is genuinely fast. The Astro...', body),
    'Astro 7 ships Sätteri, a Markdown engine written in Rust. It is genuinely fast.',
  );
});

test('summaries stop at 200 characters, at a sentence end when possible', () => {
  const sentence = 'This sentence is exactly fifty characters long, ok.';
  const summary = summaryOf('Cut...', `${sentence} ${sentence} ${sentence} ${sentence} ${sentence}`);
  assert.equal(summary, `${sentence} ${sentence} ${sentence}`);
});

test('a first sentence longer than 200 characters is cut at a word and marked with an ellipsis', () => {
  const words = Array.from({ length: 60 }, () => 'word').join(' ');
  const summary = summaryOf('Cut...', `${words}.`);
  assert.ok(summary.length <= 201);
  assert.match(summary, /word…$/);
});

test('a long first sentence ends at its last clause break that fits, as a whole sentence', () => {
  const list = Array.from({ length: 30 }, (_, index) => `item ${index}`).join(', ');
  const summary = summaryOf('Cut...', `Most teams end up writing the same plumbing again and again: ${list}.`);
  assert.equal(summary, 'Most teams end up writing the same plumbing again and again.');
});

test('stray punctuation and bold-only title lines are not used as the summary', () => {
  assert.equal(
    summaryOf('Cut...', '**The Code Crusaders Story**\nThere was a team of superheroes. ?\n\nMore.'),
    'There was a team of superheroes. More.',
  );
});

test('dots inside code or brackets do not end a sentence', () => {
  assert.equal(
    summaryOf('Cut...', 'It had everything. `.bashrc`. `.vimrc`. A section on tmux.'),
    'It had everything. .bashrc. .vimrc. A section on tmux.',
  );
  assert.equal(
    summaryOf('Cut...', 'Dotfiles start with a dot (.). They are usually hidden.'),
    'Dotfiles start with a dot (.). They are usually hidden.',
  );
});
