import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { resolvePiHost } from '../scripts/resolve-host.mjs';
import { hostRoots } from './host.mjs';

it('uses the explicit host without requiring a managed installation in the supplied home', async () => {
  const modules = await mkdtemp(join(tmpdir(), 'rich-render-host-'));
  try {
    const scope = join(modules, '@earendil-works');
    await mkdir(scope);
    await symlink(hostRoots.agent, join(scope, 'pi-coding-agent'), 'junction');
    await symlink(hostRoots.tui, join(scope, 'pi-tui'), 'junction');
    const host = await resolvePiHost({ modules, home: join(modules, 'missing-home') });
    assert.equal(await realpath(host.agent), await realpath(hostRoots.agent));
    assert.equal(await realpath(host.tui), await realpath(hostRoots.tui));
  } finally {
    await rm(modules, { recursive: true, force: true });
  }
});

it('reports incomplete explicit host paths clearly', async () => {
  await assert.rejects(resolvePiHost({ modules: '/nonexistent-rich-render-host' }), /host packages are incomplete/);
});
