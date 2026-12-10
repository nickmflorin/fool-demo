import type { FileNotFoundError, InvalidFileError } from '@tooling/lib/errors';

import type { DeclarationState } from './declaration.mts';
import type { PackageJsonDependencyKind } from './dependencies.mts';
import type {
  PackageJsonSchema,
  RootPackageJsonSchema,
  WorkspacePackageJsonSchema,
} from './schemas.mts';
import type {
  CompileTask,
  DeliveryModel,
  ExportsRoot,
  ProducingTask,
  SubtypeDefinition,
  WorkspaceClassification,
  WorkspaceSubtype,
  WorkspaceType,
} from '../../config/monorepo.mts';
import type { WorkspaceFieldSchema } from '../../workspaces/taxonomy.mts';
import type { IRepository } from '../repository/types.mts';
import type { WorkspaceName } from '../workspace/types.mts';
import type { z } from 'zod';

/**
 * Defines the `workspace` field of a manifest as the taxonomy's schema reads it.
 */
export type WorkspaceField = z.infer<typeof WorkspaceFieldSchema>;

export type PackageJsonData = z.output<typeof PackageJsonSchema>;

export type RootPackageJsonData = z.output<typeof RootPackageJsonSchema>;

export type WorkspacePackageJsonData = z.output<typeof WorkspacePackageJsonSchema>;

export type PackageJsonModuleType = NonNullable<PackageJsonData['type']>;

/**
 * Defines the `package.json` fields {@link PackageJsonChange} accepts new entries in.
 */
export const PackageJsonAddableField = Object.freeze({
  Bin: 'bin',
  Dependencies: 'dependencies',
  DevDependencies: 'devDependencies',
  Exports: 'exports',
  OptionalDependencies: 'optionalDependencies',
  PeerDependencies: 'peerDependencies',
  Scripts: 'scripts',
} as const);

export type PackageJsonAddableField =
  (typeof PackageJsonAddableField)[keyof typeof PackageJsonAddableField];

/**
 * Defines one value read on both sides of an edit.
 */
export interface PackageJsonSides<T> {
  readonly after: T;
  readonly before: T;
}

/**
 * Defines the manifest a model is read from: JSON already parsed, a path to the manifest or the
 * directory holding it, or the name of a declared workspace.
 *
 * A path is absolute, relative to the repository root or relative to the working directory, with or
 * without its `package.json` segment.
 */
export type PackageJsonSource =
  | { readonly data: unknown; readonly path?: never; readonly workspace?: never }
  | { readonly data?: never; readonly path: string; readonly workspace?: never }
  | { readonly data?: never; readonly path?: never; readonly workspace: WorkspaceName };

/**
 * Defines what a manifest read needs of the checkout it sits in: where a path it is given can
 * point.
 */
export type PackageJsonLocator = Pick<IRepository, 'candidatesOf'>;

/**
 * Defines the failures a manifest read admits: no manifest where the path points, or one that does
 * not parse.
 */
export type PackageJsonReadError = FileNotFoundError | InvalidFileError;

/**
 * Defines a manifest field the taxonomy fixes the members of, read as valid, invalid or absent.
 */
export interface IDeclaration<T extends readonly string[] | string> {
  /**
   * The member the field names, or null where it is absent or names a non-member.
   */
  readonly member: null | T;
  readonly state: DeclarationState;
  /**
   * The field as the manifest spells it, or `none` where it is absent.
   */
  readonly text: string;
}

/**
 * Defines a workspace manifest's `workspace.dependents` as a declaration of a name list.
 */
export type IPackageJsonDependents = IDeclaration<readonly string[]>;

export type BuildScript = 'build' | 'compile' | 'compile:fast';

/**
 * Defines one bare `yarn <script>` call a script's command makes to a colon-named script the same
 * manifest does not declare.
 */
export interface PackageJsonScriptCall {
  /**
   * The script whose command makes the call.
   */
  readonly caller: string;
  /**
   * The colon-named script the command calls.
   */
  readonly script: string;
}

export interface NodeScriptProgram {
  readonly args: readonly string[];
  readonly entry: string;
}

export interface WorkspaceScriptCall {
  readonly args: readonly string[];
  readonly script: string;
  readonly workspace: string;
}

export interface IPackageJsonScripts {
  /**
   * The script a build of the workspace runs: the first of `compile:fast` and `compile` the
   * manifest declares, and `build` where it declares neither.
   */
  readonly buildScript: BuildScript;
  /**
   * The names of the declared scripts that are a check: `check`, or any name ending in `:check`.
   */
  readonly checkNames: string[];
  /**
   * Every bare `yarn <script>` call a command makes to a colon-named script the manifest does not
   * declare, in declaration order of the calling scripts.
   *
   * Yarn runs such a call only while exactly one manifest in the project declares the script, so a
   * second manifest declaring the name breaks it.
   */
  readonly colonScriptCalls: PackageJsonScriptCall[];
  /**
   * The command `compile:fast` has to run to say what the two emit halves say: both builds under
   * one `tsc -b`, followed by the later steps of each half. The command is null where either half
   * is undeclared or does not open on `tsc -b `.
   */
  readonly combinedCompileCommand: null | string;
  /**
   * Returns the command a script runs, or null where the manifest declares no such script.
   */
  commandOf(name: string): null | string;
  /**
   * Returns the command a script runs with the library prebuild it chains ahead of itself stripped.
   *
   * @returns {null | string}
   *   The command after the prebuild, or null where the manifest declares no such script or the
   *   script chains no prebuild.
   */
  commandWithoutPrebuild(name: string): null | string;
  /**
   * The compile tasks the manifest declares a script for.
   */
  readonly compileTasks: CompileTask[];
  /**
   * Lists the scripts declared with a command other than the one given for them.
   *
   * @param {Readonly<Record<string, string>>} commands The command each script is expected to run.
   *
   * @returns {string[]}
   *   The names of the scripts the manifest declares with another command, in the order of
   *   `commands`. A script the manifest does not declare is not listed.
   */
  drifted(commands: Readonly<Record<string, string>>): string[];
  /**
   * Every script as a name and the command it runs, in declaration order.
   */
  readonly entries: [string, string][];
  /**
   * Returns the file a script's command runs through `node`.
   *
   * @returns {null | string}
   *   The path the command passes `node` first, as the manifest spells it, or null where the
   *   manifest declares no such script or its command does not open on `node `.
   */
  entryPointOf(name: string): null | string;
  has(name: string): boolean;
  /**
   * Reports whether the manifest declares at least one of the scripts named.
   */
  hasAny(names: readonly string[]): boolean;
  /**
   * Reports whether a script is declared with a command, a script declared as an empty string
   * counting as none.
   */
  hasCommand(name: string): boolean;
  /**
   * Lists the scripts of a set the manifest does not declare.
   *
   * @param {readonly string[]} names The scripts expected.
   *
   * @returns {string[]} The names it does not declare, in the order given.
   */
  missing(names: readonly string[]): string[];
  /**
   * The compile tasks the manifest declares no script for.
   */
  readonly missingCompileTasks: CompileTask[];
  /**
   * The names of the scripts the manifest declares, in declaration order.
   */
  readonly names: string[];
  nodeProgramOf(name: string): NodeScriptProgram | null;
  /**
   * The producing tasks the manifest declares a script for.
   */
  readonly producingTasks: ProducingTask[];
  /**
   * The names of the scripts that watch an emit, in declaration order: `dev`, and any script whose
   * command runs a compiler, a bundler or `tsc-alias` with `--watch` or `-w`.
   *
   * A test runner's watch mode rebuilds nothing a consumer reads, so it is not one.
   */
  readonly watchers: readonly string[];
  workspaceCallOf(name: string): null | WorkspaceScriptCall;
}

export interface IPackageJsonDependencies {
  /**
   * The names declared as development dependencies, in declaration order.
   */
  readonly development: string[];
  /**
   * Reports whether a package is declared, in the kind named or in any kind.
   */
  has(name: string, kind?: PackageJsonDependencyKind): boolean;
  /**
   * The names declared at runtime or while developing, runtime first.
   */
  readonly installed: string[];
  /**
   * Reports whether a package is declared at runtime or while developing, which a peer declaration
   * alone does not satisfy.
   *
   * @returns {boolean} True where the runtime or the development map declares it.
   */
  installs(name: string): boolean;
  /**
   * The names declared as optional dependencies, in declaration order.
   */
  readonly optional: string[];
  /**
   * The names declared as peer dependencies, in declaration order.
   */
  readonly peer: string[];
  /**
   * Returns the range a package is declared at, runtime before development before peer, or null
   * where the manifest declares it nowhere.
   */
  rangeOf(name: string): null | string;
  /**
   * Returns every name of one kind with the range it is declared at, as the manifest maps them.
   */
  rangesOf(kind: PackageJsonDependencyKind): Readonly<Record<string, string>>;
  /**
   * The names declared as runtime dependencies, in declaration order.
   */
  readonly runtime: string[];
  /**
   * The names declared with a `workspace:` range as runtime, development or peer dependencies: the
   * edges the build order follows, which {@link IPackageJsonDependencies.workspaceNames} leaves
   * peers out of.
   */
  readonly workspaceEdges: string[];
  /**
   * The names declared with a `workspace:` range, runtime and development alike.
   */
  readonly workspaceNames: string[];
  /**
   * Lists the names of one kind declared at exactly `workspace:*`.
   *
   * @param {PackageJsonDependencyKind} kind The dependency map read.
   *
   * @returns {string[]}
   *   The names in declaration order, a `workspace:` range of any other form left out.
   */
  workspaceRanges(kind: PackageJsonDependencyKind): string[];
}

export interface IPackageJsonExports {
  /**
   * The keys whose plain target sits under `./src/` in another directory than the key names, in
   * declaration order.
   *
   * A key mirrors its target when dropping `./src/` and the file name from the target leaves
   * exactly the key, so `./components/buttons` mirrors `./src/components/buttons/index.ts` and
   * `./buttons` does not. A target under any other root, and a conditional object, are not judged.
   */
  readonly flatKeys: string[];
  /**
   * The keys of the map, in declaration order.
   */
  readonly keys: string[];
  /**
   * The roots the targets sit under, in the order the taxonomy declares them.
   */
  readonly roots: ExportsRoot[];
  /**
   * Returns the first target a walk of a subpath's entry reaches, the first condition naming one,
   * or null where the map does not declare the subpath or its entry names no target.
   */
  targetOf(subpath: string): null | string;
  /**
   * Every file the map targets, in the order a walk of the map reaches them.
   */
  readonly targets: string[];
  /**
   * Lists the targets that do not point into a root.
   *
   * A package exporting its emit may still publish a type-only subpath from TypeScript source,
   * since generic types with no runtime leave a build nothing to produce, so under `./dist/` a
   * `.ts` target under `./src/` that is not a declaration file is not listed.
   *
   * @param {ExportsRoot} root The root every target is expected to point into.
   *
   * @returns {string[]} The targets outside it, in the order a walk of the map reaches them.
   */
  targetsOutside(root: ExportsRoot): string[];
  /**
   * The keys and targets carrying a `*`, keys first, each listed once.
   */
  readonly wildcards: string[];
}

/**
 * Defines the `workspace` field a manifest declares, each part as the taxonomy fixes it.
 */
export interface IPackageJsonWorkspaceField {
  /**
   * The type and sub-type joined as `type/subtype`, or null where the manifest declares no pair the
   * taxonomy admits.
   */
  readonly classification: null | WorkspaceClassification;
  /**
   * The definition the declared type and sub-type settle, or null where the manifest declares no
   * pair the taxonomy knows.
   */
  readonly definition: null | SubtypeDefinition;
  readonly delivery: IDeclaration<DeliveryModel>;
  readonly dependents: IPackageJsonDependents;
  /**
   * The repository-relative path of the workspace's reference module, or null where none is
   * declared.
   */
  readonly docs: null | string;
  readonly subtype: IDeclaration<WorkspaceSubtype>;
  /**
   * The path and name the workspace's sub-type places it at, or null where none is declared.
   */
  readonly target: null | { readonly name: string; readonly path: string };
  readonly type: IDeclaration<WorkspaceType>;
  /**
   * The field as the taxonomy's strict schema reads it, or null where the manifest declares none.
   *
   * @throws {ZodError} If the field names a pair or a part the taxonomy refuses.
   */
  readonly validated: null | WorkspaceField;
}

/**
 * Defines one `package.json`, read on the first member that needs it and parsed once.
 */
export interface IPackageJson {
  readonly dependencies: IPackageJsonDependencies;
  /**
   * The manifest's description, or null where it declares none.
   */
  readonly description: null | string;
  /**
   * The top-level keys the manifest holds, which a check reads to refuse a field it should not.
   */
  readonly fieldNames: string[];
  /**
   * The module system its `type` field declares, or null where it declares none.
   */
  readonly moduleType: null | PackageJsonModuleType;
  readonly scripts: IPackageJsonScripts;
}

/**
 * Defines the root `package.json`, which also lists the workspaces the repository declares.
 */
export interface IRootPackageJson extends IPackageJson {
  /**
   * The project's name, or null where the root declares none.
   */
  readonly name: null | string;
  /**
   * The package manager and version the root pins, or null where it pins none.
   */
  readonly packageManager: null | string;
  /**
   * The version of the package manager the root pins, or null where it pins none or pins a value
   * that is not `name@version`.
   */
  readonly packageManagerVersion: null | string;
  /**
   * The versions the root forces on its dependency graph, empty where it forces none.
   */
  readonly resolutions: Readonly<Record<string, string>>;
  /**
   * The parts of the manifest that move what resolves, each as `<field>:<JSON value>`: the four
   * dependency maps, `packageManager`, `resolutions` and `workspaces`, in field-name order.
   *
   * Two manifests with equal lists resolve every import alike, whatever else differs between them.
   */
  readonly resolvingFields: readonly string[];
  /**
   * The paths of the workspaces the manifest declares, in declaration order.
   */
  readonly workspacePaths: readonly string[];
}

/**
 * Defines a workspace's `package.json`, which also classifies the workspace in its `workspace`
 * field and lists what it exports.
 */
export interface IWorkspacePackageJson extends IPackageJson, IPackageJsonWorkspaceField {
  readonly exports: IPackageJsonExports;
  readonly name: string;
  /**
   * Lists the fields the manifest declares that describe a published package.
   *
   * @param {ReadonlySet<string>} allowed
   *   The publishing fields a packager reads from this workspace and fails without.
   *
   * @returns {string[]} The fields declared and not allowed, in the order the taxonomy lists them.
   */
  publishingFields(allowed: ReadonlySet<string>): string[];
  readonly workspace: IPackageJsonWorkspaceField;
}
