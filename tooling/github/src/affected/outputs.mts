import type { Graph } from './graph.mts';
import type { OwnerOnlyOptions, RootTier } from './reach.mts';
import type {
  CiOutput,
  IntegrationTool,
  WorkspaceOutput,
} from '../../../monorepo/src/config/affected.mts';

import {
  AlsoSelects,
  IntegrationRunsElsewhere,
  IntegrationTools,
  JobRunsOf,
  OutputOf,
  PushedAction,
  Typechecked,
} from '../../../monorepo/src/config/affected.mts';
import { RootConfigTypePackages } from '../../../monorepo/src/config/scopes.mts';
import { isSpecFile } from '../../../testing/src/suite-files/roles.mts';

import { readGraph } from './graph.mts';
import { isDocumentationPath } from './inert-changes.mts';
import {
  affectedWorkspaces,
  isToolingLeg,
  legReachOf,
  reachedWorkspaces,
  rootTierOf,
} from './reach.mts';

/**
 * Defines a selection: every output, each true where its job runs.
 */
export type Outputs = Record<CiOutput, boolean>;

const NoOutputs: Readonly<Outputs> = {
  api: false,
  integration: false,
  larder: false,
  merged_typecheck: false,
  node_lib: false,
  pantry: false,
  root_eslint: false,
  root_lint: false,
  shared: false,
  tooling: false,
  units: false,
};

export const isCiOutput = (name: string): name is CiOutput => Object.hasOwn(NoOutputs, name);

/**
 * Defines every output name, in the order ci.yml's log prints them.
 */
export const CiOutputs: readonly CiOutput[] = Object.keys(NoOutputs).filter(isCiOutput);

const outputLookup: Partial<Record<string, WorkspaceOutput>> = OutputOf;

const JsRootOutputs: readonly CiOutput[] = [
  ...Object.values(OutputOf),
  'integration',
  'merged_typecheck',
  'root_eslint',
  'root_lint',
  'shared',
];

const RootTierOutputs: Record<RootTier, ReadonlySet<CiOutput>> = {
  every: new Set(CiOutputs),
  js: new Set(JsRootOutputs),
  yarn: new Set(JsRootOutputs),
};

/**
 * Describes one leg of ci.yml's `integration` job: a workspace, and the tool it installs, absent
 * where nothing beyond `yarn install` is needed.
 */
export interface IntegrationLeg {
  readonly tool?: IntegrationTool;
  readonly workspace: string;
}

const integrationToolLookup: Partial<Record<string, IntegrationTool>> = IntegrationTools;

/**
 * Lists the legs of ci.yml's `integration` job, one per reached workspace whose manifest declares a
 * `test:integration` script, sorted by workspace, so a workspace joins by declaring the script and
 * ci.yml keeps no list. The reached workspaces are narrowed by `options.ownerOnly` as
 * {@link affectedWorkspaces} narrows them.
 *
 * It sits in this module because the bootstrap import edge into the configuration is declared per
 * file, and this file has it.
 */
export const integrationLegs = (
  files: null | readonly string[],
  graph: Graph = readGraph(),
  options: OwnerOnlyOptions = {},
): IntegrationLeg[] => {
  const reached = legReachOf(files, graph, options);
  return [...graph.scripts]
    .filter(
      ([name, scripts]) =>
        reached.has(name) &&
        !IntegrationRunsElsewhere.has(name) &&
        typeof scripts['test:integration'] === 'string',
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([workspace]) => {
      const tool = integrationToolLookup[workspace];
      return tool === undefined ? { workspace } : { tool, workspace };
    });
};

const isWorkspaceFile = (file: string, graph: Graph): boolean =>
  [...graph.location.values()].some(
    directory => file === directory || file.startsWith(`${directory}/`),
  );

/**
 * Resolves the ci.yml output gating a workspace, or `undefined` where no job gates it.
 */
export const outputOf = (name: string): undefined | WorkspaceOutput => outputLookup[name];

/**
 * Narrows workspace names to the ones the root `typecheck` and `test` fan-outs run, sorted, so a
 * hook can pass the result straight to `yarn workspaces foreach --include`.
 */
export const fannedOutWorkspaces = (names: Iterable<string>): string[] =>
  [...names]
    .filter(name => {
      const output = outputOf(name);
      return output !== undefined && Typechecked.includes(output);
    })
    .sort();

/**
 * Maps changed files to the ci.yml outputs that should be true, with every output present so each
 * `if:` reads one value.
 *
 * A root change selects every output of its {@link RootTier} before the graph is walked, and the
 * `yarn` tier holds every output the hooks' {@link RootTierPatterns} reach, which is what keeps the
 * hooks from ever dropping a CI job. The graph leaves `merged_typecheck` false, because
 * {@link applyEventPolicy} owns it.
 *
 * No root check reads a workspace's spec, so such a spec reaches neither `root_lint` nor
 * `root_eslint`.
 *
 * @param {readonly string[]} files
 *   Repo-relative, posix-separated paths, as `git diff --name-only` emits them.
 * @param {Graph} [graph] The workspace graph, read from the manifests when omitted.
 * @param {OwnerOnlyOptions} [options]
 *   The files whose change stops at their owning workspace, which narrows every output the graph
 *   walk selects.
 *
 * @returns {Outputs} Every ci.yml output, each true where its job should run.
 */
export const affectedOutputs = (
  files: readonly string[],
  graph: Graph = readGraph(),
  options: OwnerOnlyOptions = {},
): Outputs => {
  const matches = (paths: readonly string[], patterns: readonly RegExp[]): boolean =>
    paths.some(file => patterns.some(pattern => pattern.test(file)));

  const buildInputs = files.filter(file => !(isSpecFile(file) && isWorkspaceFile(file, graph)));

  const rootTier = rootTierOf(files);
  const outputs: Outputs = { ...NoOutputs };
  for (const name of rootTier === undefined ? [] : RootTierOutputs[rootTier]) {
    outputs[name] = true;
  }
  const reached = affectedWorkspaces(files, graph, options);
  for (const name of reached) {
    const output = outputOf(name);
    if (output !== undefined) {
      outputs[output] = true;
    }
  }
  for (const [name, patterns] of AlsoSelects) {
    outputs[name] ||= matches(files, patterns);
  }
  outputs.tooling ||= [...reachedWorkspaces(files, graph, options)].some(isToolingLeg);
  outputs.integration ||= integrationLegs(files, graph, options).length > 0;
  const rootInputs = affectedWorkspaces(buildInputs, graph, options);
  const rootReached = [...graph.rootDependencies, ...RootConfigTypePackages].some(name =>
    rootInputs.has(name),
  );
  outputs.root_lint ||= files.some(file => !isWorkspaceFile(file, graph)) || rootReached;
  outputs.root_eslint ||=
    files.some(file => !isWorkspaceFile(file, graph) && !isDocumentationPath(file)) || rootReached;
  return outputs;
};

/**
 * Switches every output on: the answer whenever what changed cannot be worked out.
 */
export const allOutputs = (): Outputs => {
  const outputs: Outputs = { ...NoOutputs };
  for (const name of CiOutputs) {
    outputs[name] = true;
  }
  return outputs;
};

/**
 * Defines the triggering event, as the policy reads it.
 */
export interface RunEvent {
  /**
   * The pull request's `github.event.action`, such as `opened` or `synchronize`.
   */
  readonly action?: string;
  /**
   * Whether the pull request is a draft.
   */
  readonly draft?: boolean;
  /**
   * The `github.event_name`, where an absent one is treated as a dispatch.
   */
  readonly event?: string;
  /**
   * Whether the pull request carries the label that runs every heavy job on each run.
   */
  readonly full?: boolean;
  /**
   * The check runs that passed on the pull request's last run that was neither cancelled nor a
   * draft's, empty where that run failed: a heavy job each of whose checks is here passed on an
   * earlier head with nothing failing since.
   */
  readonly passedChecks?: ReadonlySet<string>;
}

const keptBy = (outputs: Outputs, keeps: (name: CiOutput) => boolean): Outputs => {
  const trimmed: Outputs = { ...outputs };
  for (const name of CiOutputs) {
    trimmed[name] = outputs[name] && keeps(name);
  }
  return trimmed;
};

/**
 * Trims a selection to the jobs the triggering event runs.
 *
 * A scheduled run has no base to compare against, so it runs its jobs whatever the selection.
 */
export const applyEventPolicy = (
  outputs: Outputs,
  { action, draft, event, full, passedChecks = new Set() }: RunEvent = {},
): Outputs => {
  if (event === 'pull_request' && draft === true) {
    return keptBy(outputs, () => false);
  }
  if (event === 'schedule') {
    return keptBy(allOutputs(), name => JobRunsOf[name].schedule);
  }
  if (event !== 'pull_request' && event !== 'push') {
    return { ...outputs, merged_typecheck: Typechecked.some(name => outputs[name]) };
  }
  const light = action === PushedAction && full !== true;

  const isDeferred = (name: CiOutput): boolean => {
    const { heavy } = JobRunsOf[name];
    return light && heavy.length > 0 && heavy.every(check => passedChecks.has(check));
  };

  const trimmed = keptBy(outputs, name =>
    event === 'push' ? JobRunsOf[name].push : !isDeferred(name),
  );
  trimmed.merged_typecheck = event === 'push' && Typechecked.some(name => outputs[name]);
  return trimmed;
};
