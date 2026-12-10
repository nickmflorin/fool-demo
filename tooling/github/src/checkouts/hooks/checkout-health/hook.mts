import { readFileSync, realpathSync } from 'node:fs';

import type { Hook } from '@tooling/lib/claude-hooks';
import { BulkEditStateDir } from '@tooling/monorepo/config/bulk-edit';
import { Paths } from '@tooling/monorepo/config/paths';
import type { IRepository } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';
import { BulkEditMarker } from '@tooling/monorepo/model/claude/bulk-edit-marker';
import {
  nodeFloorNotice,
  nodeMajor,
  nodeMajorNotice,
  readNodeFloor,
} from '@tooling/monorepo/node/floor';

import { dependencyNotice, mergedWorktreeNotice } from '../../../worktrees/index.mts';

import { languageServerNotice } from './language-server.mts';
import { skillSourceBranchNotice } from './skills.mts';

const readText = (path: string): string => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
};

/**
 * Reads the Node major `.nvmrc` pins at a checkout root.
 *
 * The file is read from the checkout the session is in rather than from the hook's own location, so
 * a worktree that has moved ahead of the primary is measured against its own pin.
 *
 * @param {IRepository} repository The checkout to read the pin from.
 *
 * @returns {null | number} The pinned major, or null where the file is absent or names none.
 */
export const pinnedNodeMajor = (repository: IRepository): null | number =>
  nodeMajor(readText(repository.resolve(Paths.nvmrc)));

/**
 * Composes the report for declared workspaces that are absent from the working tree.
 *
 * The check is existence rather than sparseness, because the fault is the same however the
 * directory came to be missing and the cause is almost always one thing: a sparse checkout whose
 * cone was set before the workspace existed, which leaves git tracking files it never writes to
 * disk. The command `git status` stays clean throughout, so nothing else in a session reports it.
 *
 * @param {IRepository} repository The checkout the session is working in.
 *
 * @returns {null | string} The report, or null where every declared workspace is present.
 */
export const missingWorkspaceNotice = (repository: IRepository): null | string => {
  const missing = repository.absentWorkspacePaths().data ?? [];
  if (missing.length === 0) {
    return null;
  }
  return `This checkout is missing ${String(missing.length)} of the workspaces its package.json
declares, so 'yarn install' fails to resolve them and every check that runs through yarn fails
before it starts, reporting 'Workspace not found':
  ${missing.join('\n  ')}

A sparse checkout is what usually causes this, and it is quiet: git tracks the files and leaves them
off disk, so 'git status' reports a clean tree throughout. Widen the cone here:

  git sparse-checkout add ${missing.join(' ')}`;
};

/**
 * Defines what a session report measures, where it differs from the running process.
 */
interface SessionReportOptions {
  /**
   * The environment the bulk edit state directory is read from.
   *
   * @default process.env
   */
  readonly env?: Readonly<Record<string, string | undefined>>;
  /**
   * The instant a live bulk edit marker's age is measured at, in epoch milliseconds.
   *
   * @default Date.now()
   */
  readonly now?: number;
  /**
   * The search path the language server is looked up on, as the `PATH` variable spells it.
   *
   * @default process.env.PATH
   */
  readonly path?: string;
  /**
   * The running Node version, as `process.version` spells it.
   *
   * @default process.version
   */
  readonly version?: string;
}

/**
 * Composes everything the session start has to say about the checkout it opened in.
 *
 * @param {IRepository} repository The checkout the session is working in.
 * @param {SessionReportOptions} [options] What to measure in place of the running process.
 *
 * @returns {string} The reports, blank-line separated, or the empty string where there are none.
 */
export const sessionReport = (
  repository: IRepository,
  {
    env = process.env,
    now = Date.now(),
    path = process.env.PATH,
    version = process.version,
  }: SessionReportOptions = {},
): string =>
  [
    nodeMajorNotice(version, pinnedNodeMajor(repository)) ??
      nodeFloorNotice(version, readNodeFloor(repository.root)),
    missingWorkspaceNotice(repository),
    dependencyNotice(repository.root),
    mergedWorktreeNotice(repository.root),
    skillSourceBranchNotice(repository.root),
    languageServerNotice(path),
    new BulkEditMarker({
      root: realpathSync(repository.root),
      stateDir: env[BulkEditStateDir.variable],
    }).liveNotice(now),
  ]
    .filter(notice => notice !== null)
    .join('\n\n');

/**
 * Answers a session start with what this session cannot be trusted with, or null where the checkout
 * needs nothing.
 *
 * The hook reports rather than repairs: a hook runs under a timeout of seconds while a cold
 * `yarn install` runs for minutes, `nvm use` mutates a shell no child process can reach, and a
 * global install changes the machine rather than the checkout. The Node check runs in every
 * checkout, since the pin binds the primary as it binds a worktree and a major that cannot load an
 * `.mts` hook fails open silently.
 *
 * @param {unknown} _payload The session start payload, which the reports do not read.
 * @param {HookContext} context
 *   The run's context, whose working directory the reports are composed against.
 *
 * @returns {HookOutcome} The `SessionStart` answer, or null.
 */
export const hook: Hook = (_payload, context) => {
  const report = sessionReport(Repository.at(context.cwd));
  return report === '' ? null : { additionalContext: report, hookEventName: 'SessionStart' };
};
