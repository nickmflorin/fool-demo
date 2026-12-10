import type { LocalVerifyingCheck } from '@tooling/monorepo/config/checks';
import type { WorkspaceFamily } from '@tooling/monorepo/config/local-verifying';
import { CheckFamily } from '@tooling/monorepo/config/local-verifying';
import type { IWorkspace } from '@tooling/monorepo/model';

import type { ChangeReach } from './change-content.mts';

/**
 * Defines the id of the corpus review, the one check an agent drives rather than a command.
 */
export const ReviewId = 'review:changed';

/**
 * Defines the prefix that turns an arbitrary command passed to `--include` into a check of its own.
 */
export const CommandPrefix = 'cmd:';

/**
 * Defines the mode a symlink carries in the destination field of a raw diff line.
 *
 * A symlink is excluded from the checked file set because Prettier refuses one named on its command
 * line outright ("is a symbolic link", exit 2), which fails the whole format check, and a linter or
 * a spelling sweep told to read one reports the target a second time, under a path that does not
 * hold it.
 */
export const SymlinkMode = '120000';

/**
 * Defines how the status line names each reach narrower than a full one.
 */
export const NarrowedReachLabels = [
  ['none', 'comment-only'],
  ['runtime', 'body-only'],
  ['owner-only', 'owner-only'],
] as const satisfies readonly (readonly [ChangeReach, string])[];

export const staticIdOf = (tool: LocalVerifyingCheck): string => `static:${tool}`;

export type SuiteWorkspace<W extends Pick<IWorkspace, 'suiteScript'>> = W & {
  readonly suiteScript: 'test' | 'test:cov';
};

/**
 * Narrows a workspace to one that declares a suite script, which is what the `test` family selects
 * on, so a check planned for a selected workspace never meets a missing script.
 */
export const hasSuiteScript = <W extends Pick<IWorkspace, 'suiteScript'>>(
  workspace: W,
): workspace is SuiteWorkspace<W> => workspace.suiteScript !== null;

/**
 * Defines, per workspace-scoped family, whether a workspace carries what that family runs.
 *
 * The planner selects each family's checks through these, and `--include` is validated against
 * them, so an id is accepted exactly when the planner could produce the check it names. A library
 * builds through `build` and an application through `bundle`, which is why the two split on
 * `compiled`.
 */
export const WorkspaceFamilyReach: Record<
  WorkspaceFamily,
  (
    workspace: Pick<IWorkspace, 'bundlesBuildScript' | 'hasBuildTask' | 'scripts' | 'suiteScript'>,
  ) => boolean
> = {
  [CheckFamily.Build]: workspace => workspace.hasBuildTask,
  [CheckFamily.Bundle]: workspace => workspace.bundlesBuildScript,
  [CheckFamily.LintBroad]: workspace => workspace.scripts.has('eslint:cached'),
  [CheckFamily.Test]: hasSuiteScript,
  [CheckFamily.Typecheck]: workspace => workspace.scripts.has('typecheck'),
};
