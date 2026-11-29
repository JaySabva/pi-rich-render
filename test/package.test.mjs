import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it } from 'node:test';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

it('packages all local runtime imports without tests, developer tools or host duplicates', async () => {
  const allowed = new Set(manifest.files);
  assert.ok(allowed.has('index.ts'));
  for (const file of allowed) {
    assert.doesNotMatch(file, /\*|^\/|^test\/|^scripts\/|node_modules|\.git/);
    const content = await readFile(join(root, file), 'utf8');
    assert.doesNotMatch(content, /\/Users\/|C:\\\\Users\\\\|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/);
    if (!/\.(?:mjs|ts)$/.test(file)) continue;
    for (const match of content.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
      const dependency = posix.normalize(posix.join(posix.dirname(file), match[1]));
      assert.ok(allowed.has(dependency), `${file} imports missing package file ${dependency}`);
    }
  }
  for (const name of ['@earendil-works/pi-coding-agent', '@earendil-works/pi-tui']) {
    assert.equal(manifest.dependencies[name], undefined);
    assert.equal(manifest.peerDependenciesMeta[name].optional, true);
  }
  assert.equal(manifest.name, '@jaysabva/pi-rich-render');
  assert.equal(manifest.license, 'MIT');
  assert.equal(manifest.publishConfig.access, 'public');
});
