import { join } from 'node:path';

import yaml from 'js-yaml';
import picomatch from 'picomatch';
import { readText } from '@tooling/lib/files';

import type { CiPullRequestTriggersOptions } from './types.mts';

import { Lazy } from '../base/index.mts';

import { CiWorkflowPath } from './constants.mts';
import { CiWorkflowSchema } from './schemas.mts';

/**
 * Decides whether CI runs on a pull request with a given base branch, from the CI workflow's pull
 * request trigger.
 *
 * GitHub Actions starts a `pull_request` workflow for every base where the trigger has no branch
 * filter. Otherwise it starts one only for a base its `branches` patterns match, read in order with
 * a later `!` pattern excluding what an earlier one matched, or for a base no `branches-ignore`
 * pattern matches. A pull request based on any other branch gets no CI run.
 */
export class CiPullRequestTriggers {
  readonly #path: string;
  readonly #filter = new Lazy(() => {
    const text = readText(this.#path);
    if (text === null) {
      return null;
    }
    return CiWorkflowSchema.safeParse(yaml.load(text)).data?.on ?? null;
  });

  private constructor(path: string) {
    this.#path = path;
  }

  static #matchesInOrder(patterns: readonly string[], base: string): boolean {
    return patterns.reduce(
      (matched, pattern) =>
        pattern.startsWith('!')
          ? matched && !picomatch(pattern.slice(1), { dot: true })(base)
          : matched || picomatch(pattern, { dot: true })(base),
      false,
    );
  }

  public static at({ root }: CiPullRequestTriggersOptions): CiPullRequestTriggers {
    return new CiPullRequestTriggers(join(root, CiWorkflowPath));
  }

  public runsOn(base: string): boolean {
    const filter = this.#filter.value;
    if (filter === null) {
      return false;
    }
    const { branches, 'branches-ignore': branchesIgnore } = filter;
    if (branches !== undefined) {
      return CiPullRequestTriggers.#matchesInOrder(branches, base);
    }
    if (branchesIgnore !== undefined) {
      return !branchesIgnore.some(pattern => picomatch(pattern, { dot: true })(base));
    }
    return true;
  }
}
