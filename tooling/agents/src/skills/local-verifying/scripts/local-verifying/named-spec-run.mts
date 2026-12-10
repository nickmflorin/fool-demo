import { CheckFamily } from '@tooling/monorepo/config/local-verifying';
import type { IRepository, IWorkspace } from '@tooling/monorepo/model';

import type { CheckAtBase, SessionCheckout } from './types.mts';

import { judgmentCallRefusalOf } from './waive.mts';
import { namedSpecCommandOf } from './workspace-checks.mts';

/**
 * Defines what a named-spec run resolves to: the command that runs the specs, or the refusal that
 * says why it cannot.
 */
export type NamedSpecCommand =
  | { readonly command: string; readonly refusal?: never; readonly specs: readonly string[] }
  | { readonly command?: never; readonly refusal: string; readonly specs?: never };

/**
 * Defines the checkout and the spec files, named relative to its root, that
 * {@link namedSpecCommandFor} resolves a check against.
 */
export interface NamedSpecCommandOptions extends SessionCheckout {
  readonly specs: readonly string[];
}

const vitestWorkspaceOf = (check: CheckAtBase, repository: IRepository): IWorkspace | null => {
  if (check.family !== CheckFamily.Test || check.directory === undefined) {
    return null;
  }
  const workspace = repository.findWorkspace({ path: check.directory });
  return workspace?.hasVitest === true ? workspace : null;
};

/**
 * Builds the command that runs a planned test check over the named spec files, or the refusal
 * naming why the check cannot be run that way.
 *
 * @param {CheckAtBase} check The planned check to run over the specs.
 * @param {NamedSpecCommandOptions} options The session's checkout and the named specs.
 *
 * @returns {NamedSpecCommand} The command with the sorted, de-duplicated specs, or the refusal.
 */
export const namedSpecCommandFor = (
  check: CheckAtBase,
  { specs, ...session }: NamedSpecCommandOptions,
): NamedSpecCommand => {
  const workspace = vitestWorkspaceOf(check, session.repository);
  if (workspace === null) {
    return { refusal: `${check.id} is not the test check of a workspace that runs Vitest` };
  }
  const refusal = judgmentCallRefusalOf(check, {
    failedRunRefusal: `its last run failed, so rerun it with \`run ${check.id}\``,
    session,
  });
  if (refusal !== null) {
    return { refusal: `cannot run ${check.id} over named specs: ${refusal}` };
  }
  const named = [...new Set(specs)].toSorted();
  const problems = named.flatMap(path => {
    const problem = workspace.specPathProblemOf(path);
    return problem === null ? [] : [`${path} ${problem}`];
  });
  if (problems.length > 0) {
    return { refusal: `cannot run ${check.id} over named specs: ${problems.join('; ')}` };
  }
  return { command: namedSpecCommandOf(workspace, named), specs: named };
};
