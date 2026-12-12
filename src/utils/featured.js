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

const pullSchema = z.union([
  z.object({
    repo: optionalText,
    number: z.number().int().positive(),
    title: z.string().trim().min(1),
  }),
  z.object({
    repo: optionalText,
    commit: z.string().trim().regex(/^[0-9a-f]{40}$/),
    title: z.string().trim().min(1),
  }),
]);

const notableSchema = z.object({
  name: z.string().trim().min(1),
  repo: z.string().trim().min(1),
  url: optionalText,
  description: optionalText,
  showStars: z.boolean().optional(),
  pulls: z.array(pullSchema).optional(),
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

const toPull = (projectRepo, { repo = projectRepo, number, commit, title }) => {
  const prefix = repo === projectRepo ? '' : repo.split('/')[1];
  if (commit) return { label: `${prefix && `${prefix}@`}${commit.slice(0, 7)}`, title, url: `https://github.com/${repo}/commit/${commit}` };
  return { label: `${prefix}#${number}`, title };
};

const searchesFor = ({ projectRepo, pulls, pullRequestSearch }) => {
  if (!pullRequestSearch) return [];
  const query = new URLSearchParams({ q: pullRequestSearch }).toString();
  const withPulls = pulls.filter((pull) => pull.number !== undefined).map(({ repo = projectRepo }) => repo);
  return [...new Set([projectRepo, ...withPulls])].filter((repo) => withPulls.includes(repo)).map((repo) => ({
    repo,
    url: `https://github.com/${repo}/pulls?${query}`,
  }));
};

export const notableProjects = ({ entries, repos, pullRequestSearch }) =>
  entries.map((entry) => {
    const details = detailsFor(repos, entry.repo);
    const description = entry.description ?? details?.description;
    return {
      key: entry.repo,
      name: entry.name,
      url: entry.url ?? details?.url ?? `https://github.com/${entry.repo}`,
      description: description ? firstSentence(description) : null,
      stars: entry.showStars === false ? null : (details?.stars ?? null),
      pulls: (entry.pulls ?? []).map((pull) => toPull(entry.repo, pull)),
      searches: searchesFor({ projectRepo: entry.repo, pulls: entry.pulls ?? [], pullRequestSearch }),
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
