import { CheckFamily } from './local-verifying.mts';

/**
 * Defines the checks the schedule can run.
 */
export const CheckTool = Object.freeze({
  Cspell: 'cspell',
  Eslint: 'eslint',
  EslintTyped: 'eslint-typed',
  Jsdoc: 'jsdoc',
  Prettier: 'prettier',
  RuleCards: 'rule-cards',
  RuleDiff: 'rule-diff',
  Test: 'test',
  Typecheck: 'typecheck',
  Validators: 'validators',
} as const);

export type CheckTool = (typeof CheckTool)[keyof typeof CheckTool];

/**
 * Defines the checks the schedule can run, in the order the reference page lists them.
 */
export const CheckTools = [
  CheckTool.Prettier,
  CheckTool.Eslint,
  CheckTool.EslintTyped,
  CheckTool.Cspell,
  CheckTool.Jsdoc,
  CheckTool.RuleCards,
  CheckTool.RuleDiff,
  CheckTool.Validators,
  CheckTool.Typecheck,
  CheckTool.Test,
] as const;

/**
 * Defines the triggers, named for when they fire rather than for what they check. Each fires on its
 * own:
 *
 * 1. `after-edit`: the check runner's PostToolUse pass, over the one file the Edit, Write or
 *    MultiEdit tool just produced. Whatever a checker finds here reaches the agent on that tool
 *    call, while the file is open and before the next edit into it.
 * 2. `at-subagent-stop`: the runner's SubagentStop pass, over the files the stopping subagent
 *    wrote. Subagents write most of the code, and a block at this trigger reaches only that
 *    subagent as its next instruction, so the agent that wrote a breach fixes it with its context
 *    warm.
 * 3. `at-stop`: the runner's Stop pass, over the session's changed set, the files the session wrote
 *    through a file-writing tool that still differ from HEAD or are untracked, in every checkout
 *    the session touched. A file a Bash command wrote is not in it. Whatever a holding posture
 *    finds here reopens the turn for the agent; anything else is shown to the developer as the turn
 *    ends.
 * 4. `at-commit`: the pre-commit hook, over the staged files, for every commit made in the checkout
 *    whoever makes it. A holding posture refuses the commit.
 * 5. `at-push`: the pre-push hook, over the workspaces the pushed commits reach. A holding posture
 *    refuses the push.
 *
 * The local-verifying skill is no trigger here: it runs when someone asks, plans its own checks
 * from the branch's change, and always runs {@link LocalVerifyingStaticChecks}.
 *
 * None is the moment the text is written. The names say `AFTER` and `AT` rather than `ON` because a
 * cell read as "on edit" invites the reading that a checker shapes text before it exists, which
 * only the rule corpus does.
 */
export const CheckTrigger = Object.freeze({
  AfterEdit: 'after-edit',
  AtCommit: 'at-commit',
  AtPush: 'at-push',
  AtStop: 'at-stop',
  AtSubagentStop: 'at-subagent-stop',
} as const);

export type CheckTrigger = (typeof CheckTrigger)[keyof typeof CheckTrigger];

/**
 * Defines the triggers in the order they fire, which the reference page lists them in.
 */
export const CheckTriggers = [
  CheckTrigger.AfterEdit,
  CheckTrigger.AtSubagentStop,
  CheckTrigger.AtStop,
  CheckTrigger.AtCommit,
  CheckTrigger.AtPush,
] as const;

/**
 * Defines the triggers a git hook fires, where a checker that cannot run refuses the operation
 * rather than noting it, because the hook is the last gate before the content is shared.
 */
export const GitTriggers = [
  CheckTrigger.AtCommit,
  CheckTrigger.AtPush,
] as const satisfies readonly CheckTrigger[];

export type GitTrigger = (typeof GitTriggers)[number];

/**
 * Defines what happens to a checker's findings at a trigger, in terms of who has to act before the
 * turn may end or the commit or push may proceed:
 *
 * 1. `fix`: every finding is resolved first. The tool rewrites what it has a fixer for and the
 *    output lists the files it rewrote; whatever remains is handed back with the turn held or with
 *    the commit or push refused, and is resolved by hand. A held turn is a `decision: block` after
 *    an edit or at Stop. For a check with no fixer this is the same as `block`.
 * 2. `block`: the tool rewrites nothing. Every finding, fixable or not, holds the turn or refuses
 *    the commit or push, exactly as `fix` does with what it could not rewrite. For a machine that
 *    wants to see what the fixer would have changed rather than find it in the next diff.
 * 3. `warn`: nothing is rewritten and nothing is held. After an edit the findings are injected as
 *    `additionalContext` beside the tool result; at Stop they are shown to the developer as a
 *    `systemMessage` and the turn ends, because Stop context would continue the conversation; at a
 *    commit or a push they are printed and the git operation proceeds.
 * 4. `off`: the checker does not run at this trigger, and nothing is heard from it.
 */
export const CheckPosture = Object.freeze({
  Block: 'block',
  Fix: 'fix',
  Off: 'off',
  Warn: 'warn',
} as const);

export type CheckPosture = (typeof CheckPosture)[keyof typeof CheckPosture];

/**
 * Defines the postures from the most holding to the least, the order the reference page groups the
 * checks on by default in.
 */
export const CheckPostures = [
  CheckPosture.Fix,
  CheckPosture.Block,
  CheckPosture.Warn,
  CheckPosture.Off,
] as const;

/**
 * Defines the conditions a cell may carry beside its posture, a cell set without one running
 * whenever its posture says:
 *
 * 1. `ready-pull-request`: the cell runs only for a push to a branch whose pull request is open and
 *    not a draft, and is skipped, with a note, where no pushed branch has one or GitHub cannot say.
 */
export const CheckCondition = Object.freeze({ ReadyPullRequest: 'ready-pull-request' } as const);

export type CheckCondition = (typeof CheckCondition)[keyof typeof CheckCondition];

export const CheckConditions = Object.values(CheckCondition);

/**
 * Defines the triggers a condition may be set at: the push alone, since only a pushed branch has a
 * pull request to read.
 */
export const ConditionTriggers = [CheckTrigger.AtPush] as const satisfies readonly CheckTrigger[];

export type ConditionTrigger = (typeof ConditionTriggers)[number];

/**
 * Defines the policies that decide, where a check is admitted and on, whether what changed narrows
 * it:
 *
 * 1. `unfiltered`: the check runs whole, whatever changed.
 * 2. `affected`: the check runs where a workspace it covers is among those the local-verifying
 *    skill's `reached` command lists for the change, each owning a changed file, importing one, or
 *    reading one in its suites. The `typecheck` and `test` checks admit the policy but never read
 *    it, because the hook hands them to local-verifying's `families` command before any selection
 *    is applied.
 * 3. `paths`: the check runs where a changed path matches an input it declares for any change, or
 *    a path the change adds, deletes or turns into a symlink matches one it declares for those
 *    alone, for a check no workspace owns or one whose verdict reads those inputs alone.
 *
 * A policy never adds a trigger: a check runs only where it is admitted and on, and its policy
 * decides only whether it runs there.
 */
export const SelectionPolicy = Object.freeze({
  Affected: 'affected',
  Paths: 'paths',
  Unfiltered: 'unfiltered',
} as const);

export type SelectionPolicy = (typeof SelectionPolicy)[keyof typeof SelectionPolicy];

export const SelectionPolicies = Object.values(SelectionPolicy);

/**
 * Defines the checks that run as a command over the tree rather than over files, in the order they
 * run, which are the checks a scope narrows.
 */
export const CommandChecks = [
  CheckTool.Validators,
  CheckTool.Typecheck,
  CheckTool.Test,
] as const satisfies readonly CheckTool[];

export type CommandCheck = (typeof CommandChecks)[number];

/**
 * Defines the repository validators the `validators` check runs, each a root script or a yarn
 * builtin.
 *
 * Each costs a few seconds, so the whole list runs wherever the check is on, whatever changed: a
 * path filter precise enough to skip one never stays precise, and a filter that misses an input
 * skips a check that would have failed.
 */
export const RepositoryValidator = Object.freeze({
  AgentsCheck: 'agents:check',
  Constraints: 'constraints',
  DictionaryCheck: 'dictionary:check',
  DocsAxesCheck: 'docs:axes:check',
  DocsBoundariesCheck: 'docs:boundaries:check',
  DocsCheckScheduleCheck: 'docs:check-schedule:check',
  DocsExamplesCheck: 'docs:examples:check',
  DocsFeedbackRubricCheck: 'docs:feedback-rubric:check',
  DocsHookOverridesCheck: 'docs:hook-overrides:check',
  DocsHooksCheck: 'docs:hooks:check',
  DocsIndexCheck: 'docs:index:check',
  DocsInventoriesCheck: 'docs:inventories:check',
  DocsLayersCheck: 'docs:layers:check',
  DocsLinksCheck: 'docs:links:check',
  DocsPathsCheck: 'docs:paths:check',
  DocsPluginsCliCheck: 'docs:plugins-cli:check',
  DocsPluginsIndexCheck: 'docs:plugins-index:check',
  DocsReferencesCheck: 'docs:references:check',
  DocsRuleScopeCheck: 'docs:rule-scope:check',
  DocsSkillsIndexCheck: 'docs:skills-index:check',
  DocsStructureCheck: 'docs:structure:check',
  DocsTouchpointsCheck: 'docs:touchpoints:check',
  DocsTreesCheck: 'docs:trees:check',
  DocsVocabularyCheck: 'docs:vocabulary:check',
  GeneratedMarksCheck: 'generated:marks:check',
  RulesBuildCheck: 'rules:build:check',
  RulesCheck: 'rules:check',
  RulesMirrorCeilingCheck: 'rules:mirror-ceiling:check',
  RulesReachCheck: 'rules:reach:check',
  SettingsCheck: 'settings:check',
  SymlinksCheck: 'symlinks:check',
  WorkspacesCheck: 'workspaces:check',
  WorkspacesGlobsCheck: 'workspaces:globs:check',
} as const);

export type RepositoryValidator = (typeof RepositoryValidator)[keyof typeof RepositoryValidator];

export const RepositoryValidators = Object.values(RepositoryValidator);

/**
 * Defines the triggers each check may run at.
 *
 * A check that compiles a program or runs a suite never runs after an edit, at a subagent's stop or
 * at Stop, where it would read a tree that is still mid-edit. The repository validators never run
 * there either: those triggers exist to make the agent fix what it writes while it writes it, and a
 * validator is run where someone asks for it.
 */
export const AdmittedTriggers = {
  [CheckTool.Cspell]: [CheckTrigger.AfterEdit, CheckTrigger.AtStop, CheckTrigger.AtCommit],
  [CheckTool.Eslint]: [CheckTrigger.AfterEdit, CheckTrigger.AtStop, CheckTrigger.AtCommit],
  [CheckTool.EslintTyped]: [CheckTrigger.AtCommit],
  [CheckTool.Jsdoc]: [CheckTrigger.AfterEdit, CheckTrigger.AtStop, CheckTrigger.AtCommit],
  [CheckTool.Prettier]: [CheckTrigger.AfterEdit, CheckTrigger.AtStop, CheckTrigger.AtCommit],
  [CheckTool.RuleCards]: [CheckTrigger.AtCommit],
  [CheckTool.RuleDiff]: [CheckTrigger.AtSubagentStop, CheckTrigger.AtStop, CheckTrigger.AtCommit],
  [CheckTool.Test]: [CheckTrigger.AtCommit, CheckTrigger.AtPush],
  [CheckTool.Typecheck]: [CheckTrigger.AtCommit, CheckTrigger.AtPush],
  [CheckTool.Validators]: [CheckTrigger.AtCommit, CheckTrigger.AtPush],
} as const satisfies Record<CheckTool, readonly [CheckTrigger, ...CheckTrigger[]]>;

/**
 * Defines the postures each check admits.
 *
 * Prettier admits `fix` and `off` alone, because a formatter that only reports is a formatter
 * nobody asked for.
 */
export const AdmittedPostures = {
  [CheckTool.Cspell]: CheckPostures,
  [CheckTool.Eslint]: CheckPostures,
  [CheckTool.EslintTyped]: CheckPostures,
  [CheckTool.Jsdoc]: CheckPostures,
  [CheckTool.Prettier]: [CheckPosture.Fix, CheckPosture.Off],
  [CheckTool.RuleCards]: CheckPostures,
  [CheckTool.RuleDiff]: [CheckPosture.Block, CheckPosture.Warn, CheckPosture.Off],
  [CheckTool.Test]: CheckPostures,
  [CheckTool.Typecheck]: CheckPostures,
  [CheckTool.Validators]: CheckPostures,
} as const satisfies Record<CheckTool, readonly [CheckPosture, ...CheckPosture[]]>;

/**
 * Defines the postures one check admits.
 */
export type PostureOf<K extends CheckTool> = (typeof AdmittedPostures)[K][number];

/**
 * Defines the policies each command check admits, the first being the one it takes where no
 * settings file names one:
 *
 * 1. **The validators**: `unfiltered` alone, because a path filter over them is the precision this
 *    schedule gave up on.
 * 2. **The typecheck and the suites**: `affected` alone, which they never read, because the hook
 *    hands them to local-verifying's `families` command, whose own plan decides what the change
 *    reaches, before any selection is applied.
 * 3. **The api's structure validator**: `unfiltered` beside its own policies, for a machine that
 *    would rather pay the run than trust the filter.
 */
export const AdmittedSelections = {
  [CheckTool.Test]: [SelectionPolicy.Affected],
  [CheckTool.Typecheck]: [SelectionPolicy.Affected],
  [CheckTool.Validators]: [SelectionPolicy.Unfiltered],
} as const satisfies Record<CommandCheck, readonly [SelectionPolicy, ...SelectionPolicy[]]>;

export type SelectionOf<K extends CommandCheck> = (typeof AdmittedSelections)[K][number];

/**
 * Selects the command checks that admit one policy.
 *
 * @template P The policy the selected checks admit.
 */
export type AdmitsPolicy<P extends SelectionPolicy> = {
  [K in CommandCheck]: P extends SelectionOf<K> ? K : never;
}[CommandCheck];

/**
 * Defines the marker for a check that covers whichever workspaces the change reaches.
 */
export const CoveredScope = Object.freeze({ Every: 'every' } as const);

export type CoveredScope = (typeof CoveredScope)[keyof typeof CoveredScope];

/**
 * Defines the workspaces each check admitting `affected` covers: the ones whose being reached runs
 * it, or `every` for a check that runs over whichever workspaces the change reaches.
 */
export const CoveredWorkspaces = {
  [CheckTool.Test]: CoveredScope.Every,
  [CheckTool.Typecheck]: CoveredScope.Every,
} as const satisfies Record<
  AdmitsPolicy<typeof SelectionPolicy.Affected>,
  CoveredScope | readonly [string, ...string[]]
>;

/**
 * Defines the patterns one `paths` check matches, split by whether a match needs any change or one
 * that alters which files exist.
 */
export interface PathSelectionInputs {
  /**
   * The patterns matched against every changed path.
   */
  readonly changed: readonly RegExp[];
  /**
   * The patterns matched only against the paths a change added, deleted or swapped between a file
   * and a symlink.
   */
  readonly structural: readonly RegExp[];
}

/**
 * Defines the paths each check admitting `paths` reads.
 *
 * The api's structure validator reads which files and folders exist under `src/` and never what a
 * file holds, so a change that only edits files there cannot move its verdict.
 */
export const SelectionInputs = {} as const satisfies Record<
  AdmitsPolicy<typeof SelectionPolicy.Paths>,
  PathSelectionInputs
>;

/**
 * Defines the sentence the reference page prints beside each posture.
 */
export const PostureMeanings = {
  [CheckPosture.Block]:
    'The tool rewrites nothing; every finding holds the turn or refuses the commit or push.',
  [CheckPosture.Fix]:
    'Every finding is resolved first: the tool rewrites what it has a fixer for, and the rest ' +
    'holds the turn or refuses the commit or push.',
  [CheckPosture.Off]: 'The checker does not run at this trigger.',
  [CheckPosture.Warn]:
    'Nothing is rewritten and nothing is held; the findings are injected as context after an ' +
    'edit, shown to the developer at Stop, and printed at a commit or a push.',
} as const satisfies Record<CheckPosture, string>;

/**
 * Defines whether a checker set to each posture runs at its trigger.
 */
export const PostureIsOn = {
  [CheckPosture.Block]: true,
  [CheckPosture.Fix]: true,
  [CheckPosture.Off]: false,
  [CheckPosture.Warn]: true,
} as const satisfies Record<CheckPosture, boolean>;

/**
 * Defines the posture each posture takes in a report-only row, one that rewrites nothing and holds
 * nothing.
 */
export const ReportOnlyPostures = {
  [CheckPosture.Block]: CheckPosture.Warn,
  [CheckPosture.Fix]: CheckPosture.Warn,
  [CheckPosture.Off]: CheckPosture.Off,
  [CheckPosture.Warn]: CheckPosture.Warn,
} as const satisfies Record<CheckPosture, typeof CheckPosture.Off | typeof CheckPosture.Warn>;

/**
 * Defines whether each check only rewrites files, with no finding of its own to report.
 */
export const CheckRewritesOnly = {
  [CheckTool.Cspell]: false,
  [CheckTool.Eslint]: false,
  [CheckTool.EslintTyped]: false,
  [CheckTool.Jsdoc]: false,
  [CheckTool.Prettier]: true,
  [CheckTool.RuleCards]: false,
  [CheckTool.RuleDiff]: false,
  [CheckTool.Test]: false,
  [CheckTool.Typecheck]: false,
  [CheckTool.Validators]: false,
} as const satisfies Record<CheckTool, boolean>;

/**
 * Defines whether each check runs a set of member checks, whose most holding posture at a trigger
 * is the check's own posture there.
 */
export const CheckHasMembers = {
  [CheckTool.Cspell]: false,
  [CheckTool.Eslint]: false,
  [CheckTool.EslintTyped]: false,
  [CheckTool.Jsdoc]: false,
  [CheckTool.Prettier]: false,
  [CheckTool.RuleCards]: false,
  [CheckTool.RuleDiff]: false,
  [CheckTool.Test]: false,
  [CheckTool.Typecheck]: false,
  [CheckTool.Validators]: true,
} as const satisfies Record<CheckTool, boolean>;

/**
 * Defines the command checks the local-verifying skill runs on every run, in the order they run.
 */
export const LocalVerifyingStaticChecks = [
  CheckTool.Validators,
] as const satisfies readonly CommandCheck[];

export type LocalVerifyingCheck = (typeof LocalVerifyingStaticChecks)[number];

/**
 * Defines the one command each of {@link LocalVerifyingStaticChecks} runs, which the git hooks run
 * too, so the check local-verifying verified is the check a commit or a push runs.
 */
export const CheckCommands = {
  [CheckTool.Validators]: ['yarn', 'workspace', '@tooling/agents', 'validators'],
} as const satisfies Record<LocalVerifyingCheck, readonly [string, ...string[]]>;

/**
 * Defines the git pathspecs that cover what each command check reads, apart from the validators,
 * whose own are {@link ValidatorPathspecs}, with `null` for a check that reads the whole tree.
 */
export const CommandCheckPathspecs = {
  [CheckTool.Test]: null,
  [CheckTool.Typecheck]: null,
} as const satisfies Record<Exclude<CommandCheck, 'validators'>, null | readonly string[]>;

/**
 * Defines the git pathspecs that cover what each repository validator reads, with `null` for a
 * validator that reads the whole tree.
 */
export const ValidatorPathspecs = {
  [RepositoryValidator.AgentsCheck]: null,
  [RepositoryValidator.Constraints]: null,
  [RepositoryValidator.DictionaryCheck]: null,
  [RepositoryValidator.DocsAxesCheck]: null,
  [RepositoryValidator.DocsBoundariesCheck]: null,
  [RepositoryValidator.DocsCheckScheduleCheck]: null,
  [RepositoryValidator.DocsExamplesCheck]: null,
  [RepositoryValidator.DocsFeedbackRubricCheck]: null,
  [RepositoryValidator.DocsHookOverridesCheck]: null,
  [RepositoryValidator.DocsHooksCheck]: null,
  [RepositoryValidator.DocsIndexCheck]: null,
  [RepositoryValidator.DocsInventoriesCheck]: null,
  [RepositoryValidator.DocsLayersCheck]: null,
  [RepositoryValidator.DocsLinksCheck]: null,
  [RepositoryValidator.DocsPathsCheck]: null,
  [RepositoryValidator.DocsPluginsCliCheck]: null,
  [RepositoryValidator.DocsPluginsIndexCheck]: null,
  [RepositoryValidator.DocsReferencesCheck]: null,
  [RepositoryValidator.DocsRuleScopeCheck]: null,
  [RepositoryValidator.DocsSkillsIndexCheck]: null,
  [RepositoryValidator.DocsStructureCheck]: [':(top,glob)**/*.md'],
  [RepositoryValidator.DocsTouchpointsCheck]: null,
  [RepositoryValidator.DocsTreesCheck]: null,
  [RepositoryValidator.DocsVocabularyCheck]: null,
  [RepositoryValidator.GeneratedMarksCheck]: null,
  [RepositoryValidator.RulesBuildCheck]: null,
  [RepositoryValidator.RulesCheck]: null,
  [RepositoryValidator.RulesMirrorCeilingCheck]: null,
  [RepositoryValidator.RulesReachCheck]: null,
  [RepositoryValidator.SettingsCheck]: null,
  [RepositoryValidator.SymlinksCheck]: null,
  [RepositoryValidator.WorkspacesCheck]: null,
  [RepositoryValidator.WorkspacesGlobsCheck]: null,
} as const satisfies Record<RepositoryValidator, null | readonly string[]>;

/**
 * Defines the pull request actions that each take a {@link LocalVerificationPolicy} from the check
 * config:
 *
 * 1. `addressing-feedback`: answering a review's feedback on a pull request, a self-review's
 *    included.
 * 2. `fixing-ci`: fixing a pull request's failing checks.
 */
export const LocalVerificationAction = Object.freeze({
  AddressingFeedback: 'addressing-feedback',
  FixingCi: 'fixing-ci',
} as const);

export type LocalVerificationAction =
  (typeof LocalVerificationAction)[keyof typeof LocalVerificationAction];

export const LocalVerificationActions = Object.values(LocalVerificationAction);

/**
 * Defines the policies that decide whether a {@link LocalVerificationAction} starts a local
 * verification on its own:
 *
 * 1. `off`: the action never starts one.
 * 2. `ask`: the action asks the developer before it starts one.
 * 3. `run`: the action starts one without asking.
 */
export const LocalVerificationPolicy = Object.freeze({
  Ask: 'ask',
  Off: 'off',
  Run: 'run',
} as const);

export type LocalVerificationPolicy =
  (typeof LocalVerificationPolicy)[keyof typeof LocalVerificationPolicy];

export const LocalVerificationPolicies = Object.values(LocalVerificationPolicy);

/**
 * Defines the policies that decide what a session does where a local verification's plan lists a
 * run past the workspaces the change touches:
 *
 * 1. `ask`: the session presents the wide run and confirms it before it starts.
 * 2. `narrow`: the session runs only the checks of the workspaces the change touches, and leaves
 *    the rest to CI without asking.
 */
export const FanOutPolicy = Object.freeze({
  Ask: 'ask',
  Narrow: 'narrow',
} as const);

export type FanOutPolicy = (typeof FanOutPolicy)[keyof typeof FanOutPolicy];

export const FanOutPolicies = Object.values(FanOutPolicy);

/**
 * Defines what each check runs, as the reference page for the check schedule prints it.
 *
 * Keyed by every {@link CheckTool}, so a check added to the schedule fails to compile until it is
 * described here.
 */
export const CheckDescriptions = {
  [CheckTool.Cspell]: 'The spelling sweep',
  [CheckTool.Eslint]: 'The type-free ESLint tier, fixer included',
  [CheckTool.EslintTyped]: 'The whole ESLint configuration, type-aware rules and fixers',
  [CheckTool.Jsdoc]: 'The JSDoc shape check',
  [CheckTool.Prettier]: 'Prettier over the files ESLint does not format',
  [CheckTool.RuleCards]:
    'The requirements card files of the rules a commit changes, regenerated and re-staged',
  [CheckTool.RuleDiff]:
    'A model pass over the diff against the requirements of the rules it enforces, a breach ' +
    'reported with the requirement quoted',
  [CheckTool.Test]:
    "local-verifying's planned suites, the specs the change reaches with coverage over it",
  [CheckTool.Typecheck]: "local-verifying's planned typechecks, of each program the change enters",
  [CheckTool.Validators]: 'Every repository validator',
} as const satisfies Record<CheckTool, string>;

/**
 * Defines what each command check reads to narrow what it runs, as the reference page for the check
 * schedule prints it.
 *
 * Keyed by every {@link CommandCheck}, so a command check added to the schedule fails to compile
 * until it is described here.
 */
export const CheckReads = {
  [CheckTool.Test]: 'The typechecked workspaces and those whose suites read a non-comment change',
  [CheckTool.Typecheck]:
    'The owners of non-comment changes and the importers of a changed declaration',
  [CheckTool.Validators]: 'Nothing',
} as const satisfies Record<CommandCheck, string>;

/**
 * Defines the root-scope runs, Prettier's and ESLint's, whose report a moved input can change for
 * files a branch never touched.
 */
export const RootScopeCheck = Object.freeze({ Format: 'format', Lint: 'lint' } as const);

export type RootScopeCheck = (typeof RootScopeCheck)[keyof typeof RootScopeCheck];

export const RootScopeCheckKinds = Object.values(RootScopeCheck);

/**
 * Defines the bounds on background judgments: how many may start after an edit within a window,
 * and how long a started worker may live. A hand-off at Stop or a subagent's stop counts toward the
 * window and is never refused by it.
 *
 * The count is approximate: the check and the record of a start are not one atomic step, so two
 * sessions starting together can both pass at the last start the window admits. The bound exists to
 * limit spend, and an extra start costs one judgment.
 */
export const RuleDiffBackgroundStarts = Object.freeze({
  /**
   * The most background judgments that may start after an edit within one window.
   *
   * The limit sits above the highest rate any checkout has recorded, so it stops a runaway and
   * never ordinary use.
   */
  limit: 600,
  windowMs: 3600000,
  /**
   * The milliseconds a worker lives before its process group is killed, because nothing documents
   * the harness killing a detached process group on a hook timeout, on Esc or at the end of a
   * session, so the worker bounds its own life.
   */
  workerLifetimeMs: 60000,
} as const);

/**
 * Defines the milliseconds the Stop pass waits for the background judgments of the files it checks.
 */
export const RuleDiffStopWaitMs = 5000;

/**
 * Defines the milliseconds the SubagentStop pass waits for background judgments, longer than the
 * Stop wait because the judgment of a subagent's last writes takes longer to land.
 */
export const RuleDiffSubagentStopWaitMs = 20_000;

/**
 * Defines, per trigger, the milliseconds a rule-diff run waits for a background judgment, with
 * `null` where it never waits and judges the file itself.
 *
 * After the wait at Stop and SubagentStop, a file a live background judgment still holds is
 * reported as running, neither judged nor held.
 */
export const RuleDiffJoinWaits = {
  [CheckTrigger.AfterEdit]: null,
  [CheckTrigger.AtCommit]: null,
  [CheckTrigger.AtPush]: null,
  [CheckTrigger.AtStop]: RuleDiffStopWaitMs,
  [CheckTrigger.AtSubagentStop]: RuleDiffSubagentStopWaitMs,
} as const satisfies Record<CheckTrigger, null | number>;

/**
 * Defines, per trigger, whether a rule-diff run lists the dismissals in force.
 */
export const RuleDiffListsDismissals = {
  [CheckTrigger.AfterEdit]: false,
  [CheckTrigger.AtCommit]: false,
  [CheckTrigger.AtPush]: false,
  [CheckTrigger.AtStop]: true,
  [CheckTrigger.AtSubagentStop]: false,
} as const satisfies Record<CheckTrigger, boolean>;

/**
 * Defines, per trigger, whether a rule-diff run starts a background judgment of the file it checks
 * under the cap {@link RuleDiffBackgroundStarts} sets, apart from the hand-off
 * {@link RuleDiffHandsOff} decides.
 */
export const RuleDiffStartsBackground = {
  [CheckTrigger.AfterEdit]: true,
  [CheckTrigger.AtCommit]: false,
  [CheckTrigger.AtPush]: false,
  [CheckTrigger.AtStop]: false,
  [CheckTrigger.AtSubagentStop]: false,
} as const satisfies Record<CheckTrigger, boolean>;

/**
 * Defines, per trigger, whether a rule-diff run hands the files no verdict or live judgment settles
 * to background workers and waits on them, rather than judging them itself.
 */
export const RuleDiffHandsOff = {
  [CheckTrigger.AfterEdit]: false,
  [CheckTrigger.AtCommit]: false,
  [CheckTrigger.AtPush]: false,
  [CheckTrigger.AtStop]: true,
  [CheckTrigger.AtSubagentStop]: true,
} as const satisfies Record<CheckTrigger, boolean>;

/**
 * Defines, per trigger, whether a rule-diff run judges the staged content of a file rather than the
 * working tree's.
 */
export const RuleDiffReadsStaged = {
  [CheckTrigger.AfterEdit]: false,
  [CheckTrigger.AtCommit]: true,
  [CheckTrigger.AtPush]: false,
  [CheckTrigger.AtStop]: false,
  [CheckTrigger.AtSubagentStop]: false,
} as const satisfies Record<CheckTrigger, boolean>;

/**
 * Defines the milliseconds between two looks at a background judgment while a run waits for it.
 */
export const RuleDiffJoinPollMs = 100;

/**
 * Defines the milliseconds a model call may run before it is abandoned.
 */
export const RuleDiffTimeoutMs = 120_000;

/**
 * Defines the milliseconds a background claim may run past its bound before it counts as stale.
 *
 * The value is a judgment, not a measurement.
 */
export const RuleDiffClaimSlackMs = 5000;

/**
 * Defines the number of characters past which a file's diff is skipped and reported rather than
 * judged.
 */
export const RuleDiffMaxDiffCharacters = 60_000;

/**
 * Defines the most deprecated names the rule-diff prompt lists, so the prompt stays bounded however
 * many declarations carry `@deprecated`.
 *
 * The value is a judgment that leaves room well past the number of names the tree carries today.
 */
export const RuleDiffMaxDeprecatedNames = 300;

/**
 * Defines the most files whose judgments run at once.
 */
export const RuleDiffMaxParallelJudgments = 4;

/**
 * Defines the most files one hand-off worker judges.
 *
 * Two rounds of parallel judgments finish inside a worker's lifetime at the judgment times
 * recorded, and a file still queued when that lifetime ends is left to the commit, not yet judged.
 */
export const RuleDiffHandOffBatchSize = 2 * RuleDiffMaxParallelJudgments;

/**
 * Defines the most detached workers one hand-off launches.
 */
export const RuleDiffHandOffMaxWorkers = 4;

/**
 * Describes what decides the scope of one root-scope check.
 */
export interface RootScopeCheckInputs {
  /**
   * The repository-relative paths whose change alone moves the check.
   */
  readonly paths: readonly RegExp[];
  /**
   * The `yarn.lock` resolutions of the check's toolchain, with the resolved spec captured, so a
   * lockfile change that moves none of them leaves the scope alone.
   */
  readonly resolutions: RegExp;
  /**
   * The root scripts whose own definition is the check's command.
   */
  readonly rootScripts: readonly string[];
}

/**
 * Describes one root-scope check: what runs it, and the inputs that decide its scope.
 */
export interface RootScopeCheckDefinition extends RootScopeCheckInputs {
  readonly command: string;
  readonly family: CheckFamily;
  readonly id: string;
}

/**
 * Defines each root-scope check: the full-scope command that stands in for CI's root-scope run once
 * the branch moves a root input, and the inputs that decide whether it moved.
 *
 * A branch that moves one of those inputs selects CI's root lint and every workspace's Prettier
 * check at once, so it can break a file it never opened. The lint check reports errors only because
 * that is what fails CI: `eslint:root` exits non-zero on an error and never on a warning, and the
 * shared configuration enables no rule at `warn`. It runs through the ESLint cache, which a
 * configuration change drops wholesale, so the first run after the change lints every root file and
 * each re-run in a fix loop re-lints only what changed. A warning a configuration change adds to an
 * untouched file cannot be attributed to the branch without linting under the fork-point
 * configuration, which needs a second checkout.
 *
 * TypeScript is a lint input because the type-aware rules read the program it builds.
 */
export const RootScopeChecks = {
  [RootScopeCheck.Format]: {
    command: 'yarn prettier:cached',
    family: CheckFamily.Prettier,
    id: 'prettier:repo',
    paths: [/^\.prettierrc\.yaml$/, /^\.prettierignore$/, /^tooling\/prettier\//],
    resolutions: /^ {2}resolution: "((?:@[^/"]+\/)?[^@"]*prettier[^@"]*@[^"]+)"$/gm,
    rootScripts: ['prettier', 'prettier:root'],
  },
  [RootScopeCheck.Lint]: {
    command: 'yarn eslint:root:cached --quiet',
    family: CheckFamily.LintBroad,
    id: 'lint-broad:root',
    paths: [/^eslint\.config\.[cm]?js$/, /^tooling\/eslint\//],
    resolutions: /^ {2}resolution: "((?:(?:@[^/"]+\/)?[^@"]*eslint[^@"]*|typescript)@[^"]+)"$/gm,
    rootScripts: ['eslint:root', 'eslint:root:errors'],
  },
} as const satisfies Record<RootScopeCheck, RootScopeCheckDefinition>;
