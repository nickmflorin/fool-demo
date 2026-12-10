import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, posix, relative, resolve, sep } from 'node:path';

import { holdsEntry } from '@tooling/lib/fs';
import { escapeRegExp } from '@tooling/lib/regexp';
import { shellQuote } from '@tooling/lib/shell';
import { roleOf } from '@tooling/testing/suite-files/roles';

import type {
  IWorkspace,
  RefusedDependent,
  WorkspaceCompileRun,
  WorkspaceEmit,
  WorkspaceName,
  WorkspacePath,
  WorkspaceSource,
} from './types.mts';
import type { SubtypeDefinition } from '../../config/monorepo.mts';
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
import type { IRepository } from '../repository/types.mts';
import type { ITsconfig } from '../tsconfig/index.mts';

import {
  DeliveryModel,
  ExportsRoot,
  NodeManifest,
  ReactRouterFramework,
  SourceRoot,
  TsconfigFile,
  WithoutOwnTsconfig,
  WorkspaceSubtype,
  WorkspaceType,
} from '../../config/monorepo.mts';
import { Paths } from '../../config/paths.mts';
import {
  EmitFormat,
  RefusedDependents,
  WorkspaceId,
  WorkspacePropertiesById,
} from '../../config/workspaces.mts';
import { UnknownWorkspaceError } from '../../errors/index.mts';
import {
  admittedDependentsOf,
  selectsWorkspace,
  unmatchedDependentsOf,
} from '../../workspaces/dependents.mts';
import { Lazy } from '../base/index.mts';
import { PackageJsonModel, WorkspacePackageJson } from '../package-json/index.mts';
import { binaryFrom, moduleFrom } from '../resolution.mts';
import { Tsconfig } from '../tsconfig/index.mts';

import {
  EmitExtensions,
  EmitFormatDirectories,
  EmittedSuffixes,
  GeneratedDirectories,
  ScopeWildcardSuffix,
  WorkspaceBuildState,
  WorkspaceCompileScript,
} from './constants.mts';
import { EmitFreshness } from './freshness.mts';
import { OrphanedEmits } from './orphaned-emits.mts';

const FrameworkDictated: Partial<Record<string, string>> = {};

const VitestCommand = /^vitest\b/;

const ScopedName = /^(@[^/]+)\//;

const AliasWildcard = /\/\*$/;

const TsconfigName = /^tsconfig(?:\.[\w-]+)*\.json$/;

const SkippedDirectories = new Set(['dist', 'node_modules']);

const SourceExtensions = EmitExtensions.map(extension => extension.source);

const LeadingDotSlash = /^\.\//;

const TypeScriptModule = /\.[cm]?tsx?$/;

/**
 * Defines what a workspace needs of the repository it sits in: its root, and where a path it is
 * given can point.
 */
export type WorkspaceLocator = Pick<IRepository, 'candidatesOf' | 'root' | 'workspaces'>;

interface WorkspaceState<I extends WorkspaceId> {
  readonly identify: () => I;
  readonly locator: WorkspaceLocator;
  readonly name: WorkspaceName<I>;
  readonly packageJson: IWorkspacePackageJson | null;
  readonly path: WorkspacePath<I>;
}

export class Workspace<I extends WorkspaceId = WorkspaceId> implements IWorkspace<I> {
  public readonly name: WorkspaceName<I>;
  public readonly path: WorkspacePath<I>;
  readonly #emitFreshness = new Lazy(() => EmitFreshness.at(this.directory));
  readonly #refusedDependents = new Lazy((): readonly RefusedDependent[] => {
    const refused = RefusedDependents.get(this.name) ?? [];
    return this.dependents.flatMap(dependent =>
      refused.flatMap(selection =>
        selectsWorkspace(selection, dependent) ? [{ dependent, selection }] : [],
      ),
    );
  });
  private readonly locator: WorkspaceLocator;
  readonly #tsconfig = new Lazy(() => {
    const path = join(this.directory, TsconfigFile);
    return existsSync(path) ? Tsconfig.from(path, { root: this.locator.root }) : null;
  });
  private cachedPackageJson: IWorkspacePackageJson | null;
  private readonly identify: () => I;

  private constructor(state: WorkspaceState<I>) {
    this.cachedPackageJson = state.packageJson;
    this.identify = state.identify;
    this.locator = state.locator;
    this.name = state.name;
    this.path = state.path;
  }

  public get buildState(): WorkspaceBuildState {
    if (!this.isBuilt) {
      return WorkspaceBuildState.Unbuilt;
    }
    return this.#emitFreshness.value.isStale
      ? WorkspaceBuildState.Stale
      : WorkspaceBuildState.Built;
  }

  public get builtAt(): null | number {
    return this.#emitFreshness.value.builtAt;
  }

  public get bundlesBuildScript(): boolean {
    return !this.isCompiled && this.scripts.has('build');
  }

  public get classification(): IPackageJsonWorkspaceField['classification'] {
    return this.packageJson.classification;
  }

  public get compilerOptions(): ITsconfig['compilerOptions'] {
    return this.tsconfig?.compilerOptions ?? {};
  }

  public get definition(): null | SubtypeDefinition {
    return this.packageJson.definition;
  }

  public get delivery(): DeliveryModel | null {
    return this.packageJson.delivery.member;
  }

  public get deliveryDeclaration(): IDeclaration<DeliveryModel> {
    return this.packageJson.delivery;
  }

  public get dependencies(): IPackageJsonDependencies {
    return this.packageJson.dependencies;
  }

  public get dependents(): readonly IWorkspace[] {
    const entries = this.packageJson.dependents.member;
    if (entries === null) {
      return [];
    }
    const admitted = new Set(admittedDependentsOf(this.name, entries, this.locator.workspaces));
    return this.locator.workspaces.filter(workspace => admitted.has(workspace.name));
  }

  public get dependentsDeclaration(): IPackageJsonDependents {
    return this.packageJson.dependents;
  }

  public get description(): null | string {
    return this.packageJson.description === '' ? null : this.packageJson.description;
  }

  public get directory(): string {
    return join(this.locator.root, this.path);
  }

  public get directoryExists(): boolean {
    return statSync(this.directory, { throwIfNoEntry: false })?.isDirectory() === true;
  }

  public get distDirectory(): string {
    return join(this.directory, 'dist');
  }

  public get distPath(): string {
    return this.pathOf('dist');
  }

  public get docs(): null | string {
    return this.packageJson.docs;
  }

  public get emitChangedAt(): null | number {
    return this.#emitFreshness.value.emitChangedAt;
  }

  public get emitFormats(): EmitFormat | null {
    if (!this.isCompiled) {
      return null;
    }
    if (this.scripts.missingCompileTasks.length === 0) {
      return EmitFormat.Both;
    }
    return this.moduleType === 'module' ? EmitFormat.EsModules : EmitFormat.CommonJs;
  }

  public get expectedDocs(): null | string {
    return this.target === null ? null : Paths.docs.references.workspaces.join(this.target.path);
  }

  public get exports(): IPackageJsonExports {
    return this.packageJson.exports;
  }

  public get exportSources(): Partial<Record<string, string>> {
    if (!this.isCompiled) {
      return {};
    }
    return Object.fromEntries(
      this.exports.keys.flatMap(key => {
        if (key.includes('*')) {
          return [];
        }
        const target = this.exports.targetOf(key);
        const source = target === null ? null : this.sourceOfEmit(target);
        return source === null ? [] : [[key, join(this.locator.root, source)]];
      }),
    );
  }

  public get exportsRoot(): ExportsRoot | null {
    const roots = this.definition?.exportsRoots ?? [];
    if (roots.length < 2) {
      return roots.at(0) ?? null;
    }
    if (this.delivery === null) {
      return null;
    }
    return this.delivery === DeliveryModel.Compiled ? ExportsRoot.Dist : ExportsRoot.Src;
  }

  public get hasBuildTask(): boolean {
    return this.isCompiled && this.scripts.hasAny([WorkspaceCompileScript.Compile, 'build']);
  }

  public get hasCoverageScript(): boolean {
    return this.scripts.has('test:cov');
  }

  public get hasOwnTsconfig(): boolean {
    return !WithoutOwnTsconfig.has(this.path);
  }

  public get hasVitest(): boolean {
    return VitestCommand.test(this.scripts.commandOf('test:cov') ?? '');
  }

  public get id(): I {
    return this.identify();
  }

  public get isAtTarget(): boolean {
    return (
      this.target === null || (this.path === this.target.path && this.name === this.target.name)
    );
  }

  public get isBuilt(): boolean {
    return holdsEntry(this.distDirectory, entry => entry.isFile());
  }

  public get isCompiled(): boolean {
    return this.delivery === DeliveryModel.Compiled;
  }

  public get isFrameworkDictated(): boolean {
    return FrameworkDictated[this.path] !== undefined;
  }

  public get isStale(): boolean {
    const id = Object.values(WorkspaceId).find(candidate => candidate === this.slug);
    if (id === undefined) {
      return true;
    }
    const declared = WorkspacePropertiesById[id];
    return declared.name !== this.packageJson.name || declared.path !== this.path;
  }

  public get isTooling(): boolean {
    return this.subtype === WorkspaceSubtype.Tooling;
  }

  public get isToolingPackage(): boolean {
    return this.type === WorkspaceType.Package && this.isTooling;
  }

  public get isUi(): boolean {
    return this.subtype === WorkspaceSubtype.Ui;
  }

  public get isUnbuilt(): boolean {
    return this.buildState === WorkspaceBuildState.Unbuilt;
  }

  public get key(): string {
    return this.slug
      .split('-')
      .map(word => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
      .join('');
  }

  public get manifestPath(): string {
    return this.pathOf(NodeManifest);
  }

  public get moduleType(): null | PackageJsonModuleType {
    return this.packageJson.moduleType;
  }

  public get packageJson(): IWorkspacePackageJson {
    const cached = this.cachedPackageJson;
    if (cached !== null) {
      return cached;
    }
    const packageJson = WorkspacePackageJson.from({ path: this.directory }, this.locator);
    this.cachedPackageJson = packageJson;
    return packageJson;
  }

  public get refusedDependents(): readonly RefusedDependent[] {
    return this.#refusedDependents.value;
  }

  public get rendersUi(): boolean {
    return this.isUi || this.subtype === WorkspaceSubtype.Frontend;
  }

  public get runsSuite(): boolean {
    return this.hasOwnTsconfig && this.definition?.testEnvironment !== null;
  }

  public get scope(): null | string {
    return ScopedName.exec(this.name)?.[1] ?? null;
  }

  public get scripts(): IPackageJsonScripts {
    return this.packageJson.scripts;
  }

  public get slug(): string {
    return this.name.replace(/^@/, '').replace('/', '-');
  }

  public get sourceRoot(): null | SourceRoot {
    const roots = this.definition?.sourceRoots ?? [];
    if (roots.length < 2) {
      return roots.at(0) ?? null;
    }
    return this.dependencies.installed.includes(ReactRouterFramework)
      ? SourceRoot.App
      : SourceRoot.Src;
  }

  public get subtype(): null | WorkspaceSubtype {
    return this.packageJson.subtype.member;
  }

  public get subtypeDeclaration(): IDeclaration<WorkspaceSubtype> {
    return this.packageJson.subtype;
  }

  public get suiteScript(): 'test' | 'test:cov' | null {
    if (this.scripts.has('test')) {
      return 'test';
    }
    return this.hasCoverageScript ? 'test:cov' : null;
  }

  public get target(): IPackageJsonWorkspaceField['target'] {
    return this.packageJson.target;
  }

  public get targetScope(): null | string {
    return ScopedName.exec(this.target?.name ?? '')?.[1] ?? null;
  }

  public get tsconfig(): ITsconfig | null {
    return this.#tsconfig.value;
  }

  public get tsconfigs(): readonly ITsconfig[] {
    const paths = readdirSync(this.directory, { withFileTypes: true })
      .flatMap(entry => {
        if (!entry.isDirectory()) {
          return TsconfigName.test(entry.name) ? [join(this.directory, entry.name)] : [];
        }
        if (SkippedDirectories.has(entry.name)) {
          return [];
        }
        return readdirSync(join(this.directory, entry.name)).flatMap(name =>
          TsconfigName.test(name) ? [join(this.directory, entry.name, name)] : [],
        );
      })
      .toSorted();
    return paths.map(path => Tsconfig.from(path, { root: this.locator.root }));
  }

  public get type(): null | WorkspaceType {
    return this.packageJson.type.member;
  }

  public get typeDeclaration(): IDeclaration<WorkspaceType> {
    return this.packageJson.type;
  }

  public get unmatchedDependents(): readonly string[] {
    const entries = this.packageJson.dependents.member;
    return entries === null ? [] : unmatchedDependentsOf(entries, this.locator.workspaces);
  }

  public get workspaceDependencies(): readonly IWorkspace[] {
    const names = new Set(this.packageJson.dependencies.workspaceNames);
    return this.locator.workspaces.filter(workspace => names.has(workspace.name));
  }

  private static idNamed(name: string): WorkspaceId {
    const id = Object.values(WorkspaceId).find(
      candidate => WorkspacePropertiesById[candidate].name === name,
    );

    if (id === undefined) {
      throw new UnknownWorkspaceError({ reference: name });
    }
    return id;
  }

  private rootHolds(path: string): boolean {
    return existsSync(join(this.locator.root, path));
  }

  private sourceRelativeOf(path: string): null | string {
    const inWorkspace = posix.relative(this.path, path);
    return inWorkspace.startsWith(`${SourceRoot.Src}/`)
      ? inWorkspace.slice(SourceRoot.Src.length + 1)
      : null;
  }

  /**
   * Builds a workspace from an identifier, whose name and path are that workspace's literals, or
   * from a path to the directory or manifest of one.
   *
   * A workspace the identifiers do not yet declare can be built from a path and reported as stale.
   *
   * @throws {FileNotFoundError} If a path holds no manifest.
   */
  public static of<I extends WorkspaceId>(
    source: { readonly id: I },
    locator: WorkspaceLocator,
  ): Workspace<I>;
  public static of(source: { readonly path: string }, locator: WorkspaceLocator): Workspace;
  public static of(source: WorkspaceSource, locator: WorkspaceLocator): Workspace {
    if (source.id !== undefined) {
      const { id } = source;
      return new Workspace({
        identify: () => id,
        locator,
        name: WorkspacePropertiesById[id].name,
        packageJson: null,
        path: WorkspacePropertiesById[id].path,
      });
    }
    const directory = dirname(PackageJsonModel.fileOf(source.path, locator));
    const packageJson = WorkspacePackageJson.from({ path: directory }, locator);
    return new Workspace({
      identify: () => Workspace.idNamed(packageJson.name),
      locator,
      name: packageJson.name,
      packageJson,
      path: relative(locator.root, directory),
    });
  }

  public aliasTargetOf(alias: string): null | string {
    const target = this.tsconfig?.declaredPaths?.[alias]?.at(0);
    return target === undefined ? null : resolve(this.directory, target.replace(AliasWildcard, ''));
  }

  public binaryOf(name: string): string {
    return binaryFrom(this.directory, name);
  }

  public compileAndStamp(compileRun: WorkspaceCompileRun): number {
    return this.#emitFreshness.value.compileAndStamp(compileRun);
  }

  public compileCommand(script: WorkspaceCompileScript): readonly string[] {
    const command = this.scripts.commandWithoutPrebuild(script);
    return command === null
      ? ['yarn', 'workspace', this.name, script]
      : ['yarn', 'workspace', this.name, 'exec', command];
  }

  public contains(path: string): boolean {
    return relative(this.directory, resolve(this.locator.root, path)).split(sep).at(0) !== '..';
  }

  public directoryOf(...segments: readonly string[]): string {
    return join(this.directory, ...segments);
  }

  public emits(path: string): boolean {
    const inside = relative(this.distDirectory, resolve(this.locator.root, path));
    return this.isCompiled && inside !== '' && !inside.startsWith('..') && !isAbsolute(inside);
  }

  public emitsOf(path: string): null | readonly WorkspaceEmit[] {
    if (!this.isCompiled) {
      return null;
    }
    const inSource = this.sourceRelativeOf(path);

    const extension =
      inSource === null
        ? undefined
        : EmitExtensions.find(
            entry => inSource.endsWith(entry.source) && !inSource.endsWith(`.d${entry.source}`),
          );

    if (inSource === null || extension === undefined) {
      return null;
    }
    const stem = inSource.slice(0, -extension.source.length);
    return EmitFormatDirectories.map(format => {
      const declaration = posix.join(this.distPath, format, `${stem}${extension.declaration}`);
      const module = posix.join(this.distPath, format, `${stem}${extension.module}`);
      return {
        declaration,
        exists: this.rootHolds(declaration) && this.rootHolds(module),
        module,
      };
    });
  }

  public file(path: string): null | string {
    const location = join(this.directory, path);
    return existsSync(location) ? readFileSync(location, 'utf8') : null;
  }

  public holds(path: string): boolean {
    return existsSync(join(this.directory, path));
  }

  public invalidateBuild(): void {
    this.#emitFreshness.value.removeBuildInfos();
  }

  public isBuiltAfter(other: Pick<IWorkspace, 'builtAt'>): boolean {
    const own = this.emitChangedAt;
    const theirs = other.builtAt;
    return own !== null && theirs !== null && own > theirs;
  }

  public isNamedOrTargeted(name: string): boolean {
    return this.name === name || this.target?.name === name;
  }

  public moduleOf(name: string): string {
    return moduleFrom(this.directory, name);
  }

  public pathOf(...segments: readonly string[]): string {
    return posix.join(this.path, ...segments);
  }

  public removeOrphanedEmits(): void {
    const orphans = OrphanedEmits.at(this.directory);
    if (this.isCompiled && orphans.paths.length > 0) {
      this.invalidateBuild();
      orphans.remove();
    }
  }

  public runCommand(script: string): string {
    const command = this.scripts.commandWithoutPrebuild(script);
    return command === null
      ? `yarn workspace ${this.name} ${script}`
      : `yarn workspace ${this.name} exec ${shellQuote(command)}`;
  }

  public sourceOfEmit(target: string): null | string {
    if (!this.isCompiled) {
      return null;
    }
    const resolved = posix.join(this.path, posix.normalize(target).replace(LeadingDotSlash, ''));

    const inDist = resolved.startsWith(`${this.distPath}/`)
      ? resolved.slice(this.distPath.length + 1)
      : null;

    if (inDist === null) {
      return null;
    }
    const format = EmitFormatDirectories.find(name => inDist.startsWith(`${name}/`));
    const inFormat = format === undefined ? inDist : inDist.slice(format.length + 1);
    const suffix = EmittedSuffixes.find(candidate => inFormat.endsWith(candidate));
    if (suffix === undefined) {
      return null;
    }
    const stem = posix.join(this.path, SourceRoot.Src, inFormat.slice(0, -suffix.length));
    return (
      SourceExtensions.map(sourceExtension => `${stem}${sourceExtension}`).find(candidate =>
        this.rootHolds(candidate),
      ) ?? null
    );
  }

  public specPathProblemOf(path: string): null | string {
    if (isAbsolute(path) || normalize(path) !== path || path.startsWith('..')) {
      return 'is not a normalized path relative to the repository root';
    }
    if (!existsSync(join(this.locator.root, path))) {
      return 'does not exist';
    }
    if (!this.contains(path)) {
      return `is outside ${this.name}, at ${this.path}`;
    }
    if (roleOf(path) !== 'spec') {
      return 'is not a spec file';
    }
    return null;
  }

  public usesAnyPackage(packages: readonly string[]): boolean {
    const alternatives = packages
      .map(name =>
        name.endsWith(ScopeWildcardSuffix)
          ? `${escapeRegExp(name.slice(0, -1))}[^/'"]+`
          : escapeRegExp(name),
      )
      .join('|');
    const declared = new RegExp(`^(?:${alternatives})$`);
    const imported = new RegExp(
      `\\b(?:from|import)\\s*\\(?\\s*['"](?:${alternatives})(?:\\/[^'"]*)?['"]`,
    );
    return (
      [
        ...this.dependencies.installed,
        ...this.dependencies.optional,
        ...this.dependencies.peer,
      ].some(name => declared.test(name)) ||
      holdsEntry(
        this.directory,
        entry =>
          entry.isFile() &&
          TypeScriptModule.test(entry.name) &&
          !relative(this.directory, entry.parentPath)
            .split('/')
            .some(segment => segment.startsWith('.') || GeneratedDirectories.includes(segment)) &&
          imported.test(readFileSync(join(entry.parentPath, entry.name), 'utf8')),
      )
    );
  }
}
