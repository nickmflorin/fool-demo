import type { IDeclaration, IPackageJsonDependents, IPackageJsonWorkspaceField } from './types.mts';
import type {
  DeliveryModel,
  SubtypeDefinition,
  WorkspaceClassification,
  WorkspaceSubtype,
  WorkspaceType,
} from '../../config/monorepo.mts';
import type { z } from 'zod';

import {
  DeliveryModels,
  isWorkspaceClassification,
  WorkspaceTypes,
} from '../../config/monorepo.mts';
import {
  definitionOf,
  WorkspaceFieldSchema,
  WorkspaceSubtypes,
} from '../../workspaces/taxonomy.mts';
import { Lazy } from '../base/index.mts';

import { PackageJsonMemberDeclaration } from './declaration.mts';
import { PackageJsonDependents } from './dependents.mts';
import { PackageJsonModel } from './model.mts';
import { WorkspacePartSchema } from './schemas.mts';

type WorkspacePart = z.output<typeof WorkspacePartSchema>['workspace'];

/**
 * Reads a workspace manifest's `workspace.delivery`, the delivery model a package declares.
 */
export class PackageJsonDeliveryModel extends PackageJsonMemberDeclaration<DeliveryModel> {
  protected get members(): readonly DeliveryModel[] {
    return DeliveryModels;
  }

  public static select(this: void, manifest: unknown): unknown {
    return WorkspacePartSchema.parse(manifest).workspace.delivery;
  }
}

export class PackageJsonWorkspaceSubtype extends PackageJsonMemberDeclaration<WorkspaceSubtype> {
  protected get members(): readonly WorkspaceSubtype[] {
    return WorkspaceSubtypes;
  }

  public static select(this: void, manifest: unknown): unknown {
    return WorkspacePartSchema.parse(manifest).workspace.subtype;
  }
}

export class PackageJsonWorkspaceType extends PackageJsonMemberDeclaration<WorkspaceType> {
  protected get members(): readonly WorkspaceType[] {
    return WorkspaceTypes;
  }

  public static select(this: void, manifest: unknown): unknown {
    return WorkspacePartSchema.parse(manifest).workspace.type;
  }
}

export class PackageJsonWorkspaceField
  extends PackageJsonModel<WorkspacePart>
  implements IPackageJsonWorkspaceField
{
  readonly #delivery = new Lazy(() => new PackageJsonDeliveryModel(this.raw.delivery));
  readonly #dependents = new Lazy(() => new PackageJsonDependents(this.raw.dependents));
  readonly #subtype = new Lazy(() => new PackageJsonWorkspaceSubtype(this.raw.subtype));
  readonly #type = new Lazy(() => new PackageJsonWorkspaceType(this.raw.type));

  public get classification(): null | WorkspaceClassification {
    const pair = `${this.type.text}/${this.subtype.text}`;
    return isWorkspaceClassification(pair) ? pair : null;
  }

  public get definition(): null | SubtypeDefinition {
    const type = this.type.member;
    const subtype = this.subtype.member;
    return type === null || subtype === null ? null : definitionOf(type, subtype);
  }

  public get delivery(): IDeclaration<DeliveryModel> {
    return this.#delivery.value;
  }

  public get dependents(): IPackageJsonDependents {
    return this.#dependents.value;
  }

  public get docs(): null | string {
    return this.raw.docs ?? null;
  }

  public get subtype(): IDeclaration<WorkspaceSubtype> {
    return this.#subtype.value;
  }

  public get target(): IPackageJsonWorkspaceField['target'] {
    return this.raw.target ?? null;
  }

  public get type(): IDeclaration<WorkspaceType> {
    return this.#type.value;
  }

  public get validated(): null | z.output<typeof WorkspaceFieldSchema> {
    return Object.values(this.raw).every(value => value === undefined)
      ? null
      : WorkspaceFieldSchema.parse(this.raw);
  }

  public static select(this: void, manifest: unknown): WorkspacePart {
    return WorkspacePartSchema.parse(manifest).workspace;
  }
}
