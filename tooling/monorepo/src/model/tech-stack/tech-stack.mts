import { readFileSync } from 'node:fs';

import yaml from 'js-yaml';
import { escapeRegExp } from '@tooling/lib/regexp';

import type { CatalogReference, ITechStack, TechStackItem, TechStackSource } from './types.mts';
import type { IRepository } from '../repository/index.mts';

import { Lazy } from '../base/index.mts';
import { WorkspacePackageJson } from '../package-json/index.mts';

import {
  AliasSpecifierPattern,
  CatalogFile,
  CatalogPrefix,
  DisplayVersionPattern,
  PythonRuntimePattern,
  RustToolchainPattern,
  TechStackSourceKind,
  TechStackVersionErrorCode,
} from './constants.mts';
import { TechStackVersionError } from './errors.mts';
import { KeyedLazy } from './keyed-lazy.mts';
import { CatalogSchema } from './schemas.mts';

const isCatalogReference = (specifier: string): specifier is CatalogReference['reference'] =>
  specifier.startsWith(CatalogPrefix);

/**
 * Resolves the versions of the technology stack from the files in the checkout that declare them.
 */
export class TechStack implements ITechStack {
  readonly #repository: IRepository;
  readonly #texts = KeyedLazy.of(path => readFileSync(this.#repository.resolve(path), 'utf8'));
  readonly #catalog = new Lazy(() =>
    CatalogSchema.parse(yaml.load(this.#texts.valueAt(CatalogFile))),
  );
  readonly #manifests = KeyedLazy.of(path =>
    WorkspacePackageJson.from({ path: this.#repository.resolve(path) }),
  );

  private constructor(repository: IRepository) {
    this.#repository = repository;
  }

  private cargoVersionOf(
    source: Extract<TechStackSource, { kind: typeof TechStackSourceKind.Cargo }>,
  ): string {
    const pattern = new RegExp(
      `^${escapeRegExp(source.dependency)}\\s*=\\s*` +
        '(?:"([^"]+)"|\\{[^}\\n]*\\bversion\\s*=\\s*"([^"]+)")',
      'm',
    );
    const found = pattern.exec(this.#texts.valueAt(source.path));
    const specifier = found?.at(1) ?? found?.at(2);
    if (specifier === undefined) {
      throw new TechStackVersionError({
        code: TechStackVersionErrorCode.UndeclaredDependency,
        dependency: source.dependency,
        path: source.path,
      });
    }
    return specifier;
  }

  private catalogVersionOf({ dependency, reference }: CatalogReference): string {
    const catalog = this.#catalog.value;
    const name = reference.slice(CatalogPrefix.length);
    const entries = name === '' ? catalog.catalog : catalog.catalogs?.[name];
    const version = entries?.[dependency];
    if (version === undefined) {
      throw new TechStackVersionError({
        code: TechStackVersionErrorCode.UndeclaredCatalogEntry,
        dependency,
        reference,
      });
    }
    return version;
  }

  private manifestVersionOf(
    source: Extract<TechStackSource, { kind: typeof TechStackSourceKind.Manifest }>,
  ): string {
    const specifier = this.#manifests.valueAt(source.path).dependencies.rangeOf(source.dependency);
    if (specifier === null) {
      throw new TechStackVersionError({
        code: TechStackVersionErrorCode.UndeclaredDependency,
        dependency: source.dependency,
        path: source.path,
      });
    }
    return isCatalogReference(specifier)
      ? this.catalogVersionOf({ dependency: source.dependency, reference: specifier })
      : specifier;
  }

  private matchIn(source: Extract<TechStackSource, { path: string }>, pattern: RegExp): string {
    const found = pattern.exec(this.#texts.valueAt(source.path))?.at(1);
    if (found === undefined) {
      throw new TechStackVersionError({
        code: TechStackVersionErrorCode.UndeclaredVersion,
        kind: source.kind,
        path: source.path,
      });
    }
    return found;
  }

  private packageManagerVersionOf(): string {
    const version = this.#repository.packageJson.packageManagerVersion;
    if (version === null) {
      throw new TechStackVersionError({
        code: TechStackVersionErrorCode.UndeclaredVersion,
        kind: TechStackSourceKind.PackageManager,
        path: 'package.json',
      });
    }
    return version;
  }

  private pythonVersionOf(
    source: Extract<TechStackSource, { kind: typeof TechStackSourceKind.Python }>,
  ): string {
    const pattern = new RegExp(
      `"${escapeRegExp(source.dependency)}(?=[\\s\\[<>=!~;"])(?:\\[[^\\]]*\\])?([^";]*)`,
      'i',
    );
    const specifier = pattern.exec(this.#texts.valueAt(source.path))?.at(1);
    if (specifier === undefined) {
      throw new TechStackVersionError({
        code: TechStackVersionErrorCode.UndeclaredDependency,
        dependency: source.dependency,
        path: source.path,
      });
    }
    return specifier;
  }

  private specifierOf(source: TechStackSource): string {
    switch (source.kind) {
      case TechStackSourceKind.Cargo:
        return this.cargoVersionOf(source);
      case TechStackSourceKind.Catalog:
        return this.catalogVersionOf({ dependency: source.dependency, reference: CatalogPrefix });
      case TechStackSourceKind.Image:
        return this.matchIn(
          source,
          new RegExp(`^FROM\\s+(?:--\\S+\\s+)*${escapeRegExp(source.image)}:(\\S+)`, 'm'),
        );
      case TechStackSourceKind.Manifest:
        return this.manifestVersionOf(source);
      case TechStackSourceKind.PackageManager:
        return this.packageManagerVersionOf();
      case TechStackSourceKind.Python:
        return this.pythonVersionOf(source);
      case TechStackSourceKind.PythonRuntime:
        return this.matchIn(source, PythonRuntimePattern);
      case TechStackSourceKind.RustToolchain:
        return this.matchIn(source, RustToolchainPattern);
    }
  }

  public static of(repository: IRepository): TechStack {
    return new TechStack(repository);
  }

  public displayVersionOf(specifier: string): string {
    const version = DisplayVersionPattern.exec(specifier)?.at(0);
    if (version === undefined) {
      throw new TechStackVersionError({
        code: TechStackVersionErrorCode.UnversionedSpecifier,
        specifier,
      });
    }
    return version;
  }

  public format(item: TechStackItem): string {
    if (item.source === undefined) {
      return item.label;
    }
    return `${item.label} ${this.displayVersionOf(this.versionOf(item.source))}`;
  }

  public versionOf(source: TechStackSource): string {
    const specifier = this.specifierOf(source);
    return AliasSpecifierPattern.exec(specifier)?.at(1) ?? specifier;
  }
}
