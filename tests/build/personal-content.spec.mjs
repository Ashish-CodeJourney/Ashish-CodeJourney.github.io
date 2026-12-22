import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readDist } from './helpers.mjs';

const contentJson = async (name) => JSON.parse(await readFile(new URL(`../../content/${name}`, import.meta.url), 'utf8'));
const site = await contentJson('site.json');
const oss = await contentJson('oss.json');

const decode = (html) =>
  html.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const textOf = (html, pattern) => decode(html.match(pattern)?.[1] ?? '').trim();
const metaDescription = (html) => textOf(html, /<meta name="description" content="([^"]*)"/);

test('speaking bios come from content', async () => {
  const html = await readDist('speaking/index.html');
  assert.equal(textOf(html, /<p id="short-bio"[^>]*>([^<]*)<\/p>/), site.bio.short);
  assert.equal(textOf(html, /<p id="long-bio"[^>]*>([^<]*)<\/p>/), site.bio.long);
});

test('home name, intro and description come from content', async () => {
  const html = await readDist('index.html');
  assert.equal(metaDescription(html), site.summary);
  assert.equal(textOf(html, /<h1 id="hero-name"[^>]*>([\s\S]*?)<\/h1>/).replace(/<br[^>]*>/g, ' '), site.author);
  assert.equal(textOf(html, /<p class="intro"[^>]*>([^<]*)<\/p>/), site.intro);
});

test('home names the top upstream projects from the open source content', async () => {
  const [first, second] = oss.notable;
  assert.match(decode(await readDist('index.html')), new RegExp(`like ${first.name} and ${second.name}\\.`));
});

test('about description, side notes and community summary come from content', async () => {
  const html = await readDist('about/index.html');
  assert.equal(metaDescription(html), site.about.description);
  site.about.notes.forEach((note) => assert.match(decode(html), new RegExp(`<p[^>]*>${note}</p>`)));
  assert.equal(textOf(html, /<section[^>]*aria-labelledby="community"[\s\S]*?<p class="lede"[^>]*>([^<]*)<\/p>/), site.about.community);
});

test('footer invitation comes from content', async () => {
  assert.equal(textOf(await readDist('index.html'), /<p class="lead"[^>]*>([^<]*)<\/p>/), site.footerPrompt);
});

test('llms.txt headline and résumé links come from content', async () => {
  const llms = await readDist('llms.txt');
  assert.match(llms, new RegExp(`^> ${site.headline} `, 'm'));
  site.resumes.forEach(({ slug }) => assert.match(llms, new RegExp(`/resume/${slug} `)));
});

test('résumé list, PDFs and short links come from content', async () => {
  const about = await readDist('about/index.html');
  await Promise.all(
    site.resumes.map(async ({ slug, title, file }) => {
      assert.match(about, new RegExp(`aria-label="Download ${title} résumé PDF"`));
      assert.match(about, new RegExp(`href="/${file}"[^>]*download`));
      assert.match(await readDist(`resume/${slug}/index.html`), new RegExp(`url=/${file}"`));
    }),
  );
  assert.match(await readDist('resume/index.html'), new RegExp(`url=/${site.resumes[0].file}"`));
});
