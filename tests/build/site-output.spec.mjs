import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { DIST, readDist, listFiles } from './helpers.mjs';
const ORIGIN = 'https://ashishvaghela.in';

test('home page canonical URL points at the custom domain', async () => {
  const html = await readDist('index.html');
  assert.match(html, new RegExp(`<link rel="canonical" href="${ORIGIN}/"`));
});

test('structured data advertises the custom domain', async () => {
  const html = await readDist('index.html');
  assert.match(html, new RegExp(`"url":"${ORIGIN}`));
  assert.doesNotMatch(html, /https:\/\/ashish-codejourney\.github\.io/i);
});

test('robots.txt points crawlers at the custom domain sitemap', async () => {
  const robots = await readDist('robots.txt');
  assert.match(robots, new RegExp(`Sitemap: ${ORIGIN}/sitemap-index.xml`));
});

test('sitemap lists pages on the custom domain', async () => {
  const sitemap = await readDist('sitemap-0.xml');
  assert.match(sitemap, new RegExp(`<loc>${ORIGIN}/</loc>`));
});

test('no page ships a video element', async () => {
  const files = await listFiles(DIST);
  const htmlFiles = files.filter((file) => extname(file) === '.html');
  const pagesWithVideo = (
    await Promise.all(htmlFiles.map(async (file) => ((await readFile(file, 'utf8')).includes('<video') ? file : null)))
  ).filter(Boolean);
  assert.deepEqual(pagesWithVideo, []);
});

test('no video files are published', async () => {
  const files = await listFiles(DIST);
  assert.deepEqual(files.filter((file) => ['.mp4', '.webm', '.mov'].includes(extname(file))), []);
});

test('hashed build assets are served with long-lived immutable caching', async () => {
  const headers = await readDist('_headers');
  assert.match(headers, /^\/_astro\/\*\n\s+Cache-Control: public, max-age=31536000, immutable$/m);
});

test('no page depends on third-party font hosts', async () => {
  const files = await listFiles(DIST);
  const htmlFiles = files.filter((file) => extname(file) === '.html');
  const offenders = (
    await Promise.all(
      htmlFiles.map(async (file) => (/fonts\.(googleapis|gstatic)\.com/.test(await readFile(file, 'utf8')) ? file : null)),
    )
  ).filter(Boolean);
  assert.deepEqual(offenders, []);
});


test('dev.to post images go through the resizing CDN instead of full-size uploads', async () => {
  const files = (await listFiles(DIST)).filter((file) => /\/technical\/[^/]+\/index\.html$/.test(file));
  const hotlinked = (
    await Promise.all(files.map(async (file) => ((await readFile(file, 'utf8')).match(/<img\b[^>]*src="https:\/\/dev-to-uploads[^"]*"/g) ?? []).length))
  ).reduce((sum, count) => sum + count, 0);
  assert.equal(hotlinked, 0);
});

test('llms.txt introduces Ashish by full name, role, location and availability', async () => {
  const llms = await readDist('llms.txt');
  assert.match(llms, /^# Ashish Vaghela\n/);
  assert.match(llms, /^> Software engineer/m);
  assert.match(llms, /India · IST/);
  assert.match(llms, /Open to full-time remote roles/);
});

test('both résumé PDFs are published; the old file name redirects to the software engineer one', async () => {
  const pdfs = (await listFiles()).filter((file) => extname(file) === '.pdf');
  assert.deepEqual(pdfs.map((file) => file.slice(DIST.length).replace(/^\//, '')).toSorted(), ['Ashish_Vaghela_Developer_Advocate.pdf', 'Ashish_Vaghela_Software_Engineer.pdf']);
  const redirects = await readDist('_redirects');
  assert.match(redirects, /^\/Ashish_Vaghela_Resume\.pdf \/Ashish_Vaghela_Software_Engineer\.pdf 301$/m);
  assert.doesNotMatch(redirects, /^\/Ashish_Vaghela_Software_Engineer\.pdf /m);
});

test('résumé short links point at their PDFs, defaulting to software engineer', async () => {
  const target = async (path) => (await readDist(`${path}/index.html`)).match(/url=([^"]+)"/)?.[1];
  assert.equal(await target('resume'), '/Ashish_Vaghela_Software_Engineer.pdf');
  assert.equal(await target('resume/software-engineer'), '/Ashish_Vaghela_Software_Engineer.pdf');
  assert.equal(await target('resume/developer-advocate'), '/Ashish_Vaghela_Developer_Advocate.pdf');
});
