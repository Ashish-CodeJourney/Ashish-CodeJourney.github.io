import { readFile, writeFile } from 'node:fs/promises';
import github from '../src/utils/github.js';
import { parseOssFile, listedRepos, contributionRepos, listedCommits } from '../src/utils/featured.js';

const SNAPSHOT_PATH = new URL('../src/data/github-snapshot.json', import.meta.url);

const OSS_FILE_PATH = new URL('../content/oss.json', import.meta.url);

const readOssFile = async () => {
  try {
    return JSON.parse(await readFile(OSS_FILE_PATH, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
};

const file = parseOssFile(await readOssFile());

const repos = listedRepos(file);

const failures = [];

const fetchJson = (url) => github.fetchJsonWithRetry(url, { fetch, token: process.env.GITHUB_TOKEN });
const warn = (message) => failures.push(message);

const [details, contributions] = await Promise.all([
  github.loadOssData({ fetchJson, repos, snapshot: { repos: [] }, warn }),
  github.loadContributions({
    fetchJson,
    search: file.pullRequestSearch,
    repos: contributionRepos(file),
    commits: listedCommits(file),
    snapshot: {},
    warn,
  }),
]);

const data = { ...details, contributions };

if (failures.length > 0) {
  console.error(`Snapshot not written: ${failures.join('; ')}`);
  process.exitCode = 1;
} else {
  await writeFile(SNAPSHOT_PATH, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Wrote ${data.repos.length} repositories, ${contributions.pulls.length} pull requests and ${contributions.commits.length} commits to src/data/github-snapshot.json`);
}
