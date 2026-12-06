import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repository = 'https://github.com/lukarissas/LK-LOYALTY.git';
const revision = 'a251561f89d9dfdfd17e362666a68418c13c1d29';

export function buildLoyalty({ mode, url, publishableKey }) {
  let destination;
  return {
    name: 'build-loyalty-workspace',
    apply: 'build',
    configResolved(config) {
      destination = resolve(config.root, config.build.outDir, 'loyalty');
    },
    closeBundle() {
      const cwd = mkdtempSync(join(tmpdir(), 'lk-loyalty-build-'));
      const run = (program, args, env = process.env) =>
        execFileSync(program, args, { cwd, env, stdio: 'inherit', timeout: 180_000 });

      try {
        run('git', ['init', '--quiet']);
        run('git', ['fetch', '--quiet', '--depth', '1', repository, revision]);
        run('git', ['checkout', '--quiet', '--detach', 'FETCH_HEAD']);
        run('npm', ['ci', '--include=dev', '--no-audit', '--no-fund']);
        run('npm', ['run', 'build', '--', '--mode', 'loyalty-connected', '--outDir', destination, '--emptyOutDir'], {
          ...process.env,
          VITE_LOYALTY_SUPABASE_URL: url,
          VITE_LOYALTY_SUPABASE_PUBLISHABLE_KEY: publishableKey,
          VITE_LOYALTY_ENVIRONMENT: mode === 'lk-production' ? 'Comercial' : 'Pruebas',
        });
      } finally {
        rmSync(cwd, { force: true, recursive: true });
      }
    },
  };
}
