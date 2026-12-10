/**
 * Defines the ci.yml output gating each workspace.
 *
 * The `@tooling/github` workspace is absent because it holds this module, so ci.yml checks it in
 * the ungated `static` job rather than in one this module decides to run. The
 * `@tooling/tsconfig` workspace is absent too, since it declares no typecheck or suite for the root
 * fan-out to run, and {@link affectedOutputs} selects `tooling` for it as for any tooling workspace
 * with a leg.
 */
export const OutputOf = {
  '@larder/node-lib': 'node_lib',
  '@larder/pantry': 'pantry',
  '@larder/units': 'units',
  '@tooling/agents': 'tooling',
  '@tooling/cspell': 'tooling',
  '@tooling/docs': 'tooling',
  '@tooling/eslint': 'tooling',
  '@tooling/lib': 'tooling',
  '@tooling/monorepo': 'tooling',
  '@tooling/prettier': 'tooling',
  '@tooling/testing': 'tooling',
  api: 'api',
  larder: 'larder',
} as const satisfies Record<string, string>;

export type WorkspaceOutput = (typeof OutputOf)[keyof typeof OutputOf];

/**
 * Defines every boolean output ci.yml's `changes` job publishes.
 */
export type CiOutput =
  | 'integration'
  | 'merged_typecheck'
  | 'root_eslint'
  | 'root_lint'
  | 'shared'
  | WorkspaceOutput;

/**
 * Defines the files whose owning workspace is the wrong job to gate them on, or that no workspace
 * owns although a workspace's spec reads them, each with the job it selects as well.
 *
 * Each entry adds to what the graph selects and never removes from it.
 */
export const AlsoSelects: readonly (readonly [CiOutput, readonly RegExp[]])[] = [];

/**
 * Defines a Python package an integration leg installs through pip, pinned to a release.
 */
export interface PythonIntegrationTool {
  readonly package: string;
  readonly version: string;
}

/**
 * Defines what an integration leg installs beyond `yarn install`, as data, so ci.yml installs from
 * the leg rather than naming a package per workspace.
 *
 * Python is the only kind today.
 */
export interface IntegrationTool {
  readonly python: PythonIntegrationTool;
}

/**
 * Defines the install each workspace's integration suite needs beyond `yarn install`, by workspace.
 */
export const IntegrationTools = {} as const satisfies Record<string, IntegrationTool>;

/**
 * Defines the workspaces whose integration suite another job runs, which the `integration` job
 * leaves out.
 */
export const IntegrationRunsElsewhere: ReadonlySet<string> = new Set();

/**
 * Defines the outputs whose workspaces root `yarn typecheck` compiles: every yarn workspace that
 * declares the script.
 *
 * The workspace `@tooling/tsconfig` declares no typecheck, and `@tooling/github` has no output
 * because it holds the module that reads this one.
 */
export const Typechecked: readonly CiOutput[] = [
  'api',
  'larder',
  'node_lib',
  'pantry',
  'units',
  'tooling',
];

/**
 * Defines which runs other than a pull request's run a job, and when a pull request runs it.
 */
export interface JobRuns {
  /**
   * The check runs a heavy job reports under, empty for every other job.
   *
   * A push to an open pull request leaves a heavy job out only where each of these check runs
   * passed on the pull request's last run that passed, so that opening, reopening or marking it
   * ready, a run after one that failed, a push that selects it for the first time, or the `ci:full`
   * label runs it: the jobs whose billed minutes a push superseded during review wastes most.
   */
  readonly heavy: readonly string[];
  /**
   * Whether a push to main runs the job.
   *
   * A pull request's run already validated its tree, so a push runs a job only for what no pull
   * request's run can provide:
   *
   * 1. **Merge skew**: two pull requests each passing against a different main and merged in
   *    sequence, which the merged typecheck catches on the push. A merge queue would test the real
   *    combination, but it needs a public organization repository or GitHub Enterprise Cloud, and
   *    this is neither.
   * 2. **Caches**: the jobs that cache their dependencies run to write their caches, because an
   *    entry a pull request saves is readable by that pull request alone, while every branch reads
   *    one main saved.
   * 3. **The heavy tier**: a push to an open pull request leaves out a heavy job its last passing
   *    run passed, so a break a later commit makes in one of them surfaces on the push.
   */
  readonly push: boolean;
  /**
   * Whether the daily scheduled run of main runs the job.
   */
  readonly schedule: boolean;
}

const PullRequestOnly: JobRuns = { heavy: [], push: false, schedule: false };

const AlsoOnPush: JobRuns = { heavy: [], push: true, schedule: false };

/**
 * Defines the runs of every job, so an output added later is a compile error until its runs are
 * decided.
 */
export const JobRunsOf: Readonly<Record<CiOutput, JobRuns>> = {
  api: PullRequestOnly,
  integration: AlsoOnPush,
  larder: PullRequestOnly,
  merged_typecheck: PullRequestOnly,
  node_lib: PullRequestOnly,
  pantry: PullRequestOnly,
  root_eslint: PullRequestOnly,
  root_lint: PullRequestOnly,
  shared: PullRequestOnly,
  tooling: PullRequestOnly,
  units: PullRequestOnly,
};

/**
 * Defines the GitHub pull request action of a push to a pull request already open and ready, the
 * one action whose run leaves out the jobs {@link JobRuns.heavy} names checks for.
 */
export const PushedAction = 'synchronize';

export const DirectReachPaths: readonly string[] = [
  'tooling/monorepo/src/config/agents.mts',
  'tooling/monorepo/src/config/annotations.mts',
  'tooling/monorepo/src/config/bulk-edit.mts',
  'tooling/monorepo/src/config/change-scope.mts',
  'tooling/monorepo/src/config/checks.mts',
  'tooling/monorepo/src/config/ci.mts',
  'tooling/monorepo/src/config/classifications.mts',
  'tooling/monorepo/src/config/context-budget.mts',
  'tooling/monorepo/src/config/generated/agent-ids.mts',
  'tooling/monorepo/src/config/generated/rule-ids.mts',
  'tooling/monorepo/src/config/generated/skill-ids.mts',
  'tooling/monorepo/src/config/github-tools.mts',
  'tooling/monorepo/src/config/github.mts',
  'tooling/monorepo/src/config/governed-acts.mts',
  'tooling/monorepo/src/config/hooks.mts',
  'tooling/monorepo/src/config/jsdoc.mts',
  'tooling/monorepo/src/config/local-verifying.mts',
  'tooling/monorepo/src/config/pages.mts',
  'tooling/monorepo/src/config/pr-workflow.mts',
  'tooling/monorepo/src/config/pull-requests/',
  'tooling/monorepo/src/config/rebase.mts',
  'tooling/monorepo/src/config/regeneration.mts',
  'tooling/monorepo/src/config/review-selection.mts',
  'tooling/monorepo/src/config/rule-bundle-kinds.mts',
  'tooling/monorepo/src/config/rules.mts',
  'tooling/monorepo/src/config/section-structure.mts',
  'tooling/monorepo/src/config/sessions.mts',
  'tooling/monorepo/src/config/settings.mts',
  'tooling/monorepo/src/config/skills.mts',
  'tooling/monorepo/src/config/spend-budgets.mts',
  'tooling/monorepo/src/config/sweeps.mts',
  'tooling/monorepo/src/config/vocabularies/',
  'tooling/monorepo/src/config/wiki.mts',
];

/**
 * Defines the root `package.json` fields whose change can alter what yarn installs or resolves.
 *
 * Yarn resolves the lockfile from `workspaces`, the dependency fields and `resolutions`, and
 * corepack and the engine checks read `packageManager` and `engines`. A change to any other field,
 * `scripts` among them, cannot change what installs.
 */
export const ResolutionFields = [
  'dependencies',
  'devDependencies',
  'engines',
  'optionalDependencies',
  'packageManager',
  'peerDependencies',
  'resolutions',
  'workspaces',
] as const;

/**
 * Defines one of the {@link ResolutionFields}.
 */
export type ResolutionField = (typeof ResolutionFields)[number];
