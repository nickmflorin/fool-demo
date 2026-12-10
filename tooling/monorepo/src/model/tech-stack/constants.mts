/**
 * Defines the kinds of file a stack entry's version can be read from.
 */
export const TechStackSourceKind = Object.freeze({
  Cargo: 'cargo',
  Catalog: 'catalog',
  Image: 'image',
  Manifest: 'manifest',
  PackageManager: 'package-manager',
  Python: 'python',
  PythonRuntime: 'python-runtime',
  RustToolchain: 'rust-toolchain',
} as const);

export type TechStackSourceKind = (typeof TechStackSourceKind)[keyof typeof TechStackSourceKind];

/**
 * Defines the ways a {@link TechStackVersionError} can fail to read a stack entry's version.
 */
export const TechStackVersionErrorCode = Object.freeze({
  UndeclaredCatalogEntry: 'undeclared-catalog-entry',
  UndeclaredDependency: 'undeclared-dependency',
  UndeclaredVersion: 'undeclared-version',
  UnversionedSpecifier: 'unversioned-specifier',
} as const);

export type TechStackVersionErrorCode =
  (typeof TechStackVersionErrorCode)[keyof typeof TechStackVersionErrorCode];

/**
 * Defines the prefix that marks a dependency specifier as a reference to a Yarn catalog.
 */
export const CatalogPrefix = 'catalog:';

/**
 * Defines the file, relative to the checkout root, that declares the Yarn catalogs.
 */
export const CatalogFile = '.yarnrc.yml';

/**
 * Defines the match for the version range of a dependency specifier that aliases a package,
 * captured in the first group.
 *
 * Yarn's `npm:<name>@<range>` alias puts the target package's name before the range.
 */
export const AliasSpecifierPattern = /^npm:@?[^@]+@(.+)$/;

/**
 * Defines the part of a version specifier that a rendered stack entry shows: the major version, and
 * the minor where the specifier has one.
 */
export const DisplayVersionPattern = /\d+(?:\.\d+)?/;

/**
 * Defines the match for the Python version range a `pyproject.toml` requires, captured in the first
 * group.
 */
export const PythonRuntimePattern = /^requires-python\s*=\s*"([^"]+)"/m;

/**
 * Defines the match for the channel a `rust-toolchain.toml` pins, captured in the first group.
 */
export const RustToolchainPattern = /^channel\s*=\s*"([^"]+)"/m;
