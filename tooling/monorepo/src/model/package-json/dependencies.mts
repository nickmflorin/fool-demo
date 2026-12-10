import type { IPackageJsonDependencies } from './types.mts';
import type { z } from 'zod';

import { PackageJsonModel } from './model.mts';
import { DependenciesPartSchema } from './schemas.mts';

type DependencyMap = Readonly<Record<string, string>>;

type DependencyData = z.output<typeof DependenciesPartSchema>;

/**
 * Defines the dependency maps of a manifest a package is looked up in.
 */
export const PackageJsonDependencyKind = Object.freeze({
  Development: 'development',
  Optional: 'optional',
  Peer: 'peer',
  Runtime: 'runtime',
} as const);

export type PackageJsonDependencyKind =
  (typeof PackageJsonDependencyKind)[keyof typeof PackageJsonDependencyKind];

/**
 * Describes the four dependency maps a manifest declares.
 */
export class PackageJsonDependencies
  extends PackageJsonModel<DependencyData>
  implements IPackageJsonDependencies
{
  public get development(): string[] {
    return Object.keys(this.rangesOf(PackageJsonDependencyKind.Development));
  }

  public get installed(): string[] {
    return [...this.runtime, ...this.development];
  }

  public get optional(): string[] {
    return Object.keys(this.rangesOf(PackageJsonDependencyKind.Optional));
  }

  public get peer(): string[] {
    return Object.keys(this.rangesOf(PackageJsonDependencyKind.Peer));
  }

  public get runtime(): string[] {
    return Object.keys(this.rangesOf(PackageJsonDependencyKind.Runtime));
  }

  public get workspaceEdges(): string[] {
    return [
      ...this.workspaceNames,
      ...Object.entries(this.rangesOf(PackageJsonDependencyKind.Peer))
        .filter(([, range]) => range.startsWith('workspace:'))
        .map(([name]) => name),
    ];
  }

  public get workspaceNames(): string[] {
    return [
      ...Object.entries(this.rangesOf(PackageJsonDependencyKind.Runtime)),
      ...Object.entries(this.rangesOf(PackageJsonDependencyKind.Development)),
    ]
      .filter(([, range]) => range.startsWith('workspace:'))
      .map(([name]) => name);
  }

  public static select(this: void, manifest: unknown): DependencyData {
    return DependenciesPartSchema.parse(manifest);
  }

  public has(name: string, kind?: PackageJsonDependencyKind): boolean {
    return kind === undefined
      ? this.rangeOf(name) !== null
      : Object.hasOwn(this.rangesOf(kind), name);
  }

  public installs(name: string): boolean {
    return (
      this.has(name, PackageJsonDependencyKind.Runtime) ||
      this.has(name, PackageJsonDependencyKind.Development)
    );
  }

  public rangeOf(name: string): null | string {
    const holding = [
      PackageJsonDependencyKind.Runtime,
      PackageJsonDependencyKind.Development,
      PackageJsonDependencyKind.Peer,
    ]
      .map(kind => this.rangesOf(kind))
      .find(map => Object.hasOwn(map, name));
    return holding?.[name] ?? null;
  }

  public rangesOf(kind: PackageJsonDependencyKind): DependencyMap {
    switch (kind) {
      case PackageJsonDependencyKind.Development:
        return this.raw.devDependencies ?? {};
      case PackageJsonDependencyKind.Optional:
        return this.raw.optionalDependencies ?? {};
      case PackageJsonDependencyKind.Peer:
        return this.raw.peerDependencies ?? {};
      case PackageJsonDependencyKind.Runtime:
        return this.raw.dependencies ?? {};
    }
  }

  public workspaceRanges(kind: PackageJsonDependencyKind): string[] {
    return Object.entries(this.rangesOf(kind))
      .filter(([, range]) => range === 'workspace:*')
      .map(([name]) => name);
  }
}
