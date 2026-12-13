import { constants, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import type { Confinement } from './confinement.mts';

import { WorkflowConfig } from './settings.mts';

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
  /**
   * What the commands run in. An earlier session may have changed what they load here.
   */
  confinement: Pick<Confinement, 'run'>;
  directory: string;
  /**
   * The environment git and yarn run in, with GitHub reached through the developer's proxy.
   */
  environment: Readonly<Record<string, string>>;
  repository: string;
}

/**
 * Returns where a developer's sessions keep yarn's packages, so that none can change what the rest
 * of this machine installs.
 */
export const yarnFolderIn = (directory: string): string => join(directory, 'yarn');

/**
 * Returns the variables that keep a developer's packages apart, and have yarn itself taken from
 * this machine, where no session can change it.
 */
export const packageEnvironmentIn = (directory: string) => ({
  COREPACK_HOME: join(homedir(), '.cache', 'node', 'corepack'),
  YARN_GLOBAL_FOLDER: yarnFolderIn(directory),
});

/**
 * Returns where a developer's clone is.
 */
export const checkoutIn = (directory: string, repository: string): string =>
  join(directory, repository.split('/').at(-1) ?? 'repository');

/**
 * Makes a clone ready for a new run: cloned where there is none, and otherwise put back to main,
 * with the branches, worktrees and records of earlier runs gone. Nothing but live sessions works in
 * it.
 */
const prepare = async (
  checkout: string,
  { confinement, directory, environment, repository }: CheckoutOptions,
): Promise<void> => {
  const packages = yarnFolderIn(directory);

  const git = async (...args: string[]): Promise<string> =>
    (await confinement.run('git', args, { cwd: checkout, env: environment })).trim();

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
    mkdirSync(checkout, { recursive: true });
    await git('clone', '--quiet', `git@github.com:${repository}.git`, '.');
  }
  writeFileSync(join(checkout, 'pr-workflow.config.local.mts'), WorkflowConfig);
  if (!existsSync(packages)) {
    // Packages installed before this folder was made are linked to the machine's own store.
    rmSync(join(checkout, 'node_modules'), { force: true, recursive: true });
    const cache = join(homedir(), '.yarn', 'berry', 'cache');
    mkdirSync(packages, { recursive: true });
    if (existsSync(cache)) {
      cpSync(cache, join(packages, 'cache'), {
        mode: constants.COPYFILE_FICLONE,
        recursive: true,
      });
    }
  }
  await confinement.run('yarn', ['install'], { cwd: checkout, env: environment });
};

/**
 * Starts making a developer's clone ready.
 */
export const prepareCheckout = (options: CheckoutOptions): Checkout => {
  const path = checkoutIn(options.directory, options.repository);
  return { path, ready: prepare(path, options) };
};
