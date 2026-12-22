import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOssFile,
  featuredProjects,
  listedRepos,
  notableProjects,
  formatStars,
  starsLabel,
  firstSentence,
  contributingLede,
  contributionRepos,
  listedCommits,
  cleanTitle,
} from '../src/utils/featured.js';

const SUMMARY = 'I own the documentation and fix bugs in the code.';

const listing = ({ repo = 'christianhujer/aceunit', name, url, description, role = 'Core contributor', summary = SUMMARY } = {}) => ({
  repo,
  name,
  url,
  description,
  role,
  summary,
});

const ossFile = ({ ownProjects = [listing({ repo: 'Ashish-CodeJourney/satteri-plugins', role: 'Creator and maintainer' })], contributions = [listing()] } = {}) => ({
  ownProjects,
  contributions,
});

const repoDetails = ({ name = 'christianhujer/aceunit', description = 'A comfortable C unit test framework.' } = {}) => ({
  repo: name,
  url: `https://github.com/${name}`,
  description,
  language: 'C',
  stars: 51,
  topics: [],
  pushedAt: '2026-10-01',
  fork: false,
  archived: false,
});

const project = ({
  key = 'christianhujer/aceunit',
  owner = 'christianhujer',
  name = 'aceunit',
  url = 'https://github.com/christianhujer/aceunit',
  description = 'A comfortable C unit test framework.',
  role = 'Core contributor',
  summary = SUMMARY,
} = {}) => ({ key, owner, name, url, description, role, summary });

const onlyContribution = (overrides) => parseOssFile(ossFile({ ownProjects: [], contributions: [listing(overrides)] })).contributions;

test('parseOssFile reads my own projects and my contributions in file order', () => {
  const file = parseOssFile(
    ossFile({ contributions: [listing(), listing({ repo: '', name: 'ReqCover', url: 'https://reqcover.dev' })] }),
  );

  assert.deepEqual(file.ownProjects.map((entry) => entry.repo), ['Ashish-CodeJourney/satteri-plugins']);
  assert.deepEqual(file.contributions.map((entry) => entry.repo ?? entry.name), ['christianhujer/aceunit', 'ReqCover']);
});

test('parseOssFile treats blank text fields as missing', () => {
  const [entry] = onlyContribution({ repo: '', name: 'ReqCover', url: ' ', summary: '' });

  assert.deepEqual(entry, { name: 'ReqCover', role: 'Core contributor' });
});

test('parseOssFile treats a missing list as empty', () => {
  assert.deepEqual(parseOssFile({ contributions: [listing()] }).ownProjects, []);
});

test('parseOssFile gives empty lists when there is no file', () => {
  assert.deepEqual(parseOssFile(undefined), { ownProjects: [], contributions: [], notable: [], advisories: [] });
});

test('parseOssFile rejects an entry with neither a repository nor a name', () => {
  assert.throws(() => parseOssFile(ossFile({ contributions: [listing({ repo: '', name: '' })] })), /content\/oss\.json/);
});

test('parseOssFile rejects an entry without a role', () => {
  assert.throws(() => parseOssFile({ contributions: [{ repo: 'a/b' }] }), /content\/oss\.json/);
});

test('listedRepos gives every GitHub repository named in the file, once each', () => {
  const file = parseOssFile(
    ossFile({ contributions: [listing(), listing({ repo: '', name: 'ReqCover' }), listing({ repo: 'Ashish-CodeJourney/satteri-plugins' })] }),
  );

  assert.deepEqual(listedRepos(file), ['Ashish-CodeJourney/satteri-plugins', 'christianhujer/aceunit']);
});

test('featuredProjects describes a repository from its GitHub details with my role and summary', () => {
  assert.deepEqual(featuredProjects({ entries: onlyContribution(), repos: [repoDetails()] }), [project()]);
});

test('featuredProjects prefers the name, url and description written in the file', () => {
  const entries = onlyContribution({ name: 'AceUnit', url: 'https://aceunit.org', description: 'Unit testing for embedded C.' });

  assert.deepEqual(featuredProjects({ entries, repos: [repoDetails()] }), [
    project({ owner: null, name: 'AceUnit', url: 'https://aceunit.org', description: 'Unit testing for embedded C.' }),
  ]);
});

test('featuredProjects matches repository details regardless of letter case', () => {
  const [result] = featuredProjects({ entries: onlyContribution({ repo: 'ChristianHujer/AceUnit' }), repos: [repoDetails()] });

  assert.equal(result.description, 'A comfortable C unit test framework.');
});

test('featuredProjects still lists a repository whose details are missing, linking to it on GitHub', () => {
  const entries = onlyContribution({ repo: 'felixicaza/satteri-plugins', role: 'Contributor', summary: '' });

  assert.deepEqual(featuredProjects({ entries, repos: [] }), [
    project({
      key: 'felixicaza/satteri-plugins',
      owner: 'felixicaza',
      name: 'satteri-plugins',
      url: 'https://github.com/felixicaza/satteri-plugins',
      description: null,
      role: 'Contributor',
      summary: null,
    }),
  ]);
});

test('featuredProjects lists a project without a repository by its name, unlinked when there is no url', () => {
  const entries = onlyContribution({ repo: '', name: 'ReqCover', url: '' });

  assert.deepEqual(featuredProjects({ entries, repos: [] }), [
    project({ key: 'ReqCover', owner: null, name: 'ReqCover', url: null, description: null }),
  ]);
});

test('featuredProjects keeps the file order', () => {
  const entries = parseOssFile(ossFile({ contributions: [listing({ repo: 'z/last' }), listing({ repo: 'a/first' })] })).contributions;

  assert.deepEqual(featuredProjects({ entries, repos: [] }).map((item) => item.key), ['z/last', 'a/first']);
});

const notable = ({ name = 'WireMock', repo = 'wiremock/wiremock', url = 'https://wiremock.org', description, showStars, repos, commits } = {}) => ({
  name,
  repo,
  url,
  description,
  showStars,
  repos,
  commits,
});

const notableFile = (entries) => parseOssFile({ ...ossFile(), notable: entries });

test('parseOssFile reads the notable projects in file order', () => {
  const file = notableFile([notable(), notable({ name: 'Zod', repo: 'colinhacks/zod', url: 'https://zod.dev' })]);

  assert.deepEqual(file.notable, [
    { name: 'WireMock', repo: 'wiremock/wiremock', url: 'https://wiremock.org' },
    { name: 'Zod', repo: 'colinhacks/zod', url: 'https://zod.dev' },
  ]);
});

test('parseOssFile needs a name and a repository for every notable project', () => {
  assert.throws(() => notableFile([notable({ name: '' })]), /content\/oss\.json/);
  assert.throws(() => notableFile([notable({ repo: '' })]), /content\/oss\.json/);
});

test('parseOssFile treats missing notable projects as none', () => {
  assert.deepEqual(parseOssFile(ossFile()).notable, []);
});

test('listedRepos includes the notable repositories', () => {
  const file = notableFile([notable()]);

  assert.deepEqual(listedRepos(file), ['Ashish-CodeJourney/satteri-plugins', 'christianhujer/aceunit', 'wiremock/wiremock']);
});

test('notableProjects names and links each project with the first sentence of its GitHub description and its stars', () => {
  const repos = [{ ...repoDetails({ name: 'mdn/content', description: 'The official source for MDN content. Home to 14,000 pages.' }), stars: 11120 }];
  const file = notableFile([notable({ name: 'MDN Web Docs', repo: 'mdn/content', url: 'https://developer.mozilla.org' })]);

  assert.deepEqual(notableProjects({ entries: file.notable, repos }), [
    {
      key: 'mdn/content',
      name: 'MDN Web Docs',
      url: 'https://developer.mozilla.org',
      description: 'The official source for MDN content.',
      stars: 11120,
      pulls: [],
      searches: [],
    },
  ]);
});

test('notableProjects prefers a description written in the file', () => {
  const file = notableFile([notable({ repo: 'akash-network/website', description: 'Decentralised cloud compute marketplace.' })]);

  const [result] = notableProjects({ entries: file.notable, repos: [repoDetails({ name: 'akash-network/website' })] });

  assert.equal(result.description, 'Decentralised cloud compute marketplace.');
});

test('notableProjects still lists a project whose details are missing', () => {
  const file = notableFile([notable({ url: '' })]);

  assert.deepEqual(notableProjects({ entries: file.notable, repos: [] }), [
    { key: 'wiremock/wiremock', name: 'WireMock', url: 'https://github.com/wiremock/wiremock', description: null, stars: null, pulls: [], searches: [] },
  ]);
});

test('notableProjects keeps the file order', () => {
  const file = notableFile([notable({ repo: 'z/last' }), notable({ repo: 'a/first' })]);

  assert.deepEqual(notableProjects({ entries: file.notable, repos: [] }).map((item) => item.key), ['z/last', 'a/first']);
});

const SEARCH = 'is:pr is:merged author:someone';

const SHA = '041658618193b81f20dcfaf965cfe77853a7f76b';

const mergedPull = ({ repo = 'jobrunr/jobrunr', number = 1634, title = 'fix(core): reject combining scheduleAt and scheduleIn', date = '2026-10-27' } = {}) => ({
  repo,
  number,
  title,
  date,
});

const mergedCommit = ({ repo = 'colinhacks/zod', sha = SHA, title = 'feat(lang): Added Gujarati locale', date = '2026-08-28' } = {}) => ({
  repo,
  sha,
  title,
  date,
});

const contributionsOf = ({ pulls = [], commits = [] } = {}) => ({ pulls, commits });

const projectFor = ({ entry, contributions, pullRequestSearch = SEARCH, limit }) =>
  notableProjects({ entries: notableFile([entry]).notable, repos: [], contributions, pullRequestSearch, limit })[0];

test('parseOssFile reads the pull request search written in the file', () => {
  assert.equal(parseOssFile({ ...ossFile(), pullRequestSearch: ` ${SEARCH} ` }).pullRequestSearch, SEARCH);
});

test('parseOssFile reads extra repositories and commits for a notable project', () => {
  const [entry] = notableFile([
    notable({ repo: 'akash-network/website', repos: ['akash-network/awesome-akash'], commits: [{ sha: SHA, via: 3731 }] }),
  ]).notable;

  assert.deepEqual(entry.repos, ['akash-network/awesome-akash']);
  assert.deepEqual(entry.commits, [{ sha: SHA, via: 3731 }]);
});

test('parseOssFile needs a full commit hash for every listed commit', () => {
  assert.throws(() => notableFile([notable({ commits: [{ sha: 'abc123' }] })]), /content\/oss\.json/);
});

test('contributionRepos lists every repository whose pull requests are fetched, once each', () => {
  const file = notableFile([
    notable({ repo: 'akash-network/website', repos: ['akash-network/awesome-akash'] }),
    notable({ repo: 'jobrunr/jobrunr' }),
    notable({ repo: 'jobrunr/jobrunr' }),
  ]);

  assert.deepEqual(contributionRepos(file), ['akash-network/website', 'akash-network/awesome-akash', 'jobrunr/jobrunr']);
});

test('listedCommits names each commit to fetch with its repository', () => {
  const file = notableFile([notable({ repo: 'colinhacks/zod', commits: [{ sha: SHA }] })]);

  assert.deepEqual(listedCommits(file), [{ repo: 'colinhacks/zod', sha: SHA }]);
});

test('a project shows my merged pull requests in its repositories, newest first, with cleaned titles, each linked to its pull request', () => {
  const project = projectFor({
    entry: notable({ repo: 'jobrunr/jobrunr' }),
    contributions: contributionsOf({
      pulls: [
        mergedPull({ number: 1634, title: 'fix(core): reject combining scheduleAt and scheduleIn', date: '2026-10-27' }),
        mergedPull({ number: 1646, title: 'Stop retryOnException from spinning', date: '2026-11-30' }),
        mergedPull({ repo: 'mdn/content', number: 1, title: 'Elsewhere', date: '2026-12-01' }),
      ],
    }),
  });

  assert.deepEqual(project.pulls, [
    { label: '#1646', title: 'Stop retryOnException from spinning', url: 'https://github.com/jobrunr/jobrunr/pull/1646' },
    { label: '#1634', title: 'Reject combining scheduleAt and scheduleIn', url: 'https://github.com/jobrunr/jobrunr/pull/1634' },
  ]);
});

test('a project shows at most the newest five contributions by default', () => {
  const pulls = Array.from({ length: 7 }, (_, index) => mergedPull({ number: index + 1, date: `2026-11-0${index + 1}` }));

  const project = projectFor({ entry: notable({ repo: 'jobrunr/jobrunr' }), contributions: contributionsOf({ pulls }) });

  assert.deepEqual(project.pulls.map(({ label }) => label), ['#7', '#6', '#5', '#4', '#3']);
});

test('pull requests the file says to skip are left out', () => {
  const project = projectFor({
    entry: { ...notable({ repo: 'mdn/content' }), skip: [46543] },
    contributions: contributionsOf({
      pulls: [
        mergedPull({ repo: 'mdn/content', number: 46543, title: 'Fix typos', date: '2026-11-16' }),
        mergedPull({ repo: 'mdn/content', number: 46832, title: 'blob: URL', date: '2026-12-07' }),
      ],
    }),
  });

  assert.deepEqual(project.pulls.map(({ label }) => label), ['#46832']);
});

test('a pull request in an extra repository names that repository', () => {
  const project = projectFor({
    entry: notable({ repo: 'akash-network/website', repos: ['akash-network/awesome-akash'] }),
    contributions: contributionsOf({ pulls: [mergedPull({ repo: 'akash-network/awesome-akash', number: 692, title: 'feat: Add supabase deployment example' })] }),
  });

  assert.deepEqual(project.pulls, [
    { label: 'awesome-akash#692', title: 'Add supabase deployment example', url: 'https://github.com/akash-network/awesome-akash/pull/692' },
  ]);
});

test('a listed commit shows its short hash, links to the commit and names the pull request it came through', () => {
  const project = projectFor({
    entry: notable({ repo: 'wiremock/wiremock', commits: [{ sha: SHA, via: 3731 }] }),
    contributions: contributionsOf({ commits: [mergedCommit({ repo: 'wiremock/wiremock', title: 'test(jetty12): characterise request Content-Type' })] }),
  });

  assert.deepEqual(project.pulls, [
    {
      label: '0416586',
      title: 'Characterise request Content-Type',
      url: `https://github.com/wiremock/wiremock/commit/${SHA}`,
      via: { label: '#3731', url: 'https://github.com/wiremock/wiremock/pull/3731' },
    },
  ]);
});

test('a listed commit whose details could not be fetched is still shown by its hash', () => {
  const project = projectFor({ entry: notable({ repo: 'colinhacks/zod', commits: [{ sha: SHA }] }), contributions: contributionsOf() });

  assert.deepEqual(project.pulls, [{ label: '0416586', title: 'Commit 0416586', url: `https://github.com/colinhacks/zod/commit/${SHA}` }]);
});

test('each repository with merged pull requests gets a search link, the main repository first', () => {
  const project = projectFor({
    entry: notable({ repo: 'akash-network/website', repos: ['akash-network/awesome-akash'] }),
    contributions: contributionsOf({
      pulls: [
        mergedPull({ repo: 'akash-network/awesome-akash', number: 692, date: '2026-10-29' }),
        mergedPull({ repo: 'akash-network/website', number: 871, date: '2026-10-18' }),
      ],
    }),
  });

  assert.deepEqual(project.searches, [
    { repo: 'akash-network/website', url: 'https://github.com/akash-network/website/pulls?q=is%3Apr+is%3Amerged+author%3Asomeone' },
    { repo: 'akash-network/awesome-akash', url: 'https://github.com/akash-network/awesome-akash/pulls?q=is%3Apr+is%3Amerged+author%3Asomeone' },
  ]);
});

test('a project with only commits gets no pull request search link', () => {
  const project = projectFor({
    entry: notable({ repo: 'colinhacks/zod', commits: [{ sha: SHA }] }),
    contributions: contributionsOf({ commits: [mergedCommit()] }),
  });

  assert.deepEqual(project.searches, []);
});

test('without a pull request search in the file, no search links are made', () => {
  const [project] = notableProjects({
    entries: notableFile([notable({ repo: 'jobrunr/jobrunr' })]).notable,
    repos: [],
    contributions: contributionsOf({ pulls: [mergedPull()] }),
  });

  assert.deepEqual(project.searches, []);
});

test('cleanTitle drops conventional-commit prefixes, bracket tags and backticks, and capitalises', () => {
  assert.equal(cleanTitle('fix(core): reject combining scheduleAt'), 'Reject combining scheduleAt');
  assert.equal(cleanTitle('[chore] Update links to archived oteps repo'), 'Update links to archived oteps repo');
  assert.equal(cleanTitle('[exporter/logicmonitor] Retry on EOF'), 'Retry on EOF');
  assert.equal(cleanTitle('docs(css): remove stale `flex-basis` warning on `flex` page'), 'Remove stale flex-basis warning on flex page');
  assert.equal(cleanTitle('feat!: drop Node 18'), 'Drop Node 18');
  assert.equal(cleanTitle('Fix typos'), 'Fix typos');
  assert.equal(cleanTitle('blob: URL: mention the self-fetch exception'), 'blob: URL: mention the self-fetch exception');
});

test('cleanTitle drops a trailing issue reference', () => {
  assert.equal(cleanTitle('fix(appset): log the git directory list only at debug level (#16815)'), 'Log the git directory list only at debug level');
  assert.equal(cleanTitle('Fix analogy for chained promises #33742'), 'Fix analogy for chained promises');
  assert.equal(cleanTitle('Use #hash routing in the docs'), 'Use #hash routing in the docs');
});

test('firstSentence keeps only the first sentence', () => {
  assert.equal(firstSentence('The official source. Home to 14,000 pages! More.'), 'The official source.');
  assert.equal(firstSentence('Is it fast? Yes.'), 'Is it fast?');
});

test('firstSentence ends a sentence that has no closing punctuation with a full stop', () => {
  assert.equal(firstSentence('A tool for mocking HTTP services'), 'A tool for mocking HTTP services.');
  assert.equal(firstSentence('Repo for the Akash Network Website. '), 'Repo for the Akash Network Website.');
});

test('firstSentence keeps text that is a single sentence', () => {
  assert.equal(firstSentence('Used in e.g. embedded software. More.'), 'Used in e.g. embedded software.');
  assert.equal(firstSentence('  Trimmed.  '), 'Trimmed.');
});

test('formatStars writes counts under a thousand as they are', () => {
  assert.equal(formatStars(0), '0');
  assert.equal(formatStars(999), '999');
});

test('formatStars shortens thousands to one decimal place', () => {
  assert.equal(formatStars(11120), '11.1k');
  assert.equal(formatStars(1000), '1k');
  assert.equal(formatStars(2960), '3k');
});

test('formatStars shortens millions, including counts that round up to a million', () => {
  assert.equal(formatStars(1_250_000), '1.3m');
  assert.equal(formatStars(999_960), '1m');
});

test('starsLabel names the star count', () => {
  assert.equal(starsLabel(11120), '11.1k stars');
  assert.equal(starsLabel(1), '1 star');
});

test('contributingLede counts the core projects in words and mentions the well-known ones', () => {
  assert.equal(
    contributingLede({ core: 2, notable: 5 }),
    'I contribute to open source regularly: as a core contributor to two projects, and with changes merged into some well-known ones.',
  );
});

test('contributingLede uses words up to nine and digits after', () => {
  assert.match(contributingLede({ core: 1, notable: 1 }), /core contributor to one project,/);
  assert.match(contributingLede({ core: 9, notable: 1 }), /core contributor to nine projects,/);
  assert.match(contributingLede({ core: 10, notable: 1 }), /core contributor to 10 projects,/);
});

test('contributingLede mentions only what there is', () => {
  assert.equal(contributingLede({ core: 2, notable: 0 }), 'I contribute to open source regularly, as a core contributor to two projects.');
  assert.equal(
    contributingLede({ core: 0, notable: 3 }),
    'I contribute to open source regularly, with changes merged into some well-known projects.',
  );
  assert.equal(contributingLede({ core: 0, notable: 0 }), null);
});

test('notableProjects hides stars when the file says the repo count would mislead', () => {
  const file = notableFile([notable({ repo: 'akash-network/website', showStars: false })]);

  const [result] = notableProjects({ entries: file.notable, repos: [{ ...repoDetails({ name: 'akash-network/website' }), stars: 158 }] });

  assert.equal(result.stars, null);
});

const advisory = (overrides = {}) => ({
  id: 'GHSA-fm36-5jx4-vwhf',
  project: 'JobRunr',
  title: 'Path traversal in the dashboard lets anyone read classpath resources',
  url: 'https://github.com/jobrunr/jobrunr/security/advisories/GHSA-fm36-5jx4-vwhf',
  severity: 'Moderate',
  cvss: 6.5,
  cwe: 'CWE-22',
  published: '2026-11-17',
  fixedIn: '9.0.5',
  summary: 'Found it, reported it privately, and worked with the maintainers on the fix.',
  ...overrides,
});

test('parseOssFile reads the security advisories I reported, in file order', () => {
  const first = advisory();
  const second = advisory({ id: 'GHSA-aaaa-bbbb-cccc', project: 'Other' });
  assert.deepEqual(parseOssFile({ advisories: [first, second] }).advisories, [first, second]);
});

test('parseOssFile gives no advisories when the file lists none', () => {
  assert.deepEqual(parseOssFile(ossFile()).advisories, []);
});

test('parseOssFile rejects an advisory without a link to it', () => {
  assert.throws(() => parseOssFile({ advisories: [advisory({ url: '' })] }), /content\/oss\.json/);
});

test('parseOssFile rejects an advisory with a CVSS score outside 0 to 10', () => {
  assert.throws(() => parseOssFile({ advisories: [advisory({ cvss: 11 })] }), /content\/oss\.json/);
});
