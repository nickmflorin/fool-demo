import type { DocsCheck } from '@tooling/monorepo/config/wiki';
import { DocsChecks } from '@tooling/monorepo/config/wiki';
import { Repository } from '@tooling/monorepo/model';

import type { CheckInput, ValidationResult } from './types.mts';

import { axisFindings, boundaryFindings } from './axis.mts';
import { linkFindings } from './links.mts';
import { pathFindings } from './paths.mts';
import { treeFindings } from './structure-tree.mts';
import { symlinkFindings, walkRepository } from './walk.mts';

export const isDocsCheck = (value: unknown): value is DocsCheck =>
  DocsChecks.includes(value as DocsCheck);

const CheckFindings: Record<DocsCheck, (input: CheckInput) => ValidationResult> = {
  axes: axisFindings,
  boundaries: boundaryFindings,
  links: linkFindings,
  paths: pathFindings,
  symlinks: symlinkFindings,
  trees: treeFindings,
};

/**
 * Defines which checks {@link validate} and {@link validateLocal} run.
 */
export interface ValidateOptions {
  /**
   * The checks to run, reported in the order {@link DocsChecks} sets whatever order they are given
   * in.
   *
   * @default DocsChecks
   */
  readonly checks?: readonly DocsCheck[];
}

/**
 * Checks a repository's documentation against the checks the options select, every one by default.
 *
 * The root is a parameter so the tests can point this at a fixture.
 */
export const validate = (
  repoRoot: string = Repository.current().root,
  { checks = DocsChecks }: ValidateOptions = {},
): ValidationResult => {
  const input: CheckInput = { repository: Repository.at(repoRoot), walk: walkRepository(repoRoot) };
  const results = DocsChecks.filter(check => checks.includes(check)).map(check =>
    CheckFindings[check](input),
  );
  return {
    errors: results.flatMap(({ errors }) => errors),
    notes: results.flatMap(({ notes }) => notes),
  };
};
