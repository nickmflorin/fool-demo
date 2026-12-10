import { basename, dirname, isAbsolute, resolve } from 'node:path';

import { RepoRoot } from '@tooling/lib/constants';

import { NodeManifest } from '../../config/monorepo.mts';

/**
 * Resolves where a path given to the tooling can point inside one checkout: the path itself where
 * it is absolute, and otherwise the same path under the checkout's root and under the working
 * directory, with a trailing `package.json` segment read as the directory holding it.
 */
export class CheckoutLocator {
  private static cachedCurrent: CheckoutLocator | null = null;
  public readonly cwd: string;
  public readonly root: string;

  public constructor(root: string, cwd: string = process.cwd()) {
    this.cwd = cwd;
    this.root = root;
  }

  /**
   * Returns the locator for the checkout the process runs in.
   */
  public static current(): CheckoutLocator {
    CheckoutLocator.cachedCurrent ??= new CheckoutLocator(RepoRoot);
    return CheckoutLocator.cachedCurrent;
  }

  public candidatesOf(path: string): string[] {
    const directory = basename(path) === NodeManifest ? dirname(path) : path;
    return isAbsolute(directory)
      ? [directory]
      : [resolve(this.root, directory), resolve(this.cwd, directory)];
  }
}
