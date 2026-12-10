import type {
  AdmitsPolicy,
  CheckCondition,
  CommandCheck,
  ConditionTrigger,
  GitTrigger,
  LocalVerificationPolicy,
  RepositoryValidator,
  SelectionOf,
} from '../../config/checks.mts';

import {
  AdmittedSelections,
  CheckPosture,
  CheckRewritesOnly,
  CheckTool,
  CheckTools,
  CheckTrigger,
  CoveredWorkspaces,
  GitTriggers,
  LocalVerificationAction,
  PostureIsOn,
  ReportOnlyPostures,
  RepositoryValidators,
  SelectionInputs,
  SelectionPolicy,
} from '../../config/checks.mts';

export const isGitTrigger = (trigger: CheckTrigger): trigger is GitTrigger =>
  GitTriggers.includes(trigger as GitTrigger);

/**
 * Defines the discriminant of {@link Selected}: `idle` where a policy runs nothing, and `run` where
 * it runs the check.
 */
export const SelectedKind = Object.freeze({ Idle: 'idle', Run: 'run' } as const);

export type SelectedKind = (typeof SelectedKind)[keyof typeof SelectedKind];

export type CheckScopes = {
  readonly [K in CommandCheck]: SelectionOf<K>;
};

/**
 * Defines a command check paired with a selection policy that check admits.
 */
export type CheckSelection = {
  readonly [P in SelectionPolicy]: { readonly policy: P; readonly tool: AdmitsPolicy<P> };
}[SelectionPolicy];

/**
 * Defines the repository validators on at one trigger, with the posture each takes there; a
 * validator absent from it is off.
 */
export type MemberRow = ReadonlyMap<
  RepositoryValidator,
  Exclude<CheckPosture, typeof CheckPosture.Off>
>;

export type MemberSchedule = Readonly<Record<CheckTrigger, MemberRow>>;

/**
 * Defines one trigger's resolved row: a posture for every check, `off` wherever the trigger does
 * not admit it.
 */
export type ScheduleRow = Readonly<Record<CheckTool, CheckPosture>>;

export type CheckSchedule = Readonly<Record<CheckTrigger, ScheduleRow>>;

/**
 * Defines the conditions resolved at each trigger that admits one; a check absent from a row runs
 * there whenever its posture says.
 */
export type ConditionSchedule = Readonly<
  Record<ConditionTrigger, Readonly<Partial<Record<CheckTool, CheckCondition>>>>
>;

/**
 * Resolves the workspaces a check selected by `affected` covers.
 */
export const coveredWorkspacesOf = (
  tool: AdmitsPolicy<typeof SelectionPolicy.Affected>,
): 'every' | readonly string[] => CoveredWorkspaces[tool];

/**
 * Defines what a policy selects: nothing, or a run over the workspaces the change reached that the
 * check covers, which is empty where the policy reads no workspace.
 */
export type Selected =
  | { readonly kind: typeof SelectedKind.Idle }
  | { readonly kind: typeof SelectedKind.Run; readonly reached: readonly string[] };

/**
 * Defines what a policy reads to decide.
 */
export interface SelectionScope {
  /**
   * The workspaces the changed paths reach, derived on first use, since deriving them can cost a
   * process.
   */
  readonly affected: () => readonly string[];
  /**
   * The repository-relative paths the trigger covers.
   */
  readonly paths: readonly string[];
  /**
   * The paths among {@link SelectionScope.paths} the change added, deleted or swapped between a
   * file and a symlink, a rename counting as both an addition and a deletion.
   */
  readonly structuralPaths: readonly string[];
}

const matchesAny = (paths: readonly string[], inputs: readonly RegExp[]): boolean =>
  paths.some(path => inputs.some(input => input.test(path)));

/**
 * Decides whether a selection's policy runs its check over what changed, and over which workspaces.
 */
export const applySelection = (
  selection: CheckSelection,
  { affected, paths, structuralPaths }: SelectionScope,
): Selected => {
  switch (selection.policy) {
    case SelectionPolicy.Affected: {
      const covered = coveredWorkspacesOf(selection.tool);
      const reached = affected().filter(name => covered === 'every' || covered.includes(name));
      return reached.length === 0
        ? { kind: SelectedKind.Idle }
        : { kind: SelectedKind.Run, reached };
    }
    case SelectionPolicy.Paths: {
      const { changed, structural } = SelectionInputs[selection.tool];
      return matchesAny(paths, changed) || matchesAny(structuralPaths, structural)
        ? { kind: SelectedKind.Run, reached: [] }
        : { kind: SelectedKind.Idle };
    }
    case SelectionPolicy.Unfiltered:
      return { kind: SelectedKind.Run, reached: [] };
  }
};

export const rowOf = (postureOf: (tool: CheckTool) => CheckPosture): ScheduleRow => ({
  [CheckTool.Cspell]: postureOf(CheckTool.Cspell),
  [CheckTool.Eslint]: postureOf(CheckTool.Eslint),
  [CheckTool.EslintTyped]: postureOf(CheckTool.EslintTyped),
  [CheckTool.Jsdoc]: postureOf(CheckTool.Jsdoc),
  [CheckTool.Prettier]: postureOf(CheckTool.Prettier),
  [CheckTool.RuleCards]: postureOf(CheckTool.RuleCards),
  [CheckTool.RuleDiff]: postureOf(CheckTool.RuleDiff),
  [CheckTool.Test]: postureOf(CheckTool.Test),
  [CheckTool.Typecheck]: postureOf(CheckTool.Typecheck),
  [CheckTool.Validators]: postureOf(CheckTool.Validators),
});

/**
 * Lowers a row to report only: Prettier off, every other check that is on set to warn, and every
 * check that is off left off.
 *
 * A rewrite of a file a running agent holds makes that agent's next edit fail as stale, so the held
 * files are checked with no posture that rewrites.
 */
export const reportOnlyRow = (row: ScheduleRow): ScheduleRow =>
  rowOf(tool => (CheckRewritesOnly[tool] ? CheckPosture.Off : ReportOnlyPostures[row[tool]]));

export const scheduleOf = (
  postureOf: (trigger: CheckTrigger, tool: CheckTool) => CheckPosture,
): CheckSchedule => ({
  [CheckTrigger.AfterEdit]: rowOf(tool => postureOf(CheckTrigger.AfterEdit, tool)),
  [CheckTrigger.AtCommit]: rowOf(tool => postureOf(CheckTrigger.AtCommit, tool)),
  [CheckTrigger.AtPush]: rowOf(tool => postureOf(CheckTrigger.AtPush, tool)),
  [CheckTrigger.AtStop]: rowOf(tool => postureOf(CheckTrigger.AtStop, tool)),
  [CheckTrigger.AtSubagentStop]: rowOf(tool => postureOf(CheckTrigger.AtSubagentStop, tool)),
});

const memberEntriesOf = (
  validator: RepositoryValidator,
  posture: CheckPosture,
): readonly (readonly [RepositoryValidator, Exclude<CheckPosture, typeof CheckPosture.Off>])[] => {
  switch (posture) {
    case CheckPosture.Block:
    case CheckPosture.Fix:
    case CheckPosture.Warn:
      return [[validator, posture]];
    case CheckPosture.Off:
      return [];
  }
};

const memberRowOf = (postureOf: (validator: RepositoryValidator) => CheckPosture): MemberRow =>
  new Map(
    RepositoryValidators.flatMap(validator => memberEntriesOf(validator, postureOf(validator))),
  );

export const memberScheduleOf = (
  postureOf: (trigger: CheckTrigger, validator: RepositoryValidator) => CheckPosture,
): MemberSchedule => ({
  [CheckTrigger.AfterEdit]: memberRowOf(validator => postureOf(CheckTrigger.AfterEdit, validator)),
  [CheckTrigger.AtCommit]: memberRowOf(validator => postureOf(CheckTrigger.AtCommit, validator)),
  [CheckTrigger.AtPush]: memberRowOf(validator => postureOf(CheckTrigger.AtPush, validator)),
  [CheckTrigger.AtStop]: memberRowOf(validator => postureOf(CheckTrigger.AtStop, validator)),
  [CheckTrigger.AtSubagentStop]: memberRowOf(validator =>
    postureOf(CheckTrigger.AtSubagentStop, validator),
  ),
});

/**
 * Defines the schedule with every cell off, which `CHECKS=off` runs.
 */
export const EveryCellOff: CheckSchedule = scheduleOf(() => CheckPosture.Off);

/**
 * Defines the member rows with every repository validator off, which `CHECKS=off` runs.
 */
export const EveryMemberOff: MemberSchedule = memberScheduleOf(() => CheckPosture.Off);

const HoldingRanks = {
  [CheckPosture.Block]: 3,
  [CheckPosture.Fix]: 2,
  [CheckPosture.Off]: 0,
  [CheckPosture.Warn]: 1,
} as const satisfies Record<CheckPosture, number>;

export const mostHoldingOf = (row: MemberRow): CheckPosture =>
  [...row.values()].reduce(
    (most: CheckPosture, posture) => (HoldingRanks[posture] > HoldingRanks[most] ? posture : most),
    CheckPosture.Off,
  );

const admittedPolicy = <P extends SelectionPolicy>(
  admitted: readonly [P, ...P[]],
  policy: SelectionPolicy | undefined,
): P => admitted.find(candidate => candidate === policy) ?? admitted[0];

export const scopesOf = (
  policyOf: (tool: CommandCheck) => SelectionPolicy | undefined,
): CheckScopes => ({
  [CheckTool.Test]: admittedPolicy(AdmittedSelections[CheckTool.Test], policyOf(CheckTool.Test)),
  [CheckTool.Typecheck]: admittedPolicy(
    AdmittedSelections[CheckTool.Typecheck],
    policyOf(CheckTool.Typecheck),
  ),
  [CheckTool.Validators]: admittedPolicy(
    AdmittedSelections[CheckTool.Validators],
    policyOf(CheckTool.Validators),
  ),
});

/**
 * Defines the scopes where no settings file names one: each check's first admitted one.
 */
export const DefaultScopes: CheckScopes = scopesOf(() => undefined);

/**
 * Pairs a command check with the scope the resolved scopes give it.
 */
export const selectionOf = (scopes: CheckScopes, tool: CommandCheck): CheckSelection => {
  switch (tool) {
    case CheckTool.Test:
      return { policy: scopes[tool], tool };
    case CheckTool.Typecheck:
      return { policy: scopes[tool], tool };
    case CheckTool.Validators:
      return { policy: scopes[tool], tool };
  }
};

export const conditionsOf = (
  conditionAt: (trigger: ConditionTrigger, tool: CheckTool) => CheckCondition | undefined,
): ConditionSchedule => ({
  [CheckTrigger.AtPush]: Object.fromEntries(
    CheckTools.flatMap(tool => {
      const condition = conditionAt(CheckTrigger.AtPush, tool);
      return condition === undefined ? [] : [[tool, condition] as const];
    }),
  ),
});

/**
 * Defines the conditions where no settings file sets one, which `CHECKS=off` runs.
 */
export const NoConditions: ConditionSchedule = conditionsOf(() => undefined);

export const localVerificationOf = (
  policyOf: (action: LocalVerificationAction) => LocalVerificationPolicy,
): Readonly<Record<LocalVerificationAction, LocalVerificationPolicy>> => ({
  [LocalVerificationAction.AddressingFeedback]: policyOf(
    LocalVerificationAction.AddressingFeedback,
  ),
  [LocalVerificationAction.FixingCi]: policyOf(LocalVerificationAction.FixingCi),
});

/**
 * Lists the checks a resolved row turns on, in catalog order.
 */
export const checksOn = (row: ScheduleRow): CheckTool[] =>
  CheckTools.filter(tool => PostureIsOn[row[tool]]);
