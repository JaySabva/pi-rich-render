// Reproducible syntax checks plus strict typing of the extension's Pi API boundary.
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { resolvePiHost } from './resolve-host.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const files = manifest.files.filter((file) => file.endsWith('.mjs'));
for (const directory of ['test', 'scripts']) {
  for (const name of await readdir(join(root, directory))) {
    if (name.endsWith('.mjs')) files.push(join(directory, name));
  }
}
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', join(root, file)], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(1);
}
const host = await resolvePiHost();
const options = {
  strict: true, noEmit: true, allowJs: true, checkJs: false,
  target: 'ES2023', module: 'NodeNext',
  moduleResolution: 'NodeNext', skipLibCheck: true,
  allowImportingTsExtensions: true, types: ['node'],
  typeRoots: [join(root, 'node_modules', '@types')],
  paths: {
    '@earendil-works/pi-coding-agent': [join(host.agent, 'dist', 'index.d.ts')],
    '@earendil-works/pi-tui': [join(host.tui, 'dist', 'index.d.ts')],
  },
};
const directory = await mkdtemp(join(tmpdir(), 'pi-rich-render-check-'));
try {
  const configuration = join(directory, 'tsconfig.json');
  await writeFile(configuration, JSON.stringify({ compilerOptions: options, files: [join(root, 'index.ts')] }));
  const require = createRequire(import.meta.url);
  const compiler = join(dirname(require.resolve('typescript/package.json')), 'bin', 'tsc');
  // Use TypeScript's stable CLI; TypeScript 7 no longer exposes the old compiler API.
  const result = spawnSync(process.execPath, [compiler, '--project', configuration], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status ?? 1;
  else console.log('Syntax checks and strict entry-point type check passed.');
} finally {
  await rm(directory, { recursive: true, force: true });
}
