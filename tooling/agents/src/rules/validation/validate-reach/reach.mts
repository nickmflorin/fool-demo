import { runValidator } from '@tooling/lib/validator';
import type { IRepository } from '@tooling/monorepo/model';

import { measure } from '../../../context-budget/index.mts';

export const reachErrorsOf = (repository: IRepository): string[] =>
  measure(repository).unreached.map(
    path =>
      `${path}: no representative path reaches it, so the per-file-type figures are measured ` +
      'without it',
  );

/**
 * Runs the check over a repository and answers the exit code.
 */
export const runReachCheck = (repository: IRepository): number =>
  runValidator({
    errors: reachErrorsOf(repository),
    success: 'every rule a file read attaches is reached by a representative path',
    summary: count =>
      `${count} rule(s) the context budget cannot measure. Extend the derivation in ` +
      '`representativePaths()` in `tooling/agents/src/context-budget/measure.mts` until each ' +
      'glob yields a path it matches.',
  });
