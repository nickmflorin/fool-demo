import { Paths } from './paths.mts';

/**
 * Defines the family a check belongs to, which decides the tier it runs in.
 */
export const CheckFamily = Object.freeze({
  Build: 'build',
  Bundle: 'bundle',
  Command: 'command',
  Lint: 'lint',
  LintBroad: 'lint-broad',
  Prettier: 'prettier',
  Review: 'review',
  Spelling: 'spelling',
  Static: 'static',
  Suite: 'suite',
  Test: 'test',
  Typecheck: 'typecheck',
} as const);

export type CheckFamily = (typeof CheckFamily)[keyof typeof CheckFamily];

/**
 * Defines the order the families run in, lowest first.
 *
 * A fix in one family invalidates the families that consume what it edited, so the cheap and narrow
 * checks run before the expensive and broad ones, and a fix loop is not paid for at full-repository
 * scale.
 *
 * The compiler `tsc` builds the whole program of a workspace however little of it changed, so the
 * typecheck runs last: every round spent fixing a suite or a lint finding would otherwise pay for a
 * full compile that the next fix makes stale again.
 */
export const FamilyTiers = {
  [CheckFamily.Build]: 4,
  [CheckFamily.Bundle]: 8,
  [CheckFamily.Command]: 1,
  [CheckFamily.Lint]: 2,
  [CheckFamily.LintBroad]: 7,
  [CheckFamily.Prettier]: 1,
  [CheckFamily.Review]: 3,
  [CheckFamily.Spelling]: 1,
  [CheckFamily.Static]: 1,
  [CheckFamily.Suite]: 6,
  [CheckFamily.Test]: 5,
  [CheckFamily.Typecheck]: 9,
} as const satisfies Readonly<Record<CheckFamily, number>>;

/**
 * Defines the run of one check, counted since the last pass or base update, at which the
 * local-verifying loop stops and checks in with the developer.
 *
 * A flat round count cannot tell a converging loop from a stuck one, and a stopping point nobody
 * enforces lets a loop run for an hour or more before anyone looks. Each trigger therefore weighs
 * what the loop has cost, and its stop is a check-in rather than a verdict, which a machine tunes
 * by overriding these constants.
 */
export const RunsBeforeAsk = 4;

/**
 * Defines how long a check's run lasts before a repeat of it stops the loop to check in, in
 * seconds.
 *
 * A repeat of a slow check is one of the costs the triggers weigh in place of a round count, for
 * the reason {@link RunsBeforeAsk} gives.
 */
export const SlowRunSeconds = 120;

/**
 * Defines the time the local-verifying loop may spend since the last PASSING or the last
 * `continue --time` before it stops to check in, in seconds.
 *
 * The budget is one of the costs the triggers weigh in place of a round count, for the reason
 * {@link RunsBeforeAsk} gives.
 */
export const LoopBudgetSeconds = 1200;

/**
 * Defines how many fixer runs the mechanical loop gives a failing format or lint check before it
 * hands the check to the session.
 */
export const FixAttemptsBeforeAsk = 2;

/**
 * Defines how many passes the mechanical loop makes before it stops unsettled and asks for a
 * decision.
 */
export const MechanicalLoopPasses = 20;

/**
 * Defines how many workspaces a tier may reach, the narrow set and those past it together, before
 * the mechanical loop treats the tier as a fan-out.
 */
export const FanOutWorkspaceLimit = 3;

/**
 * Defines how many of a failed check's last log lines are printed with its failure.
 */
export const FailureTailLines = 60;

/**
 * Defines the check families whose repeated runs the local-verifying loop refuses, which are the
 * expensive ones: a suite, a typecheck, a build, a bundle and a broad lint.
 *
 * The tier-1 checks (formatting, spelling, the per-file lint and the validators) are re-staled by
 * every fix and rerun every round by design, so counting their runs refused them after any loop's
 * fourth fix, and only a repeat of an expensive check signals a fix loop. Every family's runs still
 * count toward {@link LoopBudgetSeconds}, and the set sits beside the budgets so a machine sees and
 * changes it with them.
 */
export const RoundGatedFamilies = [
  CheckFamily.Build,
  CheckFamily.Bundle,
  CheckFamily.LintBroad,
  CheckFamily.Test,
  CheckFamily.Typecheck,
] as const satisfies readonly CheckFamily[];

/**
 * Defines the families whose checks each run one workspace's script, named `<family>:<ws>`.
 */
export type WorkspaceFamily = Extract<
  CheckFamily,
  | typeof CheckFamily.Build
  | typeof CheckFamily.Bundle
  | typeof CheckFamily.LintBroad
  | typeof CheckFamily.Test
  | typeof CheckFamily.Typecheck
>;

/**
 * Defines the families whose checks an `--include` naming only a workspace does not pull in.
 */
export const WorkspaceFamilies = [CheckFamily.Test] as const satisfies readonly CheckFamily[];

/**
 * Defines the CSpell invocation the `spelling` family runs over the changed files.
 *
 * The flags are the ones the check runner passes at `Stop`, so a word either one reports the other
 * reports too. CI lints the whole tree with `--no-exit-code` and publishes what it finds as
 * annotations, failing the job only on a finding in a line the pull request changed: without this
 * check an unknown word reaches the pull request on any machine whose `Stop` spelling cell is off,
 * and nothing between the edit and the review says so. CSpell skips a path its configuration
 * ignores, so the changed set is handed over whole, and `--no-must-find-files` keeps a set made
 * only of ignored paths a clean run.
 */
export const SpellingCommandPrefix =
  'node_modules/.bin/cspell lint --no-progress --no-summary --relative --no-color ' +
  '--no-must-find-files';

/**
 * Defines the root paths every workspace-scoped check consumes.
 *
 * The root manifests decide what every import resolves to, and the two configuration workspaces
 * hold the shared ESLint and TypeScript configuration, which reaches a workspace whether or not its
 * manifest declares the edge.
 *
 * The two are named rather than the whole of `tooling/`, because the other workspaces there are
 * declared only by the root manifest and by each other, so no product workspace's check reads one.
 * Listing the directory whole would re-stale every workspace whenever the taxonomy moved. Each of
 * those is checked by its own workspace-scoped checks, and what reads them from outside every
 * workspace is the root config files, which {@link RootTypecheck} covers.
 */
export const RootInputs = [
  '.prettierignore',
  '.prettierrc.yaml',
  '.yarnrc.yml',
  'eslint.config.mjs',
  'package.json',
  'tooling/eslint',
  'tooling/tsconfig',
  'tsconfig.json',
  'yarn.lock',
] as const;

/**
 * Defines the scripts whose presence means a workspace's changes are driven by some check.
 */
export const CheckScripts = [
  'build',
  'compile',
  'eslint:changed',
  'test',
  'test:cov',
  'typecheck',
] as const;

/**
 * Defines the typecheck of the config files outside every workspace, the one static check the
 * schedule does not declare.
 *
 * The root project belongs to no workspace, so the check selects through the workspaces the root
 * manifest depends on and the packages whose types those config files take, which together are what
 * those config files import. A change reaching one of them runs it, and so does a change to a file
 * the project compiles, which `inputs` matches at the repository root.
 */
export const RootTypecheck = {
  command: 'yarn typecheck:root',
  id: 'static:typecheck-root',
  inputs: [/^[^/]+\.[cm]?[jt]s$/, /^tsconfig\.json$/],
} as const;

/**
 * Describes a suite that lives outside the yarn toolchain.
 */
export interface Suite {
  /**
   * The command CI runs for the suite, from its directory.
   */
  readonly command: string;
  /**
   * The directory the suite runs from, relative to the repository root.
   */
  readonly directory: string;
  /**
   * The paths outside the directory whose change also runs the suite.
   */
  readonly inputs: readonly string[];
  /**
   * The programs the suite needs on the machine.
   */
  readonly tools: readonly string[];
}

/**
 * Defines the suites that live outside the yarn toolchain, each run on its own runner from its own
 * directory, with the commands CI runs for it.
 */
export const Suites: readonly Suite[] = [];

/**
 * Defines the modules every test runner config imports, which move what a suite measures without
 * moving any source it measures.
 */
export const SuiteInputs = [
  'tooling/testing/src/coverage-scope.mts',
  'tooling/testing/src/test-timeouts.mts',
  'tooling/testing/src/test-workers.mts',
] as const;

/**
 * Defines the check families whose result belongs to one file at a time, so a pass is recorded per
 * file rather than per check.
 *
 * Each family is one check's result and no other's: `lint` is the full configuration the
 * local-verifying skill runs, type-aware rules included, and `lint-program-free` is the tier the
 * check schedule runs without a type program, so a pass of the narrower check never reads as a pass
 * of the wider one.
 */
export const LocalVerifyingFileFamily = Object.freeze({
  Format: 'format',
  Jsdoc: 'jsdoc',
  Lint: 'lint',
  LintProgramFree: 'lint-program-free',
  Spelling: 'spelling',
} as const);

export type LocalVerifyingFileFamily =
  (typeof LocalVerifyingFileFamily)[keyof typeof LocalVerifyingFileFamily];

export const LocalVerifyingFileFamilies = Object.values(LocalVerifyingFileFamily);

/**
 * Defines the families whose result depends on the file's version at `HEAD` as well as on its
 * content, because the check judges only the lines the working tree changed against it.
 */
export const HeadKeyedFamilies = [
  'lint-program-free',
  'jsdoc',
] as const satisfies LocalVerifyingFileFamily[];

const LintInputs = [
  'eslint.config.mjs',
  'package.json',
  'tooling/eslint',
  'tooling/tsconfig',
  'tsconfig.json',
  'yarn.lock',
] as const;

/**
 * Defines the repository paths every family's result depends on beside the file itself: the
 * configuration a tool reads, and the lockfile that pins the tool's version.
 */
export const FamilyInputs = {
  format: [
    '.prettierignore',
    '.prettierignore.local',
    '.prettierrc.yaml',
    'tooling/prettier',
    'yarn.lock',
  ],
  jsdoc: [
    'tooling/agents/src/checks/families/eslint.mts',
    'tooling/agents/src/checks/families/jsdoc.mts',
    'tooling/github/src/git/changes.mts',
    'tooling/monorepo/src/config/jsdoc.mts',
    'tooling/monorepo/src/model/jsdoc/blocks.mts',
    'tooling/monorepo/src/model/jsdoc/shape.mts',
  ],
  lint: LintInputs,
  'lint-program-free': LintInputs,
  spelling: ['cspell.config.mts', 'tooling/cspell', 'yarn.lock'],
} as const satisfies Record<LocalVerifyingFileFamily, readonly string[]>;

/**
 * Defines the paths inside a workspace that its lint result depends on: its own configuration, the
 * configuration modules beside it, and the project its type program is built from.
 */
export const WorkspaceLintInputs = [
  'eslint',
  'eslint.config.mjs',
  'package.json',
  'tsconfig.json',
] as const;

/**
 * Defines the ESLint rules whose fix can change the type of a declaration, so a rewrite that fixed
 * one is never recorded as the fixer's.
 *
 * Each narrows a declared type to the literal its initializer infers: `no-inferrable-types` strips
 * `: number` from `const MaxRetries: number = 3`, leaving the type `3`, and `prefer-const` does the
 * same to a `let` it turns into a `const`. An importer comparing the value against another literal
 * then fails to compile.
 */
export const TypeMovingFixRule = Object.freeze({
  NoInferrableTypes: '@typescript-eslint/no-inferrable-types',
  PreferConst: 'prefer-const',
} as const);

export type TypeMovingFixRule = (typeof TypeMovingFixRule)[keyof typeof TypeMovingFixRule];

export const TypeMovingFixRules = Object.values(TypeMovingFixRule);

/**
 * Defines every path the local-verifying skill writes its state to, relative to the checkout and
 * each under the gitignored `.cache/`.
 */
export const LocalVerifyingCache = Object.freeze({
  checks: Paths.cache.join('local-verifying/checks'),
  eslintCache: Paths.cache.join('local-verifying/eslintcache'),
  files: Paths.cache.join('local-verifying/files'),
  fixed: Paths.cache.join('local-verifying/fixed'),
  logs: Paths.cache.join('local-verifying/logs'),
  relatedConfigs: Paths.cache.join('local-verifying/related-configs'),
  reports: Paths.cache.join('local-verifying/reports'),
  reviewPending: Paths.cache.join('local-verifying/review.pending.json'),
  root: Paths.cache.join('local-verifying'),
  rounds: Paths.cache.join('local-verifying/rounds.json'),
  runSeconds: Paths.cache.join('local-verifying/run-seconds.jsonl'),
  specs: Paths.cache.join('local-verifying/specs'),
  waivers: Paths.cache.join('local-verifying/waivers'),
} as const);

/**
 * Defines the kinds of judgment call a local verification can rest a check on in place of its
 * planned run.
 */
export const JudgmentCallKind = Object.freeze({
  NamedSpecs: 'named-specs',
  Waived: 'waived',
} as const);

export type JudgmentCallKind = (typeof JudgmentCallKind)[keyof typeof JudgmentCallKind];

/**
 * Defines every {@link JudgmentCallKind}, in the order the kinds are declared.
 */
export const JudgmentCallKinds = Object.values(JudgmentCallKind);

/**
 * Defines the patterns of the root files every spec fingerprint takes in.
 *
 * The lockfile, the root manifest and the Yarn configuration decide what every import resolves to,
 * and the root TypeScript configurations decide how it compiles.
 */
export const SpecFingerprintRootInputs = [
  /^\.yarnrc\.yml$/,
  /^package\.json$/,
  /^tsconfig[^/]*\.json$/,
  /^yarn\.lock$/,
] as const;
