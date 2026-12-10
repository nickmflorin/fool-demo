import { isDeepStrictEqual } from 'node:util';

import type { ToolingCheckKind } from './constants.mts';
import type { Graph, JsonObject } from './graph.mts';

import { DirectReachPaths, ResolutionFields } from '../../../monorepo/src/config/affected.mts';
import { isSpecFile } from '../../../testing/src/suite-files/roles.mts';

import { ToolingCheckScripts } from './constants.mts';
import { directDependentsOf, readGraph, RepoRoot, ToolingScope, withDependents } from './graph.mts';

/**
 * Defines the tiers a root file selects CI jobs at, widest first.
 */
export const RootTiers = ['every', 'yarn', 'js'] as const;

/**
 * Defines the name of a tier of root files, which decides how far a change to one fans out.
 */
export type RootTier = (typeof RootTiers)[number];

/**
 * Defines the root files of each tier, the widest of which selects every CI job, the non-yarn ones
 * included.
 *
 * Only ci.yml and the composite actions it calls are listed from `.github/`: the rest of that tree
 * cannot change what a CI job does, and fanning out to every job to re-lint an issue template is
 * the most expensive no-op the pipeline has. The two stay the `every` tier for a caller with no
 * base to compare against and for a change that cannot be bounded, while {@link main} narrows an
 * edit to either to the jobs it reaches.
 */
const RootTierPatterns = {
  every: [/^\.github\/workflows\/ci\.yml$/, /^\.github\/actions\//],
  js: [/^tsconfig[^/]*\.json$/, /^eslint\.config\./, /^\.prettier/],
  yarn: [/^package\.json$/, /^yarn\.lock$/, /^\.yarnrc\.yml$/],
} satisfies Record<RootTier, readonly RegExp[]>;

/**
 * Resolves the widest {@link RootTier} any of the files belongs to, or `undefined` when none is a
 * root file.
 */
export const rootTierOf = (files: readonly string[]): RootTier | undefined =>
  RootTiers.find(tier =>
    files.some(file => RootTierPatterns[tier].some(pattern => pattern.test(file))),
  );

/**
 * Defines the files outside every workspace that a tooling workspace's suite reads, each with the
 * workspace whose leg they select.
 *
 * The settings, skills and rule corpus under `.claude/` and the root `CLAUDE.md` belong to no
 * workspace, and `@tooling/agents`'s suite loads them. Each entry selects that workspace's leg, and
 * its place in the `--workspaces` fan-out, alone, never the ones depending on it.
 */
const SuiteReads: readonly (readonly [string, readonly RegExp[]])[] = [
  ['@tooling/agents', [/^\.claude\//, /^CLAUDE\.md$/]],
];

/**
 * Checks whether two root manifests differ in a field that can change dependency resolution.
 */
export const movesResolution = (base: JsonObject, head: JsonObject): boolean =>
  ResolutionFields.some(field => !isDeepStrictEqual(base[field], head[field]));

const UngatedTooling = '@tooling/github';

const stopsAtDirectDependents = (file: string): boolean =>
  DirectReachPaths.some(path => (path.endsWith('/') ? file.startsWith(path) : file === path));

/**
 * Defines the options that narrow how far a changed file reaches.
 */
export interface OwnerOnlyOptions {
  /**
   * The repo-relative paths whose change reaches only the workspace owning them, never the
   * workspaces depending on it.
   */
  readonly ownerOnly?: ReadonlySet<string>;
}

const reachOf = (
  file: string,
  owner: string,
  graph: Graph,
  ownerOnly: ReadonlySet<string>,
): Iterable<string> => {
  if (ownerOnly.has(file) || isSpecFile(file)) {
    return [owner];
  }
  return stopsAtDirectDependents(file)
    ? [owner, ...directDependentsOf(owner, graph.dependencies)]
    : withDependents(owner, graph.dependencies);
};

/**
 * Maps changed files to the yarn workspaces they affect, by name: each workspace owning a path, and
 * the dependents its kind of change can reach.
 *
 * The compiled libraries resolve through `dist/`, so a change to one has to reach its consumers and
 * not only itself. A file is credited to the workspace with the longest matching location, so a
 * workspace nested inside another's directory owns its own files.
 *
 * A spec file, and a file named in `options.ownerOnly`, reaches the workspace owning it and none of
 * that workspace's dependents, except that a root manifest or lockfile still reaches every
 * workspace.
 *
 * @param {readonly string[]} files
 *   Repo-relative, posix-separated paths, as `git diff --name-only` emits them.
 * @param {Graph} [graph] The workspace graph, read from the manifests when omitted.
 * @param {OwnerOnlyOptions} [options] The files whose change stops at their owning workspace.
 *
 * @returns {Set<string>} The affected workspace names, as declared in their manifests.
 */
export const affectedWorkspaces = (
  files: readonly string[],
  graph: Graph = readGraph(),
  { ownerOnly = new Set<string>() }: OwnerOnlyOptions = {},
): Set<string> => {
  if (files.some(file => RootTierPatterns.yarn.some(pattern => pattern.test(file)))) {
    return new Set(graph.location.keys());
  }
  const locations = [...graph.location].sort((a, b) => b[1].length - a[1].length);
  const reached = new Set<string>();
  for (const file of files) {
    const owner = locations.find(
      ([, directory]) => file === directory || file.startsWith(`${directory}/`),
    );
    if (owner === undefined) {
      continue;
    }
    for (const affected of reachOf(file, owner[0], graph, ownerOnly)) {
      reached.add(affected);
    }
  }
  return reached;
};

export const isToolingLeg = (name: string): boolean =>
  name.startsWith(ToolingScope) && name !== UngatedTooling;

/**
 * Lists the workspaces whose suites read a changed file outside every workspace, such as
 * `@tooling/agents` for a change under `.claude/`.
 *
 * @param {readonly string[]} files
 *   Repo-relative, posix-separated paths, as `git diff --name-only` emits them.
 */
export const suiteReadersOf = (files: readonly string[]): string[] =>
  SuiteReads.filter(([, patterns]) =>
    files.some(file => patterns.some(pattern => pattern.test(file))),
  ).map(([name]) => name);

/**
 * Maps changed files to the workspaces whose checks they reach: the ones {@link affectedWorkspaces}
 * derives, and each workspace whose suite reads a changed file outside every workspace.
 *
 * The hooks, the skills and the rule corpus under `.claude/` belong to no workspace, so the graph
 * alone selects nothing for a change there, while the `@tooling/agents` suite loads every one.
 *
 * @param {readonly string[]} files
 *   Repo-relative, posix-separated paths, as `git diff --name-only` emits them.
 * @param {Graph} [graph] The workspace graph, read from the manifests when omitted.
 * @param {OwnerOnlyOptions} [options] The files whose change stops at their owning workspace.
 *
 * @returns {Set<string>} The reached workspace names, as declared in their manifests.
 */
export const reachedWorkspaces = (
  files: readonly string[],
  graph: Graph = readGraph(),
  options: OwnerOnlyOptions = {},
): Set<string> => new Set([...affectedWorkspaces(files, graph, options), ...suiteReadersOf(files)]);

/**
 * Describes one leg of ci.yml's `tooling-*` jobs: a tooling workspace, and which checks its
 * manifest declares beside the lint every workspace carries.
 */
export interface ToolingLeg {
  /**
   * Whether the workspace declares a `test:cov` script.
   */
  readonly test: boolean;
  /**
   * Whether the workspace declares a `typecheck` script.
   */
  readonly typecheck: boolean;
  readonly workspace: string;
}

export { ToolingCheckKinds } from './constants.mts';

export type { ToolingCheckKind } from './constants.mts';

/**
 * Defines one check a tooling leg runs: a workspace script of one kind.
 */
export type ToolingCheck = {
  [Kind in ToolingCheckKind]: {
    readonly kind: Kind;
    readonly script: (typeof ToolingCheckScripts)[Kind][number];
    readonly workspace: string;
  };
}[ToolingCheckKind];

/**
 * Lists the checks a tooling leg runs: the lint scripts every workspace carries, then the test and
 * typecheck scripts its manifest declares.
 */
export const toolingChecksOf = ({ test, typecheck, workspace }: ToolingLeg): ToolingCheck[] => [
  ...ToolingCheckScripts.lint.map(script => ({ kind: 'lint' as const, script, workspace })),
  ...(test
    ? ToolingCheckScripts.tests.map(script => ({ kind: 'tests' as const, script, workspace }))
    : []),
  ...(typecheck
    ? ToolingCheckScripts.typecheck.map(script => ({
        kind: 'typecheck' as const,
        script,
        workspace,
      }))
    : []),
];

/**
 * Collects the workspaces a leg can be run for: every workspace where the base is unknown or a root
 * file changed, as {@link affectedOutputs} selects for a root file, and the reached ones otherwise.
 *
 * The `tooling-*` jobs and the `integration` job read this one reach, so their legs cannot disagree
 * about what a change reaches. The reached ones are narrowed by `options.ownerOnly` as
 * {@link affectedWorkspaces} narrows them.
 */
export const legReachOf = (
  files: null | readonly string[],
  graph: Graph,
  options: OwnerOnlyOptions = {},
): Set<string> =>
  files === null || rootTierOf(files) !== undefined
    ? new Set(graph.location.keys())
    : reachedWorkspaces(files, graph, options);

/**
 * Lists the legs of ci.yml's `tooling-*` jobs, one per tooling workspace a change affects, sorted
 * by workspace.
 *
 * The list is empty exactly where {@link affectedOutputs} leaves `tooling` false, because the
 * `tooling-lint` job hands an empty list to the lint action as the repository root and fails on it.
 *
 * @param {null | readonly string[]} files
 *   Repo-relative, posix-separated paths, or null where the base is unknown.
 * @param {string} [root] The repository root whose manifests are read.
 * @param {OwnerOnlyOptions} [options] The files whose change stops at their owning workspace.
 *
 * @returns {ToolingLeg[]} The legs to run.
 */
export const toolingLegs = (
  files: null | readonly string[],
  root: string = RepoRoot,
  options: OwnerOnlyOptions = {},
): ToolingLeg[] => {
  const graph = readGraph(root);
  const reached = legReachOf(files, graph, options);
  return [...graph.scripts]
    .filter(([name]) => isToolingLeg(name) && reached.has(name))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([workspace, scripts]) => ({
      test: ToolingCheckScripts.tests.every(script => typeof scripts[script] === 'string'),
      typecheck: ToolingCheckScripts.typecheck.every(script => typeof scripts[script] === 'string'),
      workspace,
    }));
};
