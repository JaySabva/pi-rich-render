// Locate Pi for developer checks without assuming a particular user's installation.
import { access, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);

export async function resolvePiHost({ modules = process.env.PI_RICH_RENDER_HOST, home = homedir() } = {}) {
  let roots;
  if (modules) {
    const base = resolve(modules, '@earendil-works');
    roots = { agent: join(base, 'pi-coding-agent'), tui: join(base, 'pi-tui') };
  } else {
    try {
      roots = {
        agent: dirname(dirname(require.resolve('@earendil-works/pi-coding-agent'))),
        tui: dirname(dirname(require.resolve('@earendil-works/pi-tui'))),
      };
    } catch {
      const install = join(home, '.pi', 'agent', 'install');
      let version;
      try { version = (await readFile(join(install, 'current-version'), 'utf8')).trim(); }
      catch (error) {
        throw new Error('Cannot locate Pi. Set PI_RICH_RENDER_HOST to a node_modules directory containing the Pi host packages.', { cause: error });
      }
      if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][A-Za-z0-9.-]+)?$/.test(version)) {
        throw new Error('Invalid managed Pi version. Set PI_RICH_RENDER_HOST explicitly.');
      }
      const base = join(install, 'releases', version, 'node_modules', '@earendil-works');
      roots = { agent: join(base, 'pi-coding-agent'), tui: join(base, 'pi-tui') };
    }
  }
  try {
    await Promise.all([
      access(join(roots.agent, 'dist', 'index.js')),
      access(join(roots.tui, 'dist', 'index.js')),
    ]);
  } catch (error) {
    throw new Error('Pi host packages are incomplete. PI_RICH_RENDER_HOST must point to their node_modules directory.', { cause: error });
  }
  return roots;
}
