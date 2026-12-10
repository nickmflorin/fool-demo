import type { Argv, CommandResult, RunCommand } from '@tooling/lib/processes';
import { runToEnd } from '@tooling/lib/processes';
import type {
  CheckPosture,
  CommandCheck,
  RepositoryValidator,
} from '@tooling/monorepo/config/checks';
import {
  CheckCommands,
  RepositoryValidators,
  ValidatorPathspecs,
} from '@tooling/monorepo/config/checks';
import type { CheckSelection, MemberRow, SelectionScope } from '@tooling/monorepo/model/checks';
import { applySelection } from '@tooling/monorepo/model/checks';

export const LibraryCheck: Argv = ['yarn', 'libs:check'];

export type CommandPlan =
  | { readonly commands: readonly Argv[]; readonly kind: 'run' }
  | { readonly kind: 'idle' };

/**
 * Defines how a check runs the local-verifying script: by its path from the checkout root, never
 * through `yarn workspace`, which starts it in the workspace's directory, where a git hook's
 * `GIT_DIR` makes git resolve that directory as the work tree's root.
 */
const LocalVerifying: Argv = [
  'node',
  'tooling/agents/src/skills/local-verifying/scripts/local-verifying/exec.mts',
];

/**
 * Defines the command that runs one family of local-verifying's planned checks, which the `test`
 * and `typecheck` cells hand their work to, so the specs related to the change run with coverage
 * held over it, and every pass is recorded in the ledger a later run reuses.
 */
const LocalVerifyingFamily: Argv = [...LocalVerifying, 'families'];

const CommitChange: Argv = ['--index', '--base', 'HEAD'];

export type ChangeReadOptions = Pick<ReachedWorkspacesOptions, 'index'>;

const familiesCommandOf = (
  families: readonly CommandCheck[],
  { index }: ChangeReadOptions,
): Argv => [...LocalVerifyingFamily, ...families, ...(index ? CommitChange : [])];

/**
 * Builds the commands a selected check runs.
 */
const commandsOf = (tool: CommandCheck, options: ChangeReadOptions): CommandPlan => {
  switch (tool) {
    case 'test':
    case 'typecheck':
      return { commands: [familiesCommandOf([tool], options)], kind: 'run' };
    case 'validators':
      return { commands: [CheckCommands[tool]], kind: 'run' };
  }
};

/**
 * Defines the checks that hand their work to local-verifying, whose own plan decides what the
 * change reaches, so no selection is derived for them first.
 */
const FamilyChecks: readonly CommandCheck[] = ['typecheck', 'test'];

export interface PlanOptions extends ChangeReadOptions {
  readonly scope: SelectionScope;
}

export const planOf = (selection: CheckSelection, { index, scope }: PlanOptions): CommandPlan => {
  if (FamilyChecks.includes(selection.tool)) {
    return commandsOf(selection.tool, { index });
  }
  const selected = applySelection(selection, scope);
  return selected.kind === 'idle' ? selected : commandsOf(selection.tool, { index });
};

export interface PlannedCheck {
  /**
   * The name the check's findings are reported under, where it differs from its tool's: the
   * typecheck and the suites, where one local-verifying run carries both.
   */
  readonly label?: string;
  /**
   * The pathspecs covering what the check reads, or `null` where it reads the whole tree.
   */
  readonly pathspecs: null | readonly string[];
  readonly plan: CommandPlan;
  readonly posture: Exclude<CheckPosture, 'off'>;
  readonly tool: CommandCheck;
}

const pathspecsUnionOf = (
  lists: readonly (null | readonly string[])[],
): null | readonly string[] => {
  const union = lists.every(list => list !== null) ? [...new Set(lists.flat())] : [];
  return union.length === 0 ? null : union;
};

/**
 * Resolves the pathspecs a commit hides its other changes within while the planned checks run,
 * covering what every one of them reads, or `null` where any of them reads the whole tree.
 */
export const hiddenPathspecsOf = (planned: readonly PlannedCheck[]): null | readonly string[] =>
  pathspecsUnionOf(planned.map(({ pathspecs }) => pathspecs));

/**
 * Folds the typecheck and the suites into one local-verifying run where both run at one posture.
 *
 * Where their postures differ, each keeps a run of its own, so a failure lands on its own posture.
 */
export const withFamiliesMerged = (
  planned: readonly PlannedCheck[],
  options: ChangeReadOptions,
): PlannedCheck[] => {
  const families = planned.filter(
    ({ plan, tool }) => plan.kind === 'run' && FamilyChecks.includes(tool),
  );
  const [first, second] = families;
  if (families.length !== 2 || first.posture !== second.posture) {
    return [...planned];
  }
  const merged: PlannedCheck = {
    label: FamilyChecks.join(' and '),
    pathspecs: null,
    plan: { commands: [familiesCommandOf(FamilyChecks, options)], kind: 'run' },
    posture: first.posture,
    tool: first.tool,
  };
  return planned.flatMap(check => (check === first ? [merged] : check === second ? [] : [check]));
};

const validatorsCommandOf = (named: readonly RepositoryValidator[]): Argv =>
  named.length === RepositoryValidators.length
    ? CheckCommands.validators
    : [...CheckCommands.validators, ...named];

export const validatorPlansOf = (members: MemberRow): PlannedCheck[] =>
  [...new Set(members.values())].map(posture => {
    const named = RepositoryValidators.filter(validator => members.get(validator) === posture);
    return {
      pathspecs: pathspecsUnionOf(named.map(validator => ValidatorPathspecs[validator])),
      plan: { commands: [validatorsCommandOf(named)], kind: 'run' },
      posture,
      tool: 'validators',
    };
  });

/**
 * Defines how many lines of a failed command's output a finding carries, which is enough to name
 * the failure without burying the summary beneath a whole suite's log.
 */
const FailureTailLines = 40;

export const tailOf = ({ stderr, stdout }: CommandResult): string =>
  `${stdout}${stderr}`.trimEnd().split('\n').slice(-FailureTailLines).join('\n');

export interface ReachedWorkspacesOptions {
  readonly cwd: string;
  /**
   * Whether the change is the commit's: the index measured against `HEAD`, which is what a commit
   * records, rather than the working tree measured against the branch's base.
   *
   * A commit is judged on the files it stages, so its cost does not grow with the branch it lands
   * on.
   */
  readonly index: boolean;
  readonly run: RunCommand;
}

/**
 * Asks the local-verifying skill which workspaces the checkout's change reaches: each owning a
 * changed file, and each with a file that imports one.
 *
 * @throws {CommandInterruptedError} If a signal ended the selection.
 * @throws {Error} If the selection fails, which refuses the operation rather than checking nothing.
 */
export const reachedWorkspacesOf = ({ cwd, index, run }: ReachedWorkspacesOptions): string[] => {
  const result = runToEnd(run, [...LocalVerifying, 'reached', ...(index ? CommitChange : [])], {
    cwd,
  });
  if (result.status !== 0) {
    throw new Error(`the reached workspaces could not be derived: ${tailOf(result)}`);
  }
  return result.stdout.split(/\s+/).filter(name => name !== '');
};
