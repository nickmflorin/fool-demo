import type { WorkspaceBuildState, WorkspaceCompileScript } from './constants.mts';
import type { SourceStampSchema } from './schemas.mts';
import type {
  DeliveryModel,
  ExportsRoot,
  SourceRoot,
  SubtypeDefinition,
  WorkspaceClassification,
  WorkspaceSubtype,
  WorkspaceType,
} from '../../config/monorepo.mts';
import type { EmitFormat, WorkspaceId, WorkspacePropertiesById } from '../../config/workspaces.mts';
import type { DependentSelection } from '../../workspaces/dependents.mts';
import type {
  IDeclaration,
  IPackageJsonDependencies,
  IPackageJsonDependents,
  IPackageJsonExports,
  IPackageJsonScripts,
  IPackageJsonWorkspaceField,
  IWorkspacePackageJson,
  PackageJsonModuleType,
} from '../package-json/index.mts';
import type { ITsconfig } from '../tsconfig/index.mts';
import type { z } from 'zod';

export type SourceStamp = z.infer<typeof SourceStampSchema>;

/**
 * Defines the declaration and the module one build of a compiled workspace emits for a source file,
 * and whether both are on disk.
 *
 * An emitted file missing on disk means the assumption that `tsc` mirrors `src/` into the build has
 * failed, and the whole suite is then the safe answer.
 */
export interface WorkspaceEmit {
  readonly declaration: string;
  readonly exists: boolean;
  readonly module: string;
}

/**
 * Defines what a stamped compile of a workspace is handed.
 */
export interface WorkspaceCompileRun {
  /**
   * The clock that dates the stamp, in milliseconds since the epoch.
   */
  readonly now: () => number;
  /**
   * The compile itself, whose returned number is its exit status.
   */
  readonly run: () => number;
}

/**
 * Defines the two ways a workspace is constructed: from its identifier, and from a path to its
 * directory or its manifest.
 *
 * A path is absolute, relative to the repository root or relative to the working directory. The
 * manifest it holds is read, and its package name must be one of the declared workspaces.
 */
export type WorkspaceSource<I extends WorkspaceId = WorkspaceId> =
  | { readonly id: I; readonly path?: never }
  | { readonly id?: never; readonly path: string };

/**
 * Defines the package name of the workspace an identifier names, or any name where the identifier
 * is not narrowed, as for a workspace built from a path the identifiers may not yet declare.
 */
export type WorkspaceName<I extends WorkspaceId = WorkspaceId> = WorkspaceId extends I
  ? string
  : (typeof WorkspacePropertiesById)[I]['name'];

/**
 * Defines the directory of the workspace an identifier names, or any directory where the identifier
 * is not narrowed.
 */
export type WorkspacePath<I extends WorkspaceId = WorkspaceId> = WorkspaceId extends I
  ? string
  : (typeof WorkspacePropertiesById)[I]['path'];

/**
 * Defines a dependent a workspace's `workspace.dependents` list admits, paired with the refused
 * selection that matches it.
 */
export interface RefusedDependent {
  readonly dependent: IWorkspace;
  readonly selection: DependentSelection;
}

/**
 * Defines a workspace the root manifest declares, mapping its identifier to its package name and
 * its directory and back.
 */
export interface IWorkspace<I extends WorkspaceId = WorkspaceId> {
  /**
   * Resolves the directory a path alias of the workspace's own `tsconfig.json` points at.
   *
   * @param {string} alias The key under `compilerOptions.paths`, its `/*` included, as `@/*`.
   *
   * @returns {null | string}
   *   The absolute directory of the alias's first target with its trailing `/*` dropped, or null
   *   where the workspace carries no `tsconfig.json` or its own `paths` declares no target under
   *   the key. A `paths` inherited through `extends` is not read.
   */
  aliasTargetOf(alias: string): null | string;
  /**
   * Resolves the executable a package publishes under a name, from the copy of the package this
   * workspace resolves, the way Node resolves an import there.
   *
   * Yarn exposes a workspace's binaries from its install state rather than from `node_modules`, and
   * a worktree seeded by copying another checkout's install state lists none a branch newly
   * declared, so `yarn exec` and `yarn run` report the binary missing while the file is on disk.
   *
   * @param {string} name The package, and the binary it publishes under its own name.
   *
   * @throws {MissingBinaryError} If the package's manifest declares no binary under the name.
   *
   * @returns {string} The executable's absolute path.
   */
  binaryOf(name: string): string;
  /**
   * The state of the workspace's emit directory: `unbuilt` where it holds no file, `built` where
   * its files are current with the sources `src` and its `model` folder hold now, and `stale`
   * otherwise.
   *
   * An emit is stale where its files are out of step with those sources, carry build info other
   * than the build info its source stamp records, or lack a source stamp or a live build-info file.
   * It is stale too where it includes a compiled module, declaration or source map no current
   * source emits.
   */
  readonly buildState: WorkspaceBuildState;
  /**
   * The time the workspace's emit was stamped as built, or null where the emit directory holds no
   * readable source stamp.
   */
  readonly builtAt: null | number;
  /**
   * Whether the workspace does not compile and declares a `build` script, which bundles it.
   */
  readonly bundlesBuildScript: boolean;
  /**
   * The type and sub-type joined as `type/subtype`, or null where the manifest declares no pair the
   * taxonomy admits.
   */
  readonly classification: null | WorkspaceClassification;
  /**
   * Runs a compile of the workspace and returns the compile's exit status. A compile that returns 0
   * stamps the emit with the sources as they stood before it started and the build info as it left
   * them, and any other status leaves the emit with no stamp.
   *
   * The stamp keeps the previous emit-change time where those sources and that build info match
   * the previous stamp's, and records the compile's own time otherwise.
   */
  compileAndStamp(compileRun: WorkspaceCompileRun): number;
  /**
   * Resolves the command that runs one of the workspace's compile scripts, which compiles none of
   * the libraries the workspace depends on.
   */
  compileCommand(script: WorkspaceCompileScript): readonly string[];
  /**
   * The compiler options in effect from the workspace's own `tsconfig.json`, empty where it carries
   * none.
   */
  readonly compilerOptions: ITsconfig['compilerOptions'];
  /**
   * Reports whether a path lies inside the workspace's directory, the directory itself included.
   *
   * @param {string} path An absolute path, or one relative to the repository root.
   */
  contains(path: string): boolean;
  /**
   * The definition the declared type and sub-type settle, or null where the manifest declares no
   * pair the taxonomy knows.
   */
  readonly definition: null | SubtypeDefinition;
  /**
   * The delivery model the manifest declares, or null where it declares none or one the taxonomy
   * does not know.
   */
  readonly delivery: DeliveryModel | null;
  /**
   * The `delivery` as declared, with its state and text, for a check that reports an absent or
   * invalid value.
   */
  readonly deliveryDeclaration: IDeclaration<DeliveryModel>;
  readonly dependencies: IPackageJsonDependencies;
  /**
   * The workspaces the manifest admits as dependents, every name and selector resolved, and none
   * where it declares no list or an unreadable one.
   */
  readonly dependents: readonly IWorkspace[];
  /**
   * The `dependents` as declared, with its state and text, for a check that reports an absent or
   * invalid list.
   */
  readonly dependentsDeclaration: IPackageJsonDependents;
  /**
   * The manifest's description, or null where it declares none or declares it empty.
   */
  readonly description: null | string;
  /**
   * The workspace's absolute directory.
   */
  readonly directory: string;
  /**
   * Whether a directory exists at the workspace's path, which a sparse checkout whose cone predates
   * the workspace leaves absent while git still tracks its files.
   */
  readonly directoryExists: boolean;
  /**
   * Resolves an absolute path inside the workspace's directory.
   *
   * @param {...string} segments The path's segments, relative to the workspace's directory.
   */
  directoryOf(...segments: readonly string[]): string;
  /**
   * The absolute directory the workspace's compile emits into, whether or not it exists.
   */
  readonly distDirectory: string;
  /**
   * The repository-relative form of `distDirectory`.
   */
  readonly distPath: string;
  /**
   * The repository-relative path of the workspace's reference module, or null where its manifest
   * declares none.
   */
  readonly docs: null | string;
  /**
   * The time the workspace's emit last changed, or null where the emit directory holds no readable
   * source stamp. A compile that leaves the sources and the build info as the previous stamp
   * recorded them does not move it.
   */
  readonly emitChangedAt: null | number;
  /**
   * The module formats the emit carries, or null where the workspace does not compile.
   */
  readonly emitFormats: EmitFormat | null;
  /**
   * Reports whether the workspace compiles and a path lies inside its emit directory.
   *
   * @param {string} path An absolute path, or one relative to the repository root.
   */
  emits(path: string): boolean;
  /**
   * Maps a source file under a compiled workspace's `src/` to the files each of its builds emits
   * for it, or returns null where the path is not such a source.
   *
   * A dependent's imports resolve to the build's `.d.ts` files and nothing maps those back to the
   * source, so a change is traced to a dependent through these emitted paths. A dependent's
   * TypeScript may resolve either the ES-module or the CommonJS build, so both are listed.
   */
  emitsOf(path: string): null | readonly WorkspaceEmit[];
  /**
   * The repository-relative path the workspace's target places its reference module at, or null
   * where its manifest declares no target.
   */
  readonly expectedDocs: null | string;
  readonly exports: IPackageJsonExports;
  /**
   * The source file each of a compiled workspace's export subpaths resolves to, for each subpath
   * whose target maps back to a source on disk.
   *
   * Vitest's module graph cannot follow an import into a compiled library's build back to the
   * changed source, so the related run resolves the library's exports to source.
   */
  readonly exportSources: Partial<Record<string, string>>;
  /**
   * The root the workspace's `exports` targets point into, or null where its manifest declares no
   * sub-type the taxonomy knows, its sub-type publishes no surface, or its sub-type admits both
   * roots and the manifest declares no delivery model to choose between them.
   */
  readonly exportsRoot: ExportsRoot | null;
  /**
   * Reads the text of a file the workspace carries.
   *
   * @param {string} path The file's path, relative to the workspace's directory.
   *
   * @returns {null | string} The file's text, or null where nothing exists at the path.
   */
  file(path: string): null | string;
  /**
   * Whether the workspace compiles and declares a `compile` or a `build` script.
   */
  readonly hasBuildTask: boolean;
  /**
   * Whether the workspace declares a `test:cov` script, whatever command it runs.
   */
  readonly hasCoverageScript: boolean;
  /**
   * Whether the workspace carries a `tsconfig.json` of its own.
   */
  readonly hasOwnTsconfig: boolean;
  /**
   * Whether the workspace's `test:cov` runs its suite through Vitest, rather than whether Vitest is
   * installed.
   */
  readonly hasVitest: boolean;
  /**
   * Reports whether a file or a directory exists at a path inside the workspace.
   *
   * @param {string} path The path, relative to the workspace's directory.
   */
  holds(path: string): boolean;
  /**
   * The workspace's identifier in the generated module.
   *
   * @throws {UnknownWorkspaceError}
   *   If the generated module does not declare the workspace's package name.
   */
  readonly id: I;
  /**
   * Deletes the build-info files of the workspace's emit directory, so its next compile rebuilds it
   * in full.
   *
   * `tsc -b` on a project with no `references` decides whether it is up to date from the project's
   * own source files alone, so a compile of a dependency leaves the build-info of a dependent
   * unchanged and the dependent is not rebuilt against the new emit.
   */
  invalidateBuild(): void;
  /**
   * Whether the workspace already sits at the path and the name its target declares, or declares no
   * target to move to.
   */
  readonly isAtTarget: boolean;
  /**
   * Whether the workspace's emit directory holds a file at any depth, rather than whether that emit
   * is current with its sources.
   */
  readonly isBuilt: boolean;
  /**
   * Answers whether the workspace's emit last changed after the emit of another was stamped, false
   * where either has no readable source stamp.
   */
  isBuiltAfter(other: Pick<IWorkspace, 'builtAt'>): boolean;
  /**
   * Whether the workspace declares the compiled delivery model, emitting what it exports.
   */
  readonly isCompiled: boolean;
  /**
   * Whether a framework fixes the workspace's layout, so the structure rules do not bind it.
   */
  readonly isFrameworkDictated: boolean;
  /**
   * Reports whether the workspace carries a package name now or declares it as its target's.
   */
  isNamedOrTargeted(name: string): boolean;
  /**
   * Whether the generated module differs from the workspace: it declares no identifier for the
   * workspace's slug, or declares one with another package name or directory.
   */
  readonly isStale: boolean;
  /**
   * Whether the manifest declares the tooling sub-type, whatever the workspace's path or name, so a
   * tooling workspace still under `packages/` counts.
   */
  readonly isTooling: boolean;
  /**
   * Whether the manifest declares the package type with the tooling sub-type.
   */
  readonly isToolingPackage: boolean;
  /**
   * Whether the manifest declares the ui sub-type, the frontend sub-type excluded.
   */
  readonly isUi: boolean;
  /**
   * Whether the workspace's emit directory holds no file.
   */
  readonly isUnbuilt: boolean;
  /**
   * The workspace's slug in PascalCase.
   */
  readonly key: string;
  /**
   * The repository-relative path of the workspace's `package.json`.
   */
  readonly manifestPath: string;
  /**
   * Resolves the entry module of a package from the copy this workspace resolves, the way Node
   * resolves an import there.
   *
   * @returns {string} The module's absolute path.
   */
  moduleOf(name: string): string;
  /**
   * The module system the manifest's `type` declares, or null where it declares none.
   */
  readonly moduleType: null | PackageJsonModuleType;
  /**
   * The workspace's package name.
   */
  readonly name: WorkspaceName<I>;
  readonly packageJson: IWorkspacePackageJson;
  /**
   * The workspace's directory, relative to the repository root.
   */
  readonly path: WorkspacePath<I>;
  /**
   * Resolves a repository-relative POSIX path inside the workspace's directory.
   *
   * @param {...string} segments The path's segments, relative to the workspace's directory.
   */
  pathOf(...segments: readonly string[]): string;
  /**
   * The dependents the manifest admits that {@link RefusedDependents} refuses the workspace, each
   * with the selection that refuses it, and none where the table holds no entry for the workspace.
   */
  readonly refusedDependents: readonly RefusedDependent[];
  /**
   * Deletes each compiled module, declaration and source map in the workspace's emit directory that
   * no source it holds now emits, and every directory the deletions leave empty. Where it deletes
   * any, it deletes the build-info files too, so the next compile rebuilds the workspace in full.
   *
   * The command `tsc -b` never removes the output of a deleted or moved source, and a leftover
   * `types.js` or `types.d.ts` wins module resolution over a new `types/` folder. It also skips an
   * incremental project whose build-info matches the sources without checking that its outputs
   * exist, so a kept build-info would leave a missing output, or an import of a deleted one, in
   * place.
   */
  removeOrphanedEmits(): void;
  /**
   * Whether the manifest declares a sub-type that renders, the ui or the frontend one.
   */
  readonly rendersUi: boolean;
  /**
   * Resolves the command that runs one of the workspace's scripts without its `pre` script.
   *
   * A check run that fired the `pre` script would rebuild what the check only reads.
   *
   * @returns {string}
   *   `yarn workspace <name> <script>` where no `pre` script is declared, otherwise the script's
   *   own command run through `yarn workspace <name> exec`.
   */
  runCommand(script: string): string;
  /**
   * Whether the workspace is held to a suite of its own: it has its own tsconfig, and its sub-type
   * declares a test environment or the manifest declares no sub-type the taxonomy knows.
   */
  readonly runsSuite: boolean;
  /**
   * The npm scope of the package name, `@` included, or null where the name is unscoped.
   */
  readonly scope: null | string;
  readonly scripts: IPackageJsonScripts;
  /**
   * The workspace's package name with its scope kept and its slash joined, which is the value of
   * its identifier in the generated module.
   */
  readonly slug: string;
  /**
   * Resolves a file a compiled workspace's build emitted back to the source file on disk it was
   * compiled from, or returns null where the target is outside the build or no such source exists.
   *
   * @see {@link IWorkspace.exportSources} for why a build file is resolved to its source.
   */
  sourceOfEmit(target: string): null | string;
  /**
   * The directory the workspace roots its sources at, or null where its manifest declares no
   * sub-type the taxonomy knows.
   *
   * A frontend roots at `app/` where it installs React Router's framework, which resolves its route
   * modules from there, and at `src/` otherwise.
   */
  readonly sourceRoot: null | SourceRoot;
  /**
   * Reads why a path does not name one of the workspace's spec files, or returns null where it
   * does.
   *
   * @param {string} path The path, relative to the repository root.
   *
   * @returns {null | string}
   *   The problem, worded to follow the path in a sentence, or null where the path is a normalized
   *   path to an existing spec file inside the workspace.
   */
  specPathProblemOf(path: string): null | string;
  /**
   * The sub-type the manifest declares, or null where it declares none or one the taxonomy does not
   * know.
   */
  readonly subtype: null | WorkspaceSubtype;
  /**
   * The `subtype` as declared, with its state and text, for a check that reports an absent or
   * invalid value.
   */
  readonly subtypeDeclaration: IDeclaration<WorkspaceSubtype>;
  /**
   * The script a suite run uses where coverage is not wanted: `test` where declared, `test:cov`
   * otherwise, or null where the workspace declares neither.
   */
  readonly suiteScript: 'test' | 'test:cov' | null;
  /**
   * The path and name the workspace's sub-type places it at, or null where its manifest declares
   * none.
   */
  readonly target: IPackageJsonWorkspaceField['target'];
  /**
   * The npm scope of the name the workspace's target declares, `@` included, or null where it
   * declares no target or an unscoped name.
   */
  readonly targetScope: null | string;
  /**
   * The workspace's own `tsconfig.json`, or null where it carries none.
   */
  readonly tsconfig: ITsconfig | null;
  /**
   * Every `tsconfig*.json` at the workspace's root or one folder below it, `dist/` and
   * `node_modules/` aside, in the sorted order of their paths.
   */
  readonly tsconfigs: readonly ITsconfig[];
  /**
   * The type the manifest declares, or null where it declares none or one the taxonomy does not
   * know.
   */
  readonly type: null | WorkspaceType;
  /**
   * The `type` as declared, with its state and text, for a check that reports an absent or invalid
   * value.
   */
  readonly typeDeclaration: IDeclaration<WorkspaceType>;
  /**
   * The entries of the `dependents` list that name or select no declared workspace, as the manifest
   * spells them, and none where it declares no list or an unreadable one.
   */
  readonly unmatchedDependents: readonly string[];
  /**
   * Reports whether the workspace declares any of the packages as a dependency, installed, optional
   * or peer, or imports one in a source file.
   *
   * @param {readonly string[]} packages
   *   The package names, where an entry ending `/*` matches every package of its scope.
   */
  usesAnyPackage(packages: readonly string[]): boolean;
  /**
   * The declared workspaces this workspace's `dependencies` and `devDependencies` and the other
   * dependency blocks name, in the order the repository declares them.
   */
  readonly workspaceDependencies: readonly IWorkspace[];
}
