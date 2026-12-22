import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CODE = new Set(['.astro', '.ts', '.js', '.mjs']);
const PERSONAL = /Vaghela|Ashish|\bchai\b|AceUnit|ReqCover|WeDoTDD|Kubernetes-SIGs|Ahmedabad|Sätteri|satteri-plugins|10k\+|\bMDN\b|\bZod\b|street cats\?/;

const codeFiles = async (dir) => {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries
      .filter((entry) => entry.name !== 'data')
      .map((entry) => (entry.isDirectory() ? codeFiles(join(dir, entry.name)) : [join(dir, entry.name)])),
  );
  return nested.flat().filter((file) => CODE.has(extname(file)));
};

test('personal details live in the content repo, not in site code', async () => {
  const files = [...(await codeFiles(join(ROOT, 'src'))), join(ROOT, 'astro.config.mjs')];
  const offenders = (
    await Promise.all(
      files.map(async (file) =>
        (await readFile(file, 'utf8'))
          .split('\n')
          .flatMap((line, index) => (PERSONAL.test(line) ? [`${file.slice(ROOT.length)}:${index + 1}: ${line.trim()}`] : [])),
      ),
    )
  ).flat();
  assert.deepEqual(offenders, []);
});
