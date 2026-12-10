import type {
  IPackageJson,
  IPackageJsonDependencies,
  IPackageJsonExports,
  IPackageJsonScripts,
  IPackageJsonWorkspaceField,
  IRootPackageJson,
  IWorkspacePackageJson,
  PackageJsonData,
  PackageJsonModuleType,
  RootPackageJsonData,
  WorkspacePackageJsonData,
} from './types.mts';
import type { ResolutionField } from '../../config/affected.mts';

import { ResolutionFields } from '../../config/affected.mts';
import { PublishingFields } from '../../config/monorepo.mts';
import { Lazy } from '../base/index.mts';

import { PackageJsonDependencies, PackageJsonDependencyKind } from './dependencies.mts';
import { PackageJsonExports } from './exports.mts';
import { PackageJsonModel } from './model.mts';
import { RootPackageJsonSchema, WorkspacePackageJsonSchema } from './schemas.mts';
import { PackageJsonScripts } from './scripts.mts';
import { PackageJsonWorkspaceField } from './workspace-field.mts';

const PinnedVersion = /^[^@]+@(.+)$/;

/**
 * Reads one `package.json` on the first member that needs it, and parses it once.
 */
export abstract class PackageJson<D extends PackageJsonData>
  extends PackageJsonModel<D>
  implements IPackageJson
{
  readonly #dependencies = new Lazy(() => new PackageJsonDependencies(this.raw));
  readonly #scripts = new Lazy(() => new PackageJsonScripts(this.raw.scripts ?? {}));

  public get dependencies(): IPackageJsonDependencies {
    return this.#dependencies.value;
  }

  public get description(): null | string {
    return this.raw.description ?? null;
  }

  public get fieldNames(): string[] {
    return Object.keys(this.raw);
  }

  public get moduleType(): null | PackageJsonModuleType {
    return this.raw.type ?? null;
  }

  public get scripts(): IPackageJsonScripts {
    return this.#scripts.value;
  }
}

/**
 * Reads the root `package.json`, which also lists the workspaces the repository declares.
 */
export class RootPackageJson extends PackageJson<RootPackageJsonData> implements IRootPackageJson {
  public get name(): null | string {
    return this.raw.name ?? null;
  }

  public get packageManager(): null | string {
    return this.raw.packageManager ?? null;
  }

  public get packageManagerVersion(): null | string {
    return PinnedVersion.exec(this.packageManager ?? '')?.[1] ?? null;
  }

  public get resolutions(): Readonly<Record<string, string>> {
    return this.raw.resolutions ?? {};
  }

  /**
   * The value of every field in {@link ResolutionFields}, each serialized as `field:value`.
   */
  public get resolvingFields(): readonly string[] {
    const values = {
      dependencies: this.dependencies.rangesOf(PackageJsonDependencyKind.Runtime),
      devDependencies: this.dependencies.rangesOf(PackageJsonDependencyKind.Development),
      engines: this.raw.engines ?? null,
      optionalDependencies: this.dependencies.rangesOf(PackageJsonDependencyKind.Optional),
      packageManager: this.packageManager,
      peerDependencies: this.dependencies.rangesOf(PackageJsonDependencyKind.Peer),
      resolutions: this.resolutions,
      workspaces: this.workspacePaths,
    } satisfies Record<ResolutionField, unknown>;
    return ResolutionFields.map(field => `${field}:${JSON.stringify(values[field])}`);
  }

  public get workspacePaths(): readonly string[] {
    return this.raw.workspaces;
  }

  public static select(this: void, manifest: unknown): RootPackageJsonData {
    return RootPackageJsonSchema.parse(manifest);
  }
}

/**
 * Describes a workspace's `package.json`, which also classifies the workspace in its `workspace`
 * field and lists what it exports.
 */
export class WorkspacePackageJson
  extends PackageJson<WorkspacePackageJsonData>
  implements IWorkspacePackageJson
{
  readonly #exports = new Lazy(() => new PackageJsonExports(this.raw.exports ?? {}));
  readonly #workspace = new Lazy(() => new PackageJsonWorkspaceField(this.raw.workspace));

  public get classification(): IPackageJsonWorkspaceField['classification'] {
    return this.workspace.classification;
  }

  public get definition(): IPackageJsonWorkspaceField['definition'] {
    return this.workspace.definition;
  }

  public get delivery(): IPackageJsonWorkspaceField['delivery'] {
    return this.workspace.delivery;
  }

  public get dependents(): IPackageJsonWorkspaceField['dependents'] {
    return this.workspace.dependents;
  }

  public get docs(): IPackageJsonWorkspaceField['docs'] {
    return this.workspace.docs;
  }

  public get exports(): IPackageJsonExports {
    return this.#exports.value;
  }

  public get name(): string {
    return this.raw.name;
  }

  public get subtype(): IPackageJsonWorkspaceField['subtype'] {
    return this.workspace.subtype;
  }

  public get target(): IPackageJsonWorkspaceField['target'] {
    return this.workspace.target;
  }

  public get type(): IPackageJsonWorkspaceField['type'] {
    return this.workspace.type;
  }

  public get validated(): IPackageJsonWorkspaceField['validated'] {
    return this.workspace.validated;
  }

  public get workspace(): IPackageJsonWorkspaceField {
    return this.#workspace.value;
  }

  public static select(this: void, manifest: unknown): WorkspacePackageJsonData {
    return WorkspacePackageJsonSchema.parse(manifest);
  }

  public publishingFields(allowed: ReadonlySet<string>): string[] {
    const declared = new Set(this.fieldNames);
    return PublishingFields.filter(field => declared.has(field) && !allowed.has(field));
  }
}
