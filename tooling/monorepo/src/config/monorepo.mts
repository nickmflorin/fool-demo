/**
 * Defines the kinds of manifest a package in this repository carries, one per toolchain.
 */
export const ManifestKind = Object.freeze({
  Docker: 'docker',
  Go: 'go',
  Node: 'node',
  Python: 'python',
  Rust: 'rust',
} as const);

export type ManifestKind = (typeof ManifestKind)[keyof typeof ManifestKind];

/**
 * Defines the file whose presence identifies each manifest kind.
 */
export const ManifestFileNames = Object.freeze({
  [ManifestKind.Docker]: 'Dockerfile',
  [ManifestKind.Go]: 'go.mod',
  [ManifestKind.Node]: 'package.json',
  [ManifestKind.Python]: 'pyproject.toml',
  [ManifestKind.Rust]: 'Cargo.toml',
} as const satisfies Record<ManifestKind, string>);

/**
 * Reports whether a file name is a workspace manifest's.
 */
export const isManifestFileName = (name: string): boolean =>
  Object.values(ManifestFileNames).includes(
    name as (typeof ManifestFileNames)[keyof typeof ManifestFileNames],
  );

/**
 * Defines the manifest every yarn workspace carries, which is also the root manifest's own name.
 */
export const NodeManifest = ManifestFileNames[ManifestKind.Node];

/**
 * Defines the TypeScript configuration every workspace carries at its root.
 */
export const TsconfigFile = 'tsconfig.json';

/**
 * Defines the workspaces that declare no `tsconfig.json` of their own, and no suite.
 *
 * The `@tooling/tsconfig` workspace ships the shared configs as its product, so it carries them
 * under their published names and has no config to extend, and it ships no TypeScript for a runner
 * to load.
 */
export const WithoutOwnTsconfig = new Set(['tooling/tsconfig']);

/**
 * Defines the format-only ESLint configuration every workspace carries at its root.
 */
export const FormatConfigFile = 'eslint.config.format.mjs';

/**
 * Defines the one content a workspace's format-only ESLint configuration may hold.
 *
 * The file is derived from the workspace's own configuration rather than maintained beside it, so
 * it is identical in every workspace, and a variation is a second rule list or a doc block that
 * drifts from the rule stating the file.
 */
export const CanonicalFormatConfig = `import { toFormatOnlyConfig } from '@tooling/eslint/dev';

import config from './eslint.config.mjs';

export default toFormatOnlyConfig(config, {
  includeTypeAware: process.env.ESLINT_FORMAT_TYPE_AWARE === '1',
});
`;

/**
 * Defines the dependency that puts a frontend in React Router's framework mode.
 *
 * A frontend declaring it roots at `app/` rather than `src/`, because the framework resolves
 * `root.tsx`, `routes.ts` and every route module from there.
 */
export const ReactRouterFramework = '@react-router/dev';

export const SharedWorkspaceScript = Object.freeze({
  Eslint: 'eslint',
  EslintCached: 'eslint:cached',
  EslintCachedChanged: 'eslint:cached:changed',
  EslintChanged: 'eslint:changed',
  EslintErrors: 'eslint:errors',
  EslintErrorsChanged: 'eslint:errors:changed',
  EslintFormat: 'eslint:format',
  EslintFormatChanged: 'eslint:format:changed',
  EslintFormatFast: 'eslint:format:fast',
  Format: 'format',
  Lint: 'lint',
  LintErrors: 'lint:errors',
  Prettier: 'prettier',
  PrettierCached: 'prettier:cached',
  PrettierCachedChanged: 'prettier:cached:changed',
  PrettierChanged: 'prettier:changed',
  PrettierFormat: 'prettier:format',
  PrettierFormatCached: 'prettier:format:cached',
  PrettierFormatCachedChanged: 'prettier:format:cached:changed',
  PrettierFormatChanged: 'prettier:format:changed',
} as const);

export type SharedWorkspaceScript =
  (typeof SharedWorkspaceScript)[keyof typeof SharedWorkspaceScript];

/**
 * Defines the scripts every yarn workspace declares, and the command each one runs, which
 * `docs/wiki/practices/monorepo/structure/scripts.md` fixes.
 */
export const SharedWorkspaceScriptCommands = {
  [SharedWorkspaceScript.Eslint]: 'TIMING=1 eslint-all',
  [SharedWorkspaceScript.EslintCached]: 'eslint-all --cache',
  [SharedWorkspaceScript.EslintCachedChanged]: 'eslint-changed --cache',
  [SharedWorkspaceScript.EslintChanged]: 'eslint-changed',
  [SharedWorkspaceScript.EslintErrors]: 'eslint-all --quiet',
  [SharedWorkspaceScript.EslintErrorsChanged]: 'eslint-changed --quiet',
  [SharedWorkspaceScript.EslintFormat]: 'eslint-all --fix',
  [SharedWorkspaceScript.EslintFormatChanged]: 'eslint-changed --fix',
  [SharedWorkspaceScript.EslintFormatFast]:
    'ESLINT_PROGRESS_LABEL=formatting eslint-progress -c eslint.config.format.mjs --fix --cache ' +
    '--cache-strategy content --cache-location .eslintcache.format ' +
    '--no-error-on-unmatched-pattern',
  [SharedWorkspaceScript.Format]: 'yarn prettier:format && yarn eslint:format',
  [SharedWorkspaceScript.Lint]: 'yarn eslint && yarn prettier',
  [SharedWorkspaceScript.LintErrors]: 'yarn eslint:errors && yarn prettier',
  [SharedWorkspaceScript.Prettier]: 'prettier-all',
  [SharedWorkspaceScript.PrettierCached]: 'prettier-all --cache',
  [SharedWorkspaceScript.PrettierCachedChanged]: 'prettier-changed --cache',
  [SharedWorkspaceScript.PrettierChanged]: 'prettier-changed',
  [SharedWorkspaceScript.PrettierFormat]: 'prettier-all --write',
  [SharedWorkspaceScript.PrettierFormatCached]: 'prettier-all --write --cache',
  [SharedWorkspaceScript.PrettierFormatCachedChanged]: 'prettier-changed --write --cache',
  [SharedWorkspaceScript.PrettierFormatChanged]: 'prettier-changed --write',
} as const satisfies Readonly<Record<SharedWorkspaceScript, string>>;

export const SharedWorkspaceScripts = Object.values(SharedWorkspaceScript);

/**
 * Defines the library prebuild a workspace script chains ahead of its own command.
 *
 * The local-verifying skill builds a compiled library only when its inputs changed, so the chained
 * rebuild is stripped rather than paid on every run of the script that carries it.
 */
export const PrebuildPrefix = /^yarn libs:compile(?::fast)?(?:\s+[^\s&]+)*\s*&&\s*/;

/**
 * Defines the manifest fields that describe a published package, which no workspace here is.
 */
export const PublishingFields = [
  'files',
  'license',
  'module',
  'publishConfig',
  'repository',
  'version',
];

/**
 * Defines the two ways a package reaches its consumers, of which every package is exactly one.
 *
 * A **compiled** package emits to `dist/` through `compile` and exports the emit. A
 * **just-in-time** package exports its source, which each consumer's bundler compiles, and has no
 * producing task.
 */
export const DeliveryModel = Object.freeze({
  Compiled: 'compiled',
  JustInTime: 'just-in-time',
} as const);

export type DeliveryModel = (typeof DeliveryModel)[keyof typeof DeliveryModel];

export const DeliveryModels = Object.values(DeliveryModel);

/**
 * Defines every folder group a workspace sits directly inside.
 *
 * Declaring the groups here rather than reading them from {@link WorkspaceTaxonomy} makes a group a
 * literal type every consumer can exhaust.
 */
export const FolderGroup = Object.freeze({
  Apps: 'apps',
  Clis: 'clis',
  // <--- DEMO ONLY ---> demo: the root-level folder group of the demo workspace
  Demo: 'demo',
  Packages: 'packages',
  Services: 'services',
  Tooling: 'tooling',
  Ui: 'ui',
} as const);

export type FolderGroup = (typeof FolderGroup)[keyof typeof FolderGroup];

/**
 * Defines every folder group, in alphabetical order.
 */
export const FolderGroups = Object.values(FolderGroup).sort();

// <--- DEMO ONLY ---> demo: a group that is itself one workspace at the repository root
/**
 * Defines the number of path segments a workspace's target path carries in each folder group.
 *
 * The `demo` group is itself one workspace at the repository root, so its target is the group
 * alone.
 */
export const FolderGroupTargetDepth = Object.freeze({
  [FolderGroup.Apps]: 2,
  [FolderGroup.Clis]: 2,
  [FolderGroup.Demo]: 1,
  [FolderGroup.Packages]: 2,
  [FolderGroup.Services]: 2,
  [FolderGroup.Tooling]: 2,
  [FolderGroup.Ui]: 2,
} as const satisfies Record<FolderGroup, 1 | 2>);

/**
 * Checks whether a path segment names a folder group.
 */
export const isFolderGroup = (segment: string): segment is FolderGroup =>
  Object.hasOwn(FolderGroupTargetDepth, segment);

/**
 * Defines the two producing tasks a workspace may declare, each reserved by type.
 *
 * The `build` task belongs to an app and produces a deployable unit, and `compile` belongs to a
 * package that emits to `dist/`. The root fan-outs, the Dockerfiles and CI invoke both by name,
 * which is why neither ever means two things.
 */
export const ProducingTask = Object.freeze({
  Build: 'build',
  Compile: 'compile',
} as const);

export type ProducingTask = (typeof ProducingTask)[keyof typeof ProducingTask];

/**
 * Defines every producing task, whose presence in a workspace says the workspace emits.
 */
export const ProducingTasks = Object.values(ProducingTask);

/**
 * Defines the two halves a compiled package splits its emit into, one per module format.
 */
export const CompileTask = Object.freeze({
  CommonJs: 'compile:cjs',
  EsModules: 'compile:esm',
} as const);

export type CompileTask = (typeof CompileTask)[keyof typeof CompileTask];

export const CompileTasks = Object.values(CompileTask);

/**
 * Defines the task that emits both formats from one compiler invocation.
 *
 * The root library builds call this task, because the two halves reach the same output through
 * three package-manager processes rather than one. The `compile` task still runs the halves, so
 * their commands stay exercised rather than becoming strings nothing executes.
 */
export const CombinedCompileTask = 'compile:fast';

/**
 * Defines every directory a sub-type may root its sources at.
 */
export const SourceRoot = Object.freeze({
  App: 'app',
  Src: 'src',
  Tests: 'tests',
} as const);

export type SourceRoot = (typeof SourceRoot)[keyof typeof SourceRoot];

/**
 * Defines the two roots a package's `exports` may point into, one per delivery model.
 */
export const ExportsRoot = Object.freeze({
  Dist: './dist/',
  Src: './src/',
} as const);

export type ExportsRoot = (typeof ExportsRoot)[keyof typeof ExportsRoot];

export const ExportsRoots = Object.values(ExportsRoot);

/**
 * Defines the two Vitest environments a sub-type may take.
 */
export const TestEnvironment = Object.freeze({
  Jsdom: 'jsdom',
  Node: 'node',
} as const);

export type TestEnvironment = (typeof TestEnvironment)[keyof typeof TestEnvironment];

/**
 * Defines whether a sub-type's workspaces list the workspaces allowed to depend on them.
 */
export const DependentsRequirement = Object.freeze({
  Never: 'never',
  Required: 'required',
} as const);

export type DependentsRequirement =
  (typeof DependentsRequirement)[keyof typeof DependentsRequirement];

/**
 * Defines the package-name scopes a sub-type's target name may carry.
 *
 * An app's name is unscoped, so no app sub-type names one.
 */
export const WorkspaceScope = Object.freeze({
  Larder: '@larder',
  Tooling: '@tooling',
  Ui: '@ui',
} as const);

export type WorkspaceScope = (typeof WorkspaceScope)[keyof typeof WorkspaceScope];

/**
 * Defines what a sub-type settles about the workspaces that declare it.
 *
 * Every field here is read by a checker as well as by the table each rule page carries, which is
 * what keeps the two from disagreeing. A field whose answer the sub-type does not fix carries the
 * empty form, an empty array or null, rather than a guess.
 */
export interface SubtypeDefinition {
  /**
   * The delivery models the sub-type admits, or empty where the sub-type is an app and delivers
   * nothing to a consumer.
   *
   * A sub-type admitting both has its manifest decide through `workspace.delivery`.
   */
  readonly deliveryModels: readonly DeliveryModel[];
  /**
   * Whether a workspace of the sub-type lists, as `workspace.dependents`, the workspaces allowed to
   * depend on it.
   *
   * An app declares none, because nothing depends on an app, and every package declares one,
   * because each package decides who depends on it.
   */
  readonly dependents: DependentsRequirement;
  /**
   * The roots the manifest's `exports` may point into, or empty where the sub-type publishes no
   * surface: `./dist/` for a compiled package and `./src/` for a just-in-time one.
   */
  readonly exportsRoots: readonly ExportsRoot[];
  readonly group: FolderGroup;
  /**
   * The producing task the sub-type may declare, or empty where it may declare none.
   */
  readonly producingTasks: readonly ProducingTask[];
  /**
   * The scope its target name carries, or null where the name is unscoped.
   */
  readonly scope: null | WorkspaceScope;
  /**
   * The directories the sub-type admits as its sources root, or empty where it is flat.
   *
   * A sub-type admitting two has a condition in the manifest deciding between them.
   */
  readonly sourceRoots: readonly SourceRoot[];
  /**
   * The Vitest environment the sub-type's suite runs in, or null where it declares no Vitest.
   */
  readonly testEnvironment: null | TestEnvironment;
}

/**
 * Defines the two categories every workspace is exactly one of.
 *
 * An app stands alone and is never a dependency of another workspace. A package exists to be
 * consumed and never stands alone.
 */
export const WorkspaceType = Object.freeze({
  App: 'app',
  Package: 'package',
} as const);

export type WorkspaceType = (typeof WorkspaceType)[keyof typeof WorkspaceType];

/**
 * Defines every workspace type, in declaration order.
 */
export const WorkspaceTypes = Object.values(WorkspaceType);

/**
 * Defines every sub-type, across both types.
 *
 * Which type admits which is {@link WorkspaceTaxonomy}, whose keys are these members, so a sub-type
 * declared here and placed under no type is a member nothing admits.
 */
export const WorkspaceSubtype = Object.freeze({
  Cli: 'cli',
  // <--- DEMO ONLY ---> demo: the sub-type of the root-level demo workspace
  Demo: 'demo',
  Frontend: 'frontend',
  Harness: 'harness',
  Reusable: 'reusable',
  Service: 'service',
  Tooling: 'tooling',
  Ui: 'ui',
} as const);

/**
 * Defines every workspace type, and the sub-types each one admits.
 */
export const WorkspaceTaxonomy = {
  [WorkspaceType.App]: {
    [WorkspaceSubtype.Cli]: {
      deliveryModels: [],
      dependents: DependentsRequirement.Never,
      exportsRoots: [],
      group: FolderGroup.Clis,
      producingTasks: [],
      scope: null,
      sourceRoots: [SourceRoot.Src],
      testEnvironment: TestEnvironment.Node,
    },
    // <--- DEMO ONLY ---> demo: the demo workspace, which nothing depends on
    [WorkspaceSubtype.Demo]: {
      deliveryModels: [],
      dependents: DependentsRequirement.Never,
      exportsRoots: [],
      group: FolderGroup.Demo,
      producingTasks: [],
      scope: WorkspaceScope.Larder,
      sourceRoots: [],
      testEnvironment: TestEnvironment.Node,
    },
    [WorkspaceSubtype.Frontend]: {
      deliveryModels: [],
      dependents: DependentsRequirement.Never,
      exportsRoots: [],
      group: FolderGroup.Apps,
      producingTasks: [ProducingTask.Build],
      scope: null,
      sourceRoots: [SourceRoot.App, SourceRoot.Src],
      testEnvironment: TestEnvironment.Jsdom,
    },
    [WorkspaceSubtype.Harness]: {
      deliveryModels: [],
      dependents: DependentsRequirement.Never,
      exportsRoots: [],
      group: FolderGroup.Apps,
      producingTasks: [],
      scope: null,
      sourceRoots: [SourceRoot.Tests],
      testEnvironment: null,
    },
    [WorkspaceSubtype.Service]: {
      deliveryModels: [],
      dependents: DependentsRequirement.Never,
      exportsRoots: [],
      group: FolderGroup.Services,
      producingTasks: [ProducingTask.Build],
      scope: null,
      sourceRoots: [SourceRoot.Src],
      testEnvironment: TestEnvironment.Node,
    },
  },
  [WorkspaceType.Package]: {
    [WorkspaceSubtype.Reusable]: {
      deliveryModels: [DeliveryModel.Compiled, DeliveryModel.JustInTime],
      dependents: DependentsRequirement.Required,
      exportsRoots: [ExportsRoot.Dist, ExportsRoot.Src],
      group: FolderGroup.Packages,
      producingTasks: [ProducingTask.Compile],
      scope: WorkspaceScope.Larder,
      sourceRoots: [SourceRoot.Src],
      testEnvironment: TestEnvironment.Node,
    },
    [WorkspaceSubtype.Tooling]: {
      deliveryModels: [DeliveryModel.JustInTime],
      dependents: DependentsRequirement.Required,
      exportsRoots: [ExportsRoot.Src],
      group: FolderGroup.Tooling,
      producingTasks: [],
      scope: WorkspaceScope.Tooling,
      sourceRoots: [SourceRoot.Src],
      testEnvironment: TestEnvironment.Node,
    },
    [WorkspaceSubtype.Ui]: {
      deliveryModels: [DeliveryModel.Compiled, DeliveryModel.JustInTime],
      dependents: DependentsRequirement.Required,
      exportsRoots: [ExportsRoot.Dist, ExportsRoot.Src],
      group: FolderGroup.Ui,
      producingTasks: [ProducingTask.Compile],
      scope: WorkspaceScope.Ui,
      sourceRoots: [SourceRoot.Src],
      testEnvironment: TestEnvironment.Jsdom,
    },
  },
} as const satisfies Record<
  WorkspaceType,
  Partial<Record<(typeof WorkspaceSubtype)[keyof typeof WorkspaceSubtype], SubtypeDefinition>>
>;

/**
 * Defines a sub-type of the given type, or of any type where none is named.
 *
 * The conditional distributes the parameter rather than indexing the taxonomy with the whole union,
 * because `keyof (A | B)` is `keyof A & keyof B`. No sub-type is admitted by both types, so
 * indexing directly resolves the form given no type argument to `never`.
 */
export type WorkspaceSubtype<T extends WorkspaceType = WorkspaceType> = T extends WorkspaceType
  ? keyof (typeof WorkspaceTaxonomy)[T] & string
  : never;

/**
 * Defines the `type/subtype` pair a manifest declares, one literal for each pair the taxonomy
 * admits.
 */
export type WorkspaceClassification = {
  [T in WorkspaceType]: `${T}/${WorkspaceSubtype<T>}`;
}[WorkspaceType];

const WorkspaceClassifications: ReadonlySet<string> = new Set(
  Object.entries(WorkspaceTaxonomy).flatMap(([type, subtypes]) =>
    Object.keys(subtypes).map(subtype => `${type}/${subtype}`),
  ),
);

/**
 * Narrows a text to a `type/subtype` pair the taxonomy admits.
 *
 * @param {string} text The pair as a manifest spells it.
 */
export const isWorkspaceClassification = (text: string): text is WorkspaceClassification =>
  WorkspaceClassifications.has(text);

/**
 * Defines the number of path segments a workspace's target path carries.
 *
 * A folder group holds its workspaces directly, so a target is the group and the workspace's own
 * directory and nothing between them.
 */
export const WorkspaceDepth = 2;

// <--- DEMO ONLY ---> demo: a root-level group is its own glob
/**
 * Defines the globs that enumerate each folder group's workspaces.
 *
 * A single `*` reaches every workspace in a group because of {@link WorkspaceDepth}.
 */
export const WorkspaceGlobs = FolderGroups.map(group =>
  [group, ...Array.from({ length: FolderGroupTargetDepth[group] - 1 }, () => '*')].join('/'),
);
