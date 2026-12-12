import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

import { WorkflowConfig } from './settings.mts';

const run = promisify(execFile);

/**
 * Defines where the clones the live sessions work in are kept, one for each developer.
 */
export const LiveDirectory = join(homedir(), '.local', 'share', 'fool-demo', 'live');

/**
 * Defines a developer's clone: where it is, and when it can be worked in.
 */
export interface Checkout {
  path: string;
  ready: Promise<void>;
}

export interface CheckoutOptions {
  directory: string;
  /**
   * The environment git and yarn run in, with GitHub reached through the developer's proxy.
   */
  environment: Readonly<Record<string, string>>;
  repository: string;
}

/**
 * Makes a clone ready for a new run: cloned where there is none, and otherwise put back to main,
 * with the branches, worktrees and records of earlier runs gone. Nothing but live sessions works in
 * it.
 */
const prepare = async (
  checkout: string,
  { environment, repository }: CheckoutOptions,
): Promise<void> => {
  const git = async (...args: string[]): Promise<string> => {
    const { stdout } = await run('git', args, {
      cwd: checkout,
      env: environment,
      maxBuffer: 64 * 1024 * 1024,
    });
    return stdout.trim();
  };

  if (existsSync(join(checkout, '.git'))) {
    const worktrees = (await git('worktree', 'list', '--porcelain')).matchAll(/^worktree (.+)$/gm);
    for (const [, path] of [...worktrees].slice(1)) {
      await git('worktree', 'remove', '--force', path);
    }
    await git('fetch', '--quiet', '--prune', 'origin');
    await git('checkout', '--quiet', '--force', '-B', 'main', 'origin/main');
    const branches = (await git('branch', '--format=%(refname:short)')).split('\n');
    for (const branch of branches.filter(name => name !== '' && name !== 'main')) {
      await git('branch', '--quiet', '-D', branch);
    }
    rmSync(join(checkout, '.store'), { force: true, recursive: true });
  } else {
    mkdirSync(dirname(checkout), { recursive: true });
    await run('git', ['clone', '--quiet', `git@github.com:${repository}.git`, checkout], {
      env: environment,
    });
  }
  writeFileSync(join(checkout, 'pr-workflow.config.local.mts'), WorkflowConfig);
  await run('yarn', ['install'], {
    cwd: checkout,
    env: environment,
    maxBuffer: 64 * 1024 * 1024,
  });
};

/**
 * Starts making a developer's clone ready.
 */
export const prepareCheckout = (options: CheckoutOptions): Checkout => {
  const path = join(options.directory, options.repository.split('/').at(-1) ?? 'repository');
  return { path, ready: prepare(path, options) };
};
