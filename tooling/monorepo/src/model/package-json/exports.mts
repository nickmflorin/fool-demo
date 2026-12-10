import type { IPackageJsonExports } from './types.mts';

import { ExportsRoot, ExportsRoots } from '../../config/monorepo.mts';

import { PackageJsonModel } from './model.mts';
import { ExportsPartSchema } from './schemas.mts';

type ExportsMap = Readonly<Record<string, unknown>>;

const TargetFile = /(?:\/index)?\.[cm]?[jt]sx?$/;

const isTypeOnlySubpath = (target: string): boolean =>
  target.startsWith(ExportsRoot.Src) && target.endsWith('.ts') && !target.endsWith('.d.ts');

export class PackageJsonExports
  extends PackageJsonModel<ExportsMap>
  implements IPackageJsonExports
{
  public get flatKeys(): string[] {
    return Object.entries(this.raw).flatMap(([key, target]) =>
      typeof target === 'string' &&
      target.startsWith(ExportsRoot.Src) &&
      key !== `./${target.slice(ExportsRoot.Src.length).replace(TargetFile, '')}`
        ? [key]
        : [],
    );
  }

  public get keys(): string[] {
    return Object.keys(this.raw);
  }

  public get roots(): ExportsRoot[] {
    return ExportsRoots.filter(root => this.targets.some(target => target.startsWith(root)));
  }

  public get targets(): string[] {
    return PackageJsonExports.targetsOf(this.raw);
  }

  public get wildcards(): string[] {
    return [...new Set([...this.keys, ...this.targets].filter(entry => entry.includes('*')))];
  }

  /**
   * Collects every target an `exports` entry points at.
   *
   * An entry is a string, or a conditional object nested to any depth, with `import`, `require`,
   * `types` and `default` each carrying another entry.
   */
  private static targetsOf(entry: unknown): string[] {
    if (typeof entry === 'string') {
      return [entry];
    }
    if (typeof entry !== 'object' || entry === null) {
      return [];
    }
    return Object.values(entry).flatMap(value => PackageJsonExports.targetsOf(value));
  }

  public static select(this: void, manifest: unknown): ExportsMap {
    return ExportsPartSchema.parse(manifest).exports ?? {};
  }

  public targetOf(subpath: string): null | string {
    return PackageJsonExports.targetsOf(this.raw[subpath]).at(0) ?? null;
  }

  public targetsOutside(root: ExportsRoot): string[] {
    return this.targets.filter(
      target =>
        !target.startsWith(root) && !(root === ExportsRoot.Dist && isTypeOnlySubpath(target)),
    );
  }
}
