import type { CatalogPrefix, TechStackSourceKind } from './constants.mts';

/**
 * Defines where a stack entry's version is declared: the kind of file, its path relative to the
 * checkout root, and the dependency or image the version belongs to where the kind needs one.
 */
export type TechStackSource =
  | {
      readonly dependency: string;
      readonly image?: never;
      readonly kind: typeof TechStackSourceKind.Cargo;
      readonly path: string;
    }
  | {
      readonly dependency: string;
      readonly image?: never;
      readonly kind: typeof TechStackSourceKind.Catalog;
      readonly path?: never;
    }
  | {
      readonly dependency: string;
      readonly image?: never;
      readonly kind: typeof TechStackSourceKind.Manifest;
      readonly path: string;
    }
  | {
      readonly dependency: string;
      readonly image?: never;
      readonly kind: typeof TechStackSourceKind.Python;
      readonly path: string;
    }
  | {
      readonly dependency?: never;
      readonly image: string;
      readonly kind: typeof TechStackSourceKind.Image;
      readonly path: string;
    }
  | {
      readonly dependency?: never;
      readonly image?: never;
      readonly kind: typeof TechStackSourceKind.PackageManager;
      readonly path?: never;
    }
  | {
      readonly dependency?: never;
      readonly image?: never;
      readonly kind: typeof TechStackSourceKind.PythonRuntime;
      readonly path: string;
    }
  | {
      readonly dependency?: never;
      readonly image?: never;
      readonly kind: typeof TechStackSourceKind.RustToolchain;
      readonly path: string;
    };

/**
 * Defines a dependency whose version is looked up in a Yarn catalog.
 */
export interface CatalogReference {
  readonly dependency: string;
  /**
   * The catalog specifier, which is `catalog:` for the default catalog and `catalog:<name>` for a
   * named one.
   */
  readonly reference: `${typeof CatalogPrefix}${string}`;
}

/**
 * Defines one entry of the technology stack as a document lists it.
 */
export interface TechStackItem {
  /**
   * The name the entry is shown under, ahead of its version.
   */
  readonly label: string;
  /**
   * The file that declares the entry's version, or absent for an entry shown without one.
   */
  readonly source?: TechStackSource;
}

/**
 * Defines the reader of the technology stack's versions from the files that declare them.
 */
export interface ITechStack {
  /**
   * Reduces a version specifier to the version a document shows.
   *
   * @param {string} specifier The specifier as its source declares it, such as `^19.1.0`.
   *
   * @throws {TechStackVersionError} When the specifier carries no version number.
   *
   * @returns {string} The major version, with the minor where the specifier has one.
   */
  displayVersionOf(specifier: string): string;
  /**
   * Formats a stack entry as a document lists it.
   *
   * @throws {TechStackVersionError} When the entry's source no longer declares what the entry
   * names, or declares a specifier with no version number.
   *
   * @returns {string} The entry's label, followed by its displayed version where it has a source.
   */
  format(item: TechStackItem): string;
  /**
   * Reads the version specifier a source declares.
   *
   * @param {TechStackSource} source The file, and the dependency or image within it, to read.
   *
   * @throws {TechStackVersionError} When the source no longer declares what it names.
   * @throws {Error} The file system's error, when the source file does not exist.
   *
   * @returns {string}
   *   The range of an alias that names a package. Any other specifier is returned as the source
   *   declares it.
   */
  versionOf(source: TechStackSource): string;
}
