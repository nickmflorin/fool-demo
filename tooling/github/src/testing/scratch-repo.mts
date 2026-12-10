import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { withScratchDir } from '@tooling/testing/scratch-dir';

import { Checkout } from '../checkouts/index.mts';
import { git } from '../git/index.mts';

/**
 * Defines the identity every scratch commit is authored and committed under, so a commit never
 * depends on the machine's own git configuration having one.
 */
const ScratchIdentity = { email: 'spec@example.com', name: 'spec' } as const;

let template: string | undefined;

const templateOf = (): string => {
  if (template === undefined) {
    const dir = mkdtempSync(join(realpathSync(tmpdir()), 'scratch-template-'));
    git(['init', '--quiet'], { cwd: dir });
    git(['config', 'user.email', ScratchIdentity.email], { cwd: dir });
    git(['config', 'user.name', ScratchIdentity.name], { cwd: dir });
    process.once('exit', () => rmSync(dir, { force: true, recursive: true }));
    template = dir;
  }
  return template;
};

/**
 * Runs a callback against a throwaway git checkout, and removes the checkout once it returns.
 *
 * The checkout sits at the real path of the temporary directory, which is the spelling git prints
 * every path in, so a comparison against git's output holds on macOS, where the temporary root is
 * reported through the `/var` symlink.
 *
 * @param {(root: string) => T} run
 *   The work to do in the checkout, which has to finish before it returns: a promise it hands back
 *   is still pending when the checkout is removed.
 */
export const withScratchCheckout = <T,>(run: (root: string) => T): T =>
  withScratchDir('scratch-checkout', root => {
    cpSync(join(templateOf(), '.git'), join(root, '.git'), { recursive: true });
    return run(root);
  });

/**
 * Commits every change in a scratch checkout under a message nothing reads.
 */
export const commitAll = (root: string, message: string): void => {
  git(['add', '--all'], { cwd: root });
  git(['commit', '--quiet', '-m', message], { cwd: root });
};

/**
 * Reads the branch a scratch checkout is on, which `git init` names from the machine's own config.
 *
 * @throws {Error} If the checkout is on a detached HEAD, or its HEAD file cannot be read.
 */
export const currentBranch = (root: string): string => {
  const { branch } = Checkout.at(root);
  if (branch === null) {
    throw new Error(`The scratch checkout at ${root} is on no branch git can read.`);
  }
  return branch;
};

/**
 * Creates a branch in a scratch checkout and moves onto it.
 */
export const createBranch = (root: string, branch: string): void => {
  git(['checkout', '--quiet', '-b', branch], { cwd: root });
};

/**
 * Moves a scratch checkout onto a branch that already exists.
 */
export const switchBranch = (root: string, branch: string): void => {
  git(['checkout', '--quiet', branch], { cwd: root });
};
