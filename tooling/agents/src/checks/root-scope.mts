import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { baseOf, DefaultBaseRef, fileAtRevision } from '@tooling/github/git';
import { gitOrNull } from '@tooling/github/git/runner';
import type { RootScopeCheck } from '@tooling/monorepo/config/checks';
import { RootScopeCheckKinds, RootScopeChecks } from '@tooling/monorepo/config/checks';
import { GitChangedFilesError } from '@tooling/monorepo/errors';
import type { IRepository } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';
import { movedRootScopeInput } from '@tooling/monorepo/workspaces/root-changes';

export const isRootScopeCheck = (value: unknown): value is RootScopeCheck =>
  typeof value === 'string' && RootScopeCheckKinds.includes(value as RootScopeCheck);

const changedSinceForkPoint = (repository: IRepository, commit: string): string[] => {
  try {
    return repository.changedFiles(commit, { deletions: true });
  } catch (error) {
    if (error instanceof GitChangedFilesError) {
      stdout.warn(
        'The root-scope check could not list what the branch changed since its fork point, so no ' +
          `root input counts as moved: ${messageOf(error)}`,
      );
      return [];
    }
    throw error;
  }
};

/**
 * Defines the checkout a root-scope question is asked about, and which check it asks after.
 */
export interface RootScopeQuestion {
  readonly check: RootScopeCheck;
  /**
   * A directory inside the checkout, whose current branch and working tree are the state asked
   * about.
   */
  readonly cwd: string;
}

/**
 * Names the root-scope input the branch checked out at a directory moved against its fork point
 * with `origin/main`, working tree included, or returns null when it moved none or when git cannot
 * establish that fork point.
 *
 * @param {RootScopeQuestion} question The checkout and the check asked about.
 *
 * @returns {string | null} A phrase naming what moved.
 */
export const movedRootScopeInputAt = ({ check, cwd }: RootScopeQuestion): null | string => {
  const root = gitOrNull(['rev-parse', '--show-toplevel'], { cwd })?.trim();
  if (root === undefined) {
    return null;
  }
  const { commit } = baseOf(root, { ref: DefaultBaseRef });
  return commit === null
    ? null
    : movedRootScopeInput({
        changedPaths: changedSinceForkPoint(Repository.at(root), commit),
        inputs: RootScopeChecks[check],
        readBase: path => fileAtRevision(root, commit, path) ?? '',
        readHead: path =>
          existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '',
      });
};

/**
 * Defines what the command answers: what moved on stdout with a 0, a 1 where nothing moved or git
 * cannot establish the fork point, and a 2 with the usage where the check named is not one.
 */
export type RootScopeAnswer =
  | { readonly code: 0; readonly stderr?: never; readonly stdout: string }
  | { readonly code: 1; readonly stderr?: never; readonly stdout?: never }
  | { readonly code: 2; readonly stderr: string; readonly stdout?: never };

/**
 * Answers the command line for the checkout at a directory.
 *
 * @param {string | undefined} check The check named on the command line, `lint` or `format`.
 * @param {string} cwd A directory inside the checkout asked about.
 *
 * @returns {RootScopeAnswer} The exit code, and what is printed beside it.
 */
export const rootScopeAnswer = (check: string | undefined, cwd: string): RootScopeAnswer => {
  if (!isRootScopeCheck(check)) {
    return { code: 2, stderr: 'usage: yarn workspace @tooling/agents root-scope <lint|format>' };
  }
  const moved = movedRootScopeInputAt({ check, cwd });
  return moved === null ? { code: 1 } : { code: 0, stdout: moved };
};
