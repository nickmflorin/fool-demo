import type { DependentSelection } from '../workspaces/dependents.mts';

import { WorkspaceId } from './generated/index.mts';
import { SharedWorkspaceScript } from './monorepo.mts';

export type { RootChangeInput } from './agents.mts';
export { RootChangeInputs, RootReach, RootReaches } from './agents.mts';
export { WorkspaceId } from './generated/index.mts';
export type { SubtypeDefinition } from './monorepo.mts';
export {
  CanonicalFormatConfig,
  CombinedCompileTask,
  CompileTask,
  CompileTasks,
  DeliveryModel,
  DeliveryModels,
  DependentsRequirement,
  ExportsRoot,
  ExportsRoots,
  FolderGroup,
  FolderGroups,
  FormatConfigFile,
  ManifestFileNames,
  ManifestKind,
  NodeManifest,
  ProducingTask,
  ProducingTasks,
  ReactRouterFramework,
  SharedWorkspaceScript,
  SharedWorkspaceScriptCommands,
  SharedWorkspaceScripts,
  SourceRoot,
  TestEnvironment,
  TsconfigFile,
  WorkspaceDepth,
  WorkspaceGlobs,
  WorkspaceScope,
  WorkspaceSubtype,
  WorkspaceTaxonomy,
  WorkspaceType,
  WorkspaceTypes,
} from './monorepo.mts';
export { InternalScopes } from './scopes.mts';

/**
 * Defines the properties a workspace's identifier stands for, which `Workspace` reads and
 * `yarn workspaces:check` holds to the root manifest and each workspace's own.
 */
export interface WorkspaceProperties {
  readonly name: string;
  /**
   * The workspace's directory, relative to the repository root.
   */
  readonly path: string;
}

/**
 * Defines the properties of every workspace, keyed by its identifier, so a workspace added to the
 * root manifest is a compile error here until it is described.
 */
export const WorkspacePropertiesById = {
  [WorkspaceId.Api]: {
    name: 'api',
    path: 'services/api',
  },
  [WorkspaceId.Larder]: {
    name: 'larder',
    path: 'clis/larder',
  },
  // <--- DEMO ONLY ---> demo: the root-level demo workspace
  [WorkspaceId.LarderDemo]: {
    name: '@larder/demo',
    path: 'demo',
  },
  [WorkspaceId.LarderNodeLib]: {
    name: '@larder/node-lib',
    path: 'packages/node-library',
  },
  [WorkspaceId.LarderPantry]: {
    name: '@larder/pantry',
    path: 'packages/pantry',
  },
  [WorkspaceId.LarderUnits]: {
    name: '@larder/units',
    path: 'packages/units',
  },
  [WorkspaceId.ToolingAgents]: {
    name: '@tooling/agents',
    path: 'tooling/agents',
  },
  [WorkspaceId.ToolingCspell]: {
    name: '@tooling/cspell',
    path: 'tooling/cspell',
  },
  [WorkspaceId.ToolingDocs]: {
    name: '@tooling/docs',
    path: 'tooling/docs',
  },
  [WorkspaceId.ToolingEslint]: {
    name: '@tooling/eslint',
    path: 'tooling/eslint',
  },
  [WorkspaceId.ToolingGithub]: {
    name: '@tooling/github',
    path: 'tooling/github',
  },
  [WorkspaceId.ToolingLib]: {
    name: '@tooling/lib',
    path: 'tooling/lib',
  },
  [WorkspaceId.ToolingMonorepo]: {
    name: '@tooling/monorepo',
    path: 'tooling/monorepo',
  },
  [WorkspaceId.ToolingPrettier]: {
    name: '@tooling/prettier',
    path: 'tooling/prettier',
  },
  [WorkspaceId.ToolingTesting]: {
    name: '@tooling/testing',
    path: 'tooling/testing',
  },
  [WorkspaceId.ToolingTsconfig]: {
    name: '@tooling/tsconfig',
    path: 'tooling/tsconfig',
  },
} as const satisfies Record<WorkspaceId, WorkspaceProperties>;

/**
 * Defines the dependents refused to a workspace, keyed by its package name: each selection names
 * workspaces its `workspace.dependents` list may never admit, whatever the list itself says.
 *
 * The api contract is the api's client surface, and refusing it every reusable and every UI package
 * keeps the shared libraries from depending on the api's wire shapes.
 */
export const RefusedDependents: ReadonlyMap<string, readonly DependentSelection[]> = new Map<
  (typeof WorkspacePropertiesById)[WorkspaceId]['name'],
  readonly DependentSelection[]
>([]);

/**
 * Defines the module formats a compiled package's emit carries.
 */
export const EmitFormat = Object.freeze({
  Both: 'ES modules and CommonJS',
  CommonJs: 'CommonJS',
  EsModules: 'ES modules',
} as const);

/**
 * Defines the format combinations an emit carries.
 */
export type EmitFormat = (typeof EmitFormat)[keyof typeof EmitFormat];

/**
 * Defines what each shared workspace script is for, keyed by the script's name.
 */
export const SharedScriptPurposes = {
  [SharedWorkspaceScript.Eslint]: 'The full type-aware lint, with per-rule timing.',
  [SharedWorkspaceScript.EslintCached]: 'Repeat runs touch only changed files.',
  [SharedWorkspaceScript.EslintCachedChanged]: 'The changed files, with the same cache.',
  [SharedWorkspaceScript.EslintChanged]: 'Only files this branch changed, plus the working tree.',
  [SharedWorkspaceScript.EslintErrors]: 'Errors only.',
  [SharedWorkspaceScript.EslintErrorsChanged]: 'The changed files, errors only.',
  [SharedWorkspaceScript.EslintFormat]:
    "The code-file fix pipeline, Prettier's layout pass included.",
  [SharedWorkspaceScript.EslintFormatChanged]: 'The same pipeline, over the changed files.',
  [SharedWorkspaceScript.EslintFormatFast]:
    'Auto-fixable rules only, no type program; local dev only. Takes a file list, and covers the ' +
    'workspace when given none. `--type-aware` opts into the type-aware fixable rules too.',
  [SharedWorkspaceScript.Format]: "Makes the package conform: both engines' fixers.",
  [SharedWorkspaceScript.Lint]: "The package's full verification: both engines' checks.",
  [SharedWorkspaceScript.LintErrors]: 'The same, with warn-severity migration noise suppressed.',
  [SharedWorkspaceScript.Prettier]:
    'The non-code formatting check, over every file under the package. Writes nothing.',
  [SharedWorkspaceScript.PrettierCached]:
    "The same check, caching each file's result by its content in `.prettiercache`, so repeat " +
    'runs re-check only what changed.',
  [SharedWorkspaceScript.PrettierCachedChanged]: 'The changed files, with the same cache.',
  [SharedWorkspaceScript.PrettierChanged]:
    'The same check, over the files this branch changed, plus the working tree.',
  [SharedWorkspaceScript.PrettierFormat]: "Reformats the package's Prettier-owned files in place.",
  [SharedWorkspaceScript.PrettierFormatCached]:
    'The same rewrite, through the same cache, so a repeat run reads only what changed.',
  [SharedWorkspaceScript.PrettierFormatCachedChanged]:
    'The changed files, rewritten through the same cache.',
  [SharedWorkspaceScript.PrettierFormatChanged]: 'Reformats the changed files in place.',
} as const satisfies Readonly<Record<SharedWorkspaceScript, string>>;
