// Wdraża Workera i zapisuje w nim commit, z którego pochodzi kod (widoczny w /api/health).
import { execFileSync } from 'node:child_process';
import process from 'node:process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

if (git('status', '--porcelain', '--', 'worker', 'shared')) {
  throw new Error('Zacommituj zmiany w worker/ i shared/ przed wdrożeniem.');
}
const sha = git('rev-parse', '--short', 'HEAD');
execFileSync(
  'npx',
  ['wrangler', 'deploy', '--config', 'worker/wrangler.toml', '--var', `GIT_SHA:${sha}`],
  { stdio: 'inherit', shell: process.platform === 'win32' },
);
