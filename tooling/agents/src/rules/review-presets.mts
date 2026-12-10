import { pathToFileURL } from 'node:url';

import { mainCheckoutOf } from '@tooling/github/checkouts/roots';
import type { FileError, Result } from '@tooling/lib/errors';
import type { LoadedReviewPresets } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';

/**
 * Defines the checkout and the environment the review presets are loaded for.
 */
export interface CheckoutReviewPresetsOptions {
  /**
   * The environment, whose `PR_WORKFLOW_LOCAL_CONFIG` names the local review config in place of the
   * default path.
   */
  readonly env: Readonly<Partial<Record<string, string>>>;
  readonly root: string;
}

/**
 * Loads the review presets of the checkout at `root`.
 *
 * The local review config defaults to the main checkout's copy: the file is gitignored, and git
 * leaves an ignored file out of every checkout but the one that created it.
 */
export const loadCheckoutReviewPresets = ({
  env,
  root,
}: CheckoutReviewPresetsOptions): Promise<Result<LoadedReviewPresets, FileError>> =>
  Repository.at(root).reviewConfig({
    environment: env,
    importModule: file => import(pathToFileURL(file).href),
    mainCheckoutRoot: mainCheckoutOf(root),
  });
