const GITHUB_API = 'https://api.github.com';

const sleepFor = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const RETRYABLE = new Set([403, 429]);

const headersFor = (token) => ({
  Accept: 'application/vnd.github+json',
  'User-Agent': 'ashishvaghela.in-build',
  'X-GitHub-Api-Version': '2022-11-28',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

export const fetchJsonWithRetry = async (url, { fetch, token, sleep = sleepFor, attempts = 3, delayMs = 5000 }) => {
  const response = await fetch(url, { headers: headersFor(token) });
  if (response.ok) {
    return response.json();
  }
  if (RETRYABLE.has(response.status) && attempts > 1) {
    await sleep(delayMs);
    return fetchJsonWithRetry(url, { fetch, token, sleep, attempts: attempts - 1, delayMs: delayMs * 2 });
  }
  throw new Error(`${response.status} from ${url}`);
};

export const repoApiUrl = (repo) => `${GITHUB_API}/repos/${repo}`;

const plainText = (text) => {
  const plain = (text ?? '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
  return plain.length > 0 ? plain : null;
};

export const toRepo = (item) => ({
  repo: item.full_name,
  url: item.html_url,
  description: plainText(item.description),
  language: item.language ?? null,
  stars: item.stargazers_count,
  topics: item.topics ?? [],
  pushedAt: item.pushed_at.slice(0, 10),
  fork: item.fork,
  archived: item.archived,
});

const canonicalRepoUrl = (url) => url.trim().toLowerCase().replace(/\.git$/, '').replace(/\/+$/, '');

export const linkForOwnRepo = ({ url, projects }) => {
  const target = canonicalRepoUrl(url);
  const project = projects.find((item) => item.github && canonicalRepoUrl(item.github) === target);
  return project ? project.href : url;
};

export const normaliseSnapshot = (snapshot) => ({ repos: Array.isArray(snapshot) ? [] : (snapshot.repos ?? []) });

const fetchRepo = async (fetchJson, repo) => toRepo(await fetchJson(repoApiUrl(repo)));

export const loadOssData = async ({ fetchJson, repos, snapshot, warn }) => {
  try {
    return { repos: await Promise.all(repos.map((repo) => fetchRepo(fetchJson, repo))) };
  } catch (error) {
    warn(`GitHub repository details skipped: ${error.message}`);
    return normaliseSnapshot(snapshot);
  }
};

const searchUrl = ({ search, repos }) =>
  `${GITHUB_API}/search/issues?${new URLSearchParams({ q: [search, ...repos.map((repo) => `repo:${repo}`)].join(' '), per_page: '100' })}`;

const toPull = (item) => ({
  repo: item.repository_url.split('/repos/')[1],
  number: item.number,
  title: item.title,
  date: (item.pull_request?.merged_at ?? item.closed_at).slice(0, 10),
});

const toCommit = ({ repo, sha }, details) => ({
  repo,
  sha,
  title: details.commit.message.split('\n')[0],
  date: details.commit.author.date.slice(0, 10),
});

const fetchPulls = async ({ fetchJson, search, repos }) =>
  search && repos.length > 0 ? (await fetchJson(searchUrl({ search, repos }))).items.map(toPull) : [];

const fetchCommit = async (fetchJson, commit) => toCommit(commit, await fetchJson(`${repoApiUrl(commit.repo)}/commits/${commit.sha}`));

export const loadContributions = async ({ fetchJson, search, repos, commits, snapshot, warn }) => {
  try {
    const [pulls, fetchedCommits] = await Promise.all([
      fetchPulls({ fetchJson, search, repos }),
      Promise.all(commits.map((commit) => fetchCommit(fetchJson, commit))),
    ]);
    return { pulls, commits: fetchedCommits };
  } catch (error) {
    warn(`GitHub contributions skipped: ${error.message}`);
    return snapshot?.contributions ?? { pulls: [], commits: [] };
  }
};

export default {
  fetchJsonWithRetry,
  repoApiUrl,
  toRepo,
  linkForOwnRepo,
  normaliseSnapshot,
  loadOssData,
  loadContributions,
};
