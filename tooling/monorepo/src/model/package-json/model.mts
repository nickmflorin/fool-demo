import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { ZodError } from 'zod';
import type { Result } from '@tooling/lib/errors';
import { FileNotFoundError, InvalidFileError } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';

import type { PackageJsonLocator, PackageJsonReadError, PackageJsonSource } from './types.mts';

import { NodeManifest } from '../../config/monorepo.mts';
import { WorkspaceId, WorkspacePropertiesById } from '../../config/workspaces.mts';
import { UnknownWorkspaceError } from '../../errors/index.mts';
import { Lazy, Model } from '../base/index.mts';
import { CheckoutLocator } from '../path/index.mts';

/**
 * Defines what a concrete `package.json` model provides beside its constructor: how its part of a
 * parsed manifest is read and validated.
 *
 * TypeScript has no abstract static member, so the base class requires `select` through the `this`
 * type of its static methods, and a model that lacks one fails where `from` or `read` is called.
 *
 * @template M The model the class constructs.
 * @template Raw The data the model is built from.
 */
export interface PackageJsonModelClass<M, Raw> {
  new (raw: Lazy<Raw> | Raw): M;
  select(this: void, manifest: unknown): Raw;
}

/**
 * Models a part of a `package.json`: a whole manifest, or one field of one.
 */
export abstract class PackageJsonModel<Raw> extends Model<Raw> {
  private static jsonOf(
    path: null | string,
    source: PackageJsonSource,
    locator: PackageJsonLocator,
  ): Result<unknown, PackageJsonReadError> {
    if (path === null) {
      return { data: source.data };
    }
    const file = PackageJsonModel.locate(path, locator);
    if (file === null) {
      return { error: new FileNotFoundError({ fileName: NodeManifest, path }) };
    }
    const json = readJsonFile(file);
    return json.error === undefined
      ? { data: json.data }
      : {
          error: new InvalidFileError({
            cause: json.error,
            expected: 'a manifest',
            fileName: NodeManifest,
            path,
          }),
        };
  }

  private static locate(path: string, locator: PackageJsonLocator): null | string {
    return (
      locator
        .candidatesOf(path)
        .map(candidate => join(candidate, NodeManifest))
        .find(candidate => existsSync(candidate)) ?? null
    );
  }

  private static pathOf(source: PackageJsonSource): null | string {
    if (source.path !== undefined) {
      return source.path;
    }
    if (source.workspace === undefined) {
      return null;
    }
    const { workspace } = source;
    const id = Object.values(WorkspaceId).find(
      candidate => WorkspacePropertiesById[candidate].name === workspace,
    );
    if (id === undefined) {
      throw new UnknownWorkspaceError({ reference: workspace });
    }
    return WorkspacePropertiesById[id].path;
  }

  private static selected<Raw>(
    source: PackageJsonSource,
    locator: PackageJsonLocator,
    select: (manifest: unknown) => Raw,
  ): Result<Raw, PackageJsonReadError> {
    const path = PackageJsonModel.pathOf(source);
    const json = PackageJsonModel.jsonOf(path, source, locator);
    if (json.error !== undefined) {
      return { error: json.error };
    }
    try {
      return { data: select(json.data) };
    } catch (error) {
      if (error instanceof ZodError) {
        return {
          error: new InvalidFileError({
            cause: error,
            expected: 'a manifest',
            fileName: NodeManifest,
            path,
          }),
        };
      }
      throw error;
    }
  }

  /**
   * Returns the absolute path of the `package.json` a path names or holds.
   *
   * @throws {FileNotFoundError} If no location the path can point at holds a manifest.
   */
  public static fileOf(path: string, locator: PackageJsonLocator): string {
    const file = PackageJsonModel.locate(path, locator);
    if (file === null) {
      throw new FileNotFoundError({ fileName: NodeManifest, path });
    }
    return file;
  }

  /**
   * Builds the model a class names over a manifest, read and validated on the first member that
   * needs it, so a manifest that is missing or does not parse fails where it is used.
   *
   * @throws {UnknownWorkspaceError} If a workspace source names no declared workspace.
   */
  public static from<M, Raw>(
    this: PackageJsonModelClass<M, Raw>,
    source: PackageJsonSource,
    locator: PackageJsonLocator = CheckoutLocator.current(),
  ): M {
    return new this(
      new Lazy(() => {
        const selected = PackageJsonModel.selected(source, locator, this.select);
        if (selected.error !== undefined) {
          throw selected.error;
        }
        return selected.data;
      }),
    );
  }

  /**
   * Builds the model a class names over a manifest read and validated at once, returning the
   * failure a consumer expects, a missing manifest or one that does not parse, rather than throwing
   * it.
   *
   * @throws {UnknownWorkspaceError} If a workspace source names no declared workspace.
   */
  public static read<M, Raw>(
    this: PackageJsonModelClass<M, Raw>,
    source: PackageJsonSource,
    locator: PackageJsonLocator = CheckoutLocator.current(),
  ): Result<M, PackageJsonReadError> {
    const selected = PackageJsonModel.selected(source, locator, this.select);
    return selected.error === undefined
      ? { data: new this(selected.data) }
      : { error: selected.error };
  }
}
