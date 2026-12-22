import { z } from 'astro/zod';

const SOURCE = 'content/oss.json';

const optionalText = z
  .string()
  .optional()
  .transform((value) => (value?.trim() ? value.trim() : undefined));

const entrySchema = z
  .object({
    repo: optionalText,
    name: optionalText,
    url: optionalText,
    description: optionalText,
    role: z.string().trim().min(1),
    summary: optionalText,
  })
  .refine((entry) => entry.repo || entry.name, { message: 'needs a repo or a name' });

const commitSchema = z.object({
  sha: z.string().trim().regex(/^[0-9a-f]{40}$/),
  via: z.number().int().positive().optional(),
});

const notableSchema = z.object({
  name: z.string().trim().min(1),
  repo: z.string().trim().min(1),
  url: optionalText,
  description: optionalText,
  showStars: z.boolean().optional(),
  repos: z.array(z.string().trim().min(1)).optional(),
  commits: z.array(commitSchema).optional(),
  skip: z.array(z.number().int().positive()).optional(),
});

const advisorySchema = z.object({
  id: z.string().trim().min(1),
  project: z.string().trim().min(1),
  title: z.string().trim().min(1),
  url: z.url(),
  severity: z.string().trim().min(1),
  cvss: z.number().min(0).max(10),
  cwe: z.string().trim().min(1),
  published: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  fixedIn: optionalText,
  summary: optionalText,
});

const fileSchema = z.object({
  ownProjects: z.array(entrySchema).default([]),
  contributions: z.array(entrySchema).default([]),
  notable: z.array(notableSchema).default([]),
  advisories: z.array(advisorySchema).default([]),
  pullRequestSearch: optionalText,
});

const withoutMissing = (entry) => Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined));

export const parseOssFile = (raw) => {
  if (raw === undefined) return { ownProjects: [], contributions: [], notable: [], advisories: [] };
  const result = fileSchema.safeParse(raw);
  if (!result.success) throw new Error(`${SOURCE} is invalid: ${result.error.message}`);
  return {
    ownProjects: result.data.ownProjects.map(withoutMissing),
    contributions: result.data.contributions.map(withoutMissing),
    notable: result.data.notable.map(withoutMissing),
    advisories: result.data.advisories.map(withoutMissing),
    ...(result.data.pullRequestSearch && { pullRequestSearch: result.data.pullRequestSearch }),
  };
};

export const listedRepos = ({ ownProjects, contributions, notable }) => [
  ...new Set([...ownProjects, ...contributions, ...notable].flatMap((entry) => (entry.repo ? [entry.repo] : []))),
];

const detailsFor = (repos, name) => repos.find((repo) => repo.repo.toLowerCase() === name.toLowerCase());

const fromRepo = (entry, repos) => {
  const [owner, name] = entry.repo.split('/');
  const details = detailsFor(repos, entry.repo);
  return {
    key: entry.repo,
    owner: entry.name ? null : owner,
    name: entry.name ?? name,
    url: entry.url ?? details?.url ?? `https://github.com/${entry.repo}`,
    description: entry.description ?? details?.description ?? null,
    role: entry.role,
    summary: entry.summary ?? null,
  };
};

const fromName = (entry) => ({
  key: entry.name,
  owner: null,
  name: entry.name,
  url: entry.url ?? null,
  description: entry.description ?? null,
  role: entry.role,
  summary: entry.summary ?? null,
});

export const featuredProjects = ({ entries, repos }) =>
  entries.map((entry) => (entry.repo ? fromRepo(entry, repos) : fromName(entry)));

const withFullStop = (sentence) => (/[.!?]$/.test(sentence) ? sentence : `${sentence}.`);

export const firstSentence = (text) => withFullStop(text.trim().split(/(?<=[.!?])\s+(?=[A-Z])/)[0]);

const shorten = (count, size, suffix) => `${Number((count / size).toFixed(1))}${suffix}`;

export const formatStars = (count) => {
  if (count >= 999_950) return shorten(count, 1_000_000, 'm');
  if (count >= 1000) return shorten(count, 1000, 'k');
  return String(count);
};

export const starsLabel = (count) => `${formatStars(count)} star${count === 1 ? '' : 's'}`;

export const contributionRepos = ({ notable }) => [...new Set(notable.flatMap((entry) => [entry.repo, ...(entry.repos ?? [])]))];

export const listedCommits = ({ notable }) => notable.flatMap((entry) => (entry.commits ?? []).map(({ sha }) => ({ repo: entry.repo, sha })));

const COMMIT_TYPES = 'feat|fix|docs?|chore|refactor|test|perf|build|ci|style|revert|data';
const TYPE_PREFIX = new RegExp(`^(?:${COMMIT_TYPES})(?:\\([^)]*\\))?!?:\\s*`, 'i');
const TAG_PREFIX = /^\[[^\]]+\]\s*/;
const ISSUE_SUFFIX = /\s*\(?#\d+\)?$/;

const capitalised = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export const cleanTitle = (title) => {
  const original = title.trim();
  const stripped = original.replace(TAG_PREFIX, '').replace(TYPE_PREFIX, '');
  const text = stripped.replace(ISSUE_SUFFIX, '').replaceAll('`', '').trim();
  return stripped === original ? text : capitalised(text);
};

const DEFAULT_LIMIT = 5;

const shortLabel = ({ repo, projectRepo, mark }) => `${repo === projectRepo ? '' : repo.split('/')[1]}${mark}`;

const pullItem = (projectRepo, pull) => ({
  date: pull.date,
  item: {
    label: shortLabel({ repo: pull.repo, projectRepo, mark: `#${pull.number}` }),
    title: cleanTitle(pull.title),
    url: `https://github.com/${pull.repo}/pull/${pull.number}`,
  },
});

const commitItem = ({ projectRepo, commit, fetched }) => {
  const short = commit.sha.slice(0, 7);
  return {
    date: fetched?.date ?? '',
    item: {
      label: short,
      title: fetched ? cleanTitle(fetched.title) : `Commit ${short}`,
      url: `https://github.com/${projectRepo}/commit/${commit.sha}`,
      ...(commit.via && { via: { label: `#${commit.via}`, url: `https://github.com/${projectRepo}/pull/${commit.via}` } }),
    },
  };
};

const searchesFor = ({ projectRepos, pulls, pullRequestSearch }) => {
  if (!pullRequestSearch) return [];
  const query = new URLSearchParams({ q: pullRequestSearch }).toString();
  const withPulls = new Set(pulls.map((pull) => pull.repo));
  return projectRepos.filter((repo) => withPulls.has(repo)).map((repo) => ({ repo, url: `https://github.com/${repo}/pulls?${query}` }));
};

const byNewest = (a, b) => b.date.localeCompare(a.date);

const NO_CONTRIBUTIONS = { pulls: [], commits: [] };

export const notableProjects = ({ entries, repos, contributions = NO_CONTRIBUTIONS, pullRequestSearch, limit = DEFAULT_LIMIT }) =>
  entries.map((entry) => {
    const details = detailsFor(repos, entry.repo);
    const description = entry.description ?? details?.description;
    const projectRepos = [entry.repo, ...(entry.repos ?? [])];
    const pulls = contributions.pulls.filter((pull) => projectRepos.includes(pull.repo));
    const shown = pulls.filter((pull) => !(entry.skip ?? []).includes(pull.number));
    const commits = (entry.commits ?? []).map((commit) =>
      commitItem({
        projectRepo: entry.repo,
        commit,
        fetched: contributions.commits.find((found) => found.repo === entry.repo && found.sha === commit.sha),
      }),
    );
    return {
      key: entry.repo,
      name: entry.name,
      url: entry.url ?? details?.url ?? `https://github.com/${entry.repo}`,
      description: description ? firstSentence(description) : null,
      stars: entry.showStars === false ? null : (details?.stars ?? null),
      pulls: [...shown.map((pull) => pullItem(entry.repo, pull)), ...commits]
        .toSorted(byNewest)
        .slice(0, limit)
        .map(({ item }) => item),
      searches: searchesFor({ projectRepos, pulls, pullRequestSearch }),
    };
  });

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

const countOf = (count, word) => `${NUMBER_WORDS[count] ?? count} ${word}${count === 1 ? '' : 's'}`;

export const contributingLede = ({ core, notable }) => {
  const asCore = `as a core contributor to ${countOf(core, 'project')}`;
  if (core > 0 && notable > 0) {
    return `I contribute to open source regularly: ${asCore}, and with changes merged into some well-known ones.`;
  }
  if (core > 0) return `I contribute to open source regularly, ${asCore}.`;
  if (notable > 0) return 'I contribute to open source regularly, with changes merged into some well-known projects.';
  return null;
};
