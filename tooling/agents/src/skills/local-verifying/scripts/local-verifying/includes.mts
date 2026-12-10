import { LocalVerifyingStaticChecks, RootScopeChecks } from '@tooling/monorepo/config/checks';
import type { WorkspaceFamily } from '@tooling/monorepo/config/local-verifying';
import { RootTypecheck, Suites } from '@tooling/monorepo/config/local-verifying';
import type { IWorkspace } from '@tooling/monorepo/model';

import { CommandPrefix, ReviewId, staticIdOf, WorkspaceFamilyReach } from './catalog.mts';

type PlannedWorkspace = Pick<
  IWorkspace,
  'bundlesBuildScript' | 'hasBuildTask' | 'scripts' | 'suiteScript'
>;

/**
 * Defines the part of a repository an `--include` id is resolved against: a workspace found by
 * name.
 */
export interface WorkspaceLookup {
  readonly findWorkspace: (query: { readonly name: string }) => null | PlannedWorkspace;
}

const isWorkspaceFamily = (value: string): value is WorkspaceFamily =>
  Object.hasOwn(WorkspaceFamilyReach, value);

const FixedCheckIds = new Set([
  ReviewId,
  ...LocalVerifyingStaticChecks.map(staticIdOf),
  RootTypecheck.id,
  ...Object.values(RootScopeChecks).map(check => check.id),
  ...Suites.map(suite => `suite:${suite.directory}`),
]);

/**
 * Defines a command that runs the Playwright e2e suite or a workspace's integration suite, which
 * local verification never runs: both need the docker stack, and CI alone runs them.
 */
const DockerSuiteCommand = /\btest:(?:integration|e2e)\b|\bplaywright\b/;

/**
 * Answers whether an `--include` id names a check the planner can produce.
 *
 * @returns {boolean}
 *   Whether the id names a command other than a docker-backed suite, a fixed check, or a
 *   workspace-scoped family whose script the named workspace carries.
 */
const isRecognizedInclude = (id: string, repository: WorkspaceLookup): boolean => {
  if (id.startsWith(CommandPrefix)) {
    return id.length > CommandPrefix.length && !DockerSuiteCommand.test(id);
  }
  const separator = id.indexOf(':');
  const family = id.slice(0, separator);
  const workspace = repository.findWorkspace({ name: id.slice(separator + 1) });
  return (
    FixedCheckIds.has(id) ||
    (isWorkspaceFamily(family) && workspace !== null && WorkspaceFamilyReach[family](workspace))
  );
};

/**
 * Lists the `--include` ids that name no check the planner can produce.
 *
 * The flag `--include` is how a CI failure is reproduced, so an id that selects nothing reports a
 * pass over a check that never ran. Refusing it at plan time is what stops a stale id (one a
 * renamed family or a removed workspace left behind) from reading as a pass.
 *
 * @returns {string[]} The ids that name no check, in the order given.
 */
export const unrecognizedIncludes = (
  ids: readonly string[],
  repository: WorkspaceLookup,
): string[] => ids.filter(id => !isRecognizedInclude(id, repository));
