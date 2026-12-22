import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = () => readFile(new URL('../content/resume/developer-advocate.html', import.meta.url), 'utf8');

test('public developer advocate résumé never publishes a phone number', async () => {
  assert.doesNotMatch(await source(), /\+91|95104/);
});

test('developer advocate résumé points to the current domain, not the old github.io site', async () => {
  const html = await source();
  assert.match(html, /https:\/\/ashishvaghela\.in/);
  assert.doesNotMatch(html, /ashish-codejourney\.github\.io(?!\/(aether-gateway|Present))/);
});

test('developer advocate résumé leads with the developer advocate role', async () => {
  assert.match(await source(), /<p class="role">Developer Advocate/);
});

test('developer advocate résumé uses no em dashes', async () => {
  assert.doesNotMatch(await source(), /—|&mdash;/);
});

test('developer advocate résumé headline is not limited to the JVM', async () => {
  assert.doesNotMatch(await source(), /<p class="role">[^<]*JVM/);
});

test('developer advocate résumé states total npm downloads, not an unverified weekly figure', async () => {
  const html = await source();
  assert.match(html, /10k\+/);
  assert.doesNotMatch(html, /weekly/i);
});

test('developer advocate résumé lists the custom domain email, not gmail', async () => {
  const html = await source();
  assert.match(html, /<a href="mailto:hi@ashishvaghela\.in">hi@ashishvaghela\.in<\/a>/);
  assert.doesNotMatch(html, /gmail\.com/);
});

test('developer advocate résumé credits Zod to the commit I authored, not the bot pull request', async () => {
  const html = await source();
  assert.match(html, /href="https:\/\/github\.com\/colinhacks\/zod\/commit\/041658618193b81f20dcfaf965cfe77853a7f76b"/);
  assert.doesNotMatch(html, /zod\/pull\/6473/);
});
