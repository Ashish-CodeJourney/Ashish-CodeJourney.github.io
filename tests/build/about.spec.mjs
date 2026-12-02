import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readDist } from './helpers.mjs';

const resume = JSON.parse(await readFile(new URL('../../content/resume.json', import.meta.url), 'utf8'));
const ofKind = (kind) => resume.filter((entry) => entry.kind === kind);
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "(?:'|&#39;|’)").replace(/&/g, '(?:&|&amp;)');
const about = () => readDist('about/index.html');

test('about no longer explains how the site is built', async () => {
  assert.doesNotMatch(await about(), /What is this site\?/);
});

test('about opens with the personal intro', async () => {
  const html = await about();
  assert.match(html, /<h1[^>]*>Hi, I(&#39;|’|')m Ashish/);
  assert.match(html, /street cats/);
});

test('about shows the professional summary', async () => {
  const html = await about();
  const [summary] = ofKind('summary');
  assert.match(html, /<h2[^>]*id="work"[^>]*>Work<\/h2>/);
  assert.doesNotMatch(html, /What I do/);
  assert.doesNotMatch(html, /class="headline"/);
  summary.text.forEach((paragraph) => assert.match(html, new RegExp(escaped(paragraph.slice(0, 60)))));
});

test('about lists every role with its company, period and highlights', async () => {
  const html = await about();
  ofKind('experience').forEach((job) => {
    assert.match(html, new RegExp(escaped(job.role)));
    assert.match(html, new RegExp(escaped(job.company)));
    job.highlights.forEach((line) => assert.match(html, new RegExp(escaped(line.slice(0, 50)))));
  });
  assert.match(html, /Sep 2024 to present/);
  assert.match(html, /Jan 2024 to Jul 2024/);
});

test('roles appear newest first', async () => {
  const html = await about();
  const positions = ['>Software Crafter<', '>Full Stack Developer Intern<'].map((name) => html.indexOf(name));
  assert.ok(positions.every((position) => position > -1));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
});

test('Nelkinda is one role, with client projects listed inside it', async () => {
  const html = await about();
  assert.equal((html.match(/>Nelkinda Software Craft</g) ?? []).length, 1);
  assert.doesNotMatch(html, /Client project via/);
  const nelkinda = ofKind('experience').find((job) => job.company === 'Nelkinda Software Craft');
  assert.ok(nelkinda.projects.length > 0);
  const item = (html.match(/<ol class="rows timeline"[\s\S]*?<\/ol>/)?.[0] ?? '');
  const roleAt = item.indexOf('>Software Crafter<');
  const nextRoleAt = item.indexOf('>Full Stack Developer Intern<');
  nelkinda.projects.forEach((project) => {
    const at = item.indexOf(`>${project.name}<`);
    assert.ok(at > roleAt && at < nextRoleAt, `${project.name} should sit inside the Nelkinda role`);
    project.highlights.forEach((line) => assert.match(html, new RegExp(escaped(line.slice(0, 50)))));
  });
});

test('about lists skills by group and education', async () => {
  const html = await about();
  ofKind('skills').forEach(({ group, items }) => {
    assert.match(html, new RegExp(escaped(group)));
    items.forEach((item) => assert.match(html, new RegExp(escaped(item))));
  });
  ofKind('education').forEach(({ degree, school }) => {
    assert.match(html, new RegExp(escaped(degree)));
    assert.match(html, new RegExp(escaped(school)));
  });
});

test('about points to open source work', async () => {
  assert.match(await about(), /href="\/oss\/"/);
});

test('both résumés can be opened in the browser or downloaded as the real PDF, with sizes shown', async () => {
  const html = await about();
  assert.match(html, /<a[^>]+href="\/resume\/software-engineer"[^>]*aria-label="View Software Engineer résumé"[^>]*>View</);
  assert.match(html, /<a[^>]+href="\/resume\/developer-advocate"[^>]*aria-label="View Developer Advocate résumé"[^>]*>View</);
  assert.match(html, /<a[^>]+href="\/Ashish_Vaghela_Software_Engineer\.pdf"[^>]+download/);
  assert.match(html, /<a[^>]+href="\/Ashish_Vaghela_Developer_Advocate\.pdf"[^>]+download/);
  assert.equal(html.match(/PDF, \d+ KB/g)?.length, 2);
  assert.doesNotMatch(html, /href="\/resume[^"]*"[^>]*download/);
});

test('about never publishes a phone number', async () => {
  assert.doesNotMatch(await about(), /\+91|95104/);
});

test('about introduces me as a software engineer and claims no Kubernetes experience', async () => {
  const html = await about();
  assert.match(html, /I(&#39;|')m a software engineer/);
  assert.doesNotMatch(html, /Kubernetes|Release and automation engineer/i);
});

test('about states where Ashish works from and which roles he is open to', async () => {
  const html = await about();
  assert.match(html, /India · IST/);
  assert.match(html, /Open to full-time remote roles/);
  assert.doesNotMatch(html, /somewhere on Earth/);
});


test('about puts the work summary next to the intro and closes with the invitation to chat', async () => {
  const html = await about();
  const at = (pattern) => {
    const index = html.search(pattern);
    assert.ok(index >= 0, `expected ${pattern}`);
    return index;
  };
  const order = [/<h1[^>]*>Hi, I/, /<h2[^>]*id="work"/, /<h2[^>]*id="experience"/, /<h2[^>]*id="education"/, /Let(&#39;|’|')s Chat/];
  const positions = order.map(at);
  assert.deepEqual(positions, positions.toSorted((a, b) => a - b));
  assert.ok(at(/<h2[^>]*id="work"/) < at(/<\/aside>/), 'work summary sits beside the photo, before the sidebar ends');
});

test('about says how often my satteri plugins are downloaded', async () => {
  assert.match(await about(), /10k\+ weekly npm downloads/);
});
