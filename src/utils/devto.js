const DEVTO_API = 'https://dev.to/api';

export const DEVTO_USERNAME = 'ashish-codejourney';

export const DEVTO_OVERRIDES = {
  5134765: 'jvm-llm-gateway',
  4311008: 'astro-7-satteri-silent-bugs',
  4271844: 'oracle-cloud-free-vps-from-india',
  4158532: 'dot-files-two-years-later',
  3959643: 'oss-mumbai-2026',
  3234721: 'using-google-sheets-as-a-cms',
  3053198: 'the-ai-testing-paradox',
  2976353: 'my-hacktoberfest-2025-journey',
  2721435: 'crafting-code-with-intent',
  2085860: 'mastering-junit-techniques',
  1953878: 'the-hidden-dangers-of-programming',
  1944662: 'why-beginners-fail-coding-tests',
  1925560: 'functional-programming-meets-tdd',
  1903677: 'does-test-driven-development-weaken-debugging-skills',
  1900100: 'dotfiles-the-developer-secret-to-the-perfect-setup',
  1894274: 'webhooks-the-secret-sauce',
  1894271: 'renaming-bugs-as-unwritten-test-cases',
};

const normaliseTitle = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const slugFromPath = (path) => path.split('/').filter(Boolean).pop();

const SUMMARY_LIMIT = 200;

const isProseLine = (line) => line.trim() !== '' && !/^\s*(#|!\[|<|```|---|\*\*[^*]+\*\*\s*$)/.test(line);

const plainText = (markdown) =>
  markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const cutAtWord = (text) => `${text.slice(0, SUMMARY_LIMIT).replace(/\s+\S*$/, '')}…`;

const CLAUSE_BREAK = /\s*[:;—]\s/g;

const cutAtClause = (text) => {
  const breaks = [...text.slice(0, SUMMARY_LIMIT).matchAll(CLAUSE_BREAK)];
  const last = breaks.at(-1);
  return last ? `${text.slice(0, last.index)}.` : cutAtWord(text);
};

const SENTENCE_BREAK = /(?<=[.!?])\s+(?=[\p{Lu}\p{N}"'“‘])/u;

const summaryFromBody = (body) => {
  const prose = plainText(body.split('\n').filter(isProseLine).join('\n')).replace(/\s[.!?]+(?=\s|$)/g, '');
  const sentences = prose
    .split(SENTENCE_BREAK)
    .map((sentence) => sentence.trim())
    .filter((sentence) => /\p{L}/u.test(sentence));
  const [first = ''] = sentences;
  if (first.length > SUMMARY_LIMIT) return cutAtClause(first);


  const lengths = sentences.map((_, index) => sentences.slice(0, index + 1).join(' ').length);
  const fitting = lengths.findIndex((length) => length > SUMMARY_LIMIT);
  return sentences.slice(0, fitting === -1 ? sentences.length : fitting).join(' ');
};

const isAutoExcerpt = (description) => description?.endsWith('...') ?? false;

export const toPostEntry = (article, body, id = slugFromPath(article.path)) => ({
  id,
  data: {
    title: article.title,
    date: article.published_at.slice(0, 10),
    description: isAutoExcerpt(article.description) ? summaryFromBody(body) : article.description,
    tags: article.tag_list,
  },
  body,
});

const UPLOAD_URL = String.raw`https://dev-to-uploads\.s3(?:\.[a-z0-9-]+)?\.amazonaws\.com/[^\s)"']+`;
const MARKDOWN_IMAGE = new RegExp(String.raw`(!\[[^\]]*\]\()(${UPLOAD_URL})`, 'g');
const HTML_IMAGE = new RegExp(String.raw`(<img\b[^>]*\bsrc=")(${UPLOAD_URL})`, 'g');

const viaResizingCdn = (url) =>
  `https://media2.dev.to/dynamic/image/width=800%2Cheight=%2Cfit=scale-down%2Cgravity=auto%2Cformat=auto/${encodeURIComponent(url)}`;

export const resizeDevtoImages = (body) =>
  body
    .replace(MARKDOWN_IMAGE, (_, prefix, url) => `${prefix}${viaResizingCdn(url)}`)
    .replace(HTML_IMAGE, (_, prefix, url) => `${prefix}${viaResizingCdn(url)}`);

export const isPublishedLocally = (article, localEntries) => {
  const localIds = new Set(localEntries.map((entry) => entry.id));
  const localTitles = new Set(localEntries.map((entry) => normaliseTitle(entry.data.title)));

  return localIds.has(slugFromPath(article.path)) || localTitles.has(normaliseTitle(article.title));
};

const sleepFor = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const fetchJsonWithRetry = async (url, { fetch, headers, sleep = sleepFor, attempts = 4, delayMs = 2000 }) => {
  const response = await fetch(url, { headers });
  if (response.ok) {
    return response.json();
  }
  if (response.status === 429 && attempts > 1) {
    await sleep(delayMs);
    return fetchJsonWithRetry(url, { fetch, headers, sleep, attempts: attempts - 1, delayMs: delayMs * 2 });
  }
  throw new Error(`${response.status} from ${url}`);
};

const toEntry = (article, body, overrides) => toPostEntry(article, body, overrides[article.id] ?? slugFromPath(article.path));

const mapArticle = (fetchJson) => async (article, overrides) => {
  const { body_markdown: body } = await fetchJson(`${DEVTO_API}/articles/${article.id}`);
  return toEntry(article, body, overrides);
};

const mapSequentially = (articles, mapOne, overrides) =>
  articles.reduce(
    async (previous, article) => [...(await previous), await mapOne(article, overrides)],
    Promise.resolve([]),
  );

const ownPublishedArticles = async (fetchJson, apiKey) => {
  const articles = await fetchJson(`${DEVTO_API}/articles/me/published?per_page=1000`, { 'api-key': apiKey });
  return { articles, mapOne: async (article, overrides) => toEntry(article, article.body_markdown, overrides) };
};

const publicArticles = async (fetchJson, username) => ({
  articles: await fetchJson(`${DEVTO_API}/articles?username=${username}&per_page=1000`),
  mapOne: mapArticle(fetchJson),
});

export const loadDevtoEntries = async ({ username, apiKey, fetchJson, localEntries, overrides, snapshot, warn }) => {
  try {
    const { articles, mapOne } = apiKey ? await ownPublishedArticles(fetchJson, apiKey) : await publicArticles(fetchJson, username);
    const fresh = articles.filter((article) => !isPublishedLocally(article, localEntries));

    return await mapSequentially(fresh, mapOne, overrides);
  } catch (error) {
    warn(`dev.to articles skipped: ${error.message}`);
    return snapshot;
  }
};

export default { toPostEntry, isPublishedLocally, loadDevtoEntries, fetchJsonWithRetry, resizeDevtoImages };
