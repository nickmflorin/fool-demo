/**
 * Decides which subpaths of a package in the primary checkout ship no declaration, so the fence's
 * stand-in for it withholds the declaration TypeScript would otherwise prefer over the worktree's
 * own JavaScript.
 *
 * Only Node builtins and relative paths are imported, because resolving a package by name is the
 * lookup this module fences.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import type { Dirent } from 'node:fs';

import { field } from '../../../../lib/src/claude-hooks.mts';

import { reportFence } from './report.mts';

const FileExtension = /^(?<stem>.*)(?<extension>\.[^./]*)$/;

/**
 * Defines the extensions TypeScript tries in place of an `exports` target's own, keyed by that
 * extension.
 *
 * TypeScript maps these five and tries `.d<extension>.ts` for any other, so a stylesheet or a font
 * is typed only by an arbitrary-extension declaration beside it.
 */
const DeclarationExtensions: Partial<Record<string, readonly string[]>> = {
  '.cjs': ['.cts', '.d.cts'],
  '.js': ['.ts', '.tsx', '.d.ts'],
  '.json': ['.d.json.ts'],
  '.jsx': ['.tsx', '.ts', '.d.ts'],
  '.mjs': ['.mts', '.d.mts'],
};

const declarationsOf = (target: string): null | string[] => {
  const groups = FileExtension.exec(target)?.groups;
  if (groups === undefined) {
    return null;
  }
  return (DeclarationExtensions[groups.extension] ?? [`.d${groups.extension}.ts`]).map(
    probe => `${groups.stem}${probe}`,
  );
};

/**
 * Defines the error codes by which an operating system refuses a directory listing: `EACCES` for a
 * missing read permission, and `EPERM` for macOS privacy controls and `chflags`.
 */
const RefusedListingCodes = ['EACCES', 'EPERM'] as const;

type RefusedListingCode = (typeof RefusedListingCodes)[number];

const isRefusedListingCode = (value: unknown): value is RefusedListingCode =>
  RefusedListingCodes.includes(value as RefusedListingCode);

/**
 * Lists a directory's entries, or null where this process may not list it.
 *
 * TypeScript never lists an `exports` wildcard's directory: it stats the one path an import fills
 * in, which a directory without read permission still allows. A directory the fence cannot list may
 * therefore hold a declaration TypeScript finds.
 */
const listingOrNull = (directory: string): Dirent[] | null => {
  try {
    return readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    /* istanbul ignore if -- only an I/O or descriptor failure takes this branch, which no fixture
       can produce and on which the install stops. Permanent by design. */
    if (!(error instanceof Error && 'code' in error && isRefusedListingCode(error.code))) {
      throw error;
    }
    reportFence(
      `The fence cannot list ${directory}, so it treats the subpaths it serves as typed.`,
      error,
    );
    return null;
  }
};

/**
 * Checks whether a directory, or any directory beneath it, holds a file whose name matches.
 *
 * A symlinked directory is followed, as TypeScript's file lookups follow it, and a nested
 * `node_modules` is skipped, because TypeScript refuses a wildcard substitution that reaches into
 * one.
 *
 * @param {string} directory The directory a wildcard fills.
 * @param {(name: string) => boolean} matches The test a file's name has to pass.
 *
 * @returns {boolean}
 *   Whether a matching file exists at any depth, or may exist in a directory the fence cannot list.
 */
const holdsFile = (directory: string, matches: (name: string) => boolean): boolean => {
  const visited = new Set<string>();
  const search = (current: string): boolean => {
    if (!existsSync(current) || !statSync(current).isDirectory()) {
      return false;
    }
    const real = realpathSync(current);
    if (visited.has(real)) {
      return false;
    }
    visited.add(real);
    const listing = listingOrNull(current);
    if (listing === null) {
      return true;
    }
    return listing.some(entry => {
      const path = join(current, entry.name);
      if (entry.isSymbolicLink() && !existsSync(path)) {
        return false;
      }
      const resolved = entry.isSymbolicLink() ? statSync(path) : entry;
      if (resolved.isDirectory()) {
        return entry.name !== 'node_modules' && search(path);
      }
      return matches(entry.name);
    });
  };
  return search(directory);
};

/**
 * Defines the name of an arbitrary-extension declaration, such as `button.d.css.ts`.
 *
 * TypeScript reads such a file as the declaration of the asset it is named for, so it answers an
 * import of `button.css` and no import that a JavaScript target beside it serves.
 */
const ArbitraryDeclaration = /\.d\.[^.]+\.ts$/;

const lacksDeclaration = (packageRoot: string, declaration: string): boolean => {
  const directory = dirname(declaration);
  if (!declaration.includes('*')) {
    return !existsSync(join(packageRoot, declaration));
  }
  if (directory.includes('*')) {
    return false;
  }
  const suffix = basename(declaration).slice(basename(declaration).indexOf('*') + 1);
  const admitsArbitrary = ArbitraryDeclaration.test(suffix);
  return !holdsFile(
    join(packageRoot, directory),
    name => name.endsWith(suffix) && (admitsArbitrary || !ArbitraryDeclaration.test(name)),
  );
};

/**
 * Defines the conditions other than `types` that TypeScript matches in a conditional `exports`
 * target.
 *
 * Which of them match depends on the resolution mode: `import` and `require` exclude each other,
 * and only `node16` and `nodenext` match `node`.
 */
const TypeScriptConditions = new Set(['default', 'import', 'node', 'require']);

const TypesCondition = /^types(?:@|$)/;

const DeclarationTarget = /\.(?:d\.)?[cm]?tsx?$/;

/**
 * Checks whether an extensionless target has a declaration TypeScript could take for it, which it
 * has only where its file name holds the wildcard and the directory the wildcard fills holds a
 * declaration or TypeScript file at any depth.
 *
 * TypeScript adds no extension to an `exports` target, so a target whose file name stays
 * extensionless once the wildcard is filled resolves nothing; one whose file name is the wildcard
 * takes the extension the import writes.
 *
 * @param {string} packageRoot The primary checkout's copy of the package.
 * @param {string} target The path an `exports` entry maps a subpath to, with no file extension.
 */
const extensionlessHasDeclaration = (packageRoot: string, target: string): boolean => {
  if (!basename(target).includes('*')) {
    return false;
  }
  const directory = dirname(target);
  return (
    directory.includes('*') ||
    holdsFile(join(packageRoot, directory), name => DeclarationTarget.test(name))
  );
};

/**
 * Checks whether a condition TypeScript matches offers a declaration, reading the conditions in the
 * order the package writes them.
 *
 * TypeScript moves on to the next condition when one resolves nothing, so any matching condition
 * can answer. A `null` under `default` ends the walk unanswered, since every resolution mode
 * matches `default`, while a `null` under a condition only some modes match leaves the others to
 * answer.
 *
 * @param {string} packageRoot The primary checkout's copy of the package.
 * @param {object} target The conditional target, as the `exports` map writes it.
 */
const conditionOffersDeclaration = (packageRoot: string, target: object): boolean => {
  for (const [condition, branch] of Object.entries(target)) {
    if (condition === 'default' && branch === null) {
      return false;
    }
    if (
      TypeScriptConditions.has(condition) &&
      branch !== null &&
      offersDeclaration(packageRoot, branch)
    ) {
      return true;
    }
  }
  return false;
};

/**
 * Checks whether TypeScript finds a declaration at a package's `exports` target.
 *
 * A conditional target naming `types`, or a `types@` range, is typed whatever the key order.
 *
 * An asset (a stylesheet, a font, an image) rarely has a declaration beside it, so a stand-in
 * withholding the declaration lets the import fall through to the ambient module a bundler's types
 * declare for it, as it does where the fence is absent.
 *
 * @param {string} packageRoot The primary checkout's copy of the package.
 * @param {unknown} target The target, as the `exports` map writes it.
 */
const offersDeclaration = (packageRoot: string, target: unknown): boolean => {
  if (typeof target === 'string') {
    if (DeclarationTarget.test(target)) {
      return true;
    }
    const declarations = declarationsOf(target);
    if (declarations === null) {
      return extensionlessHasDeclaration(packageRoot, target);
    }
    return declarations.some(declaration => !lacksDeclaration(packageRoot, declaration));
  }
  if (typeof target !== 'object' || target === null || Array.isArray(target)) {
    return true;
  }
  if (Object.keys(target).some(condition => TypesCondition.test(condition))) {
    return true;
  }
  return conditionOffersDeclaration(packageRoot, target);
};

const exportEntriesOf = (exports: unknown): [string, unknown][] => {
  if (typeof exports === 'string') {
    return [['.', exports]];
  }
  return typeof exports === 'object' && exports !== null ? Object.entries(exports) : [];
};

const JavaScriptExtension = /\.[cm]?js$/;

const JavaScriptSuffixes = ['.js', '.cjs', '.mjs', '/index.js'];

const TypedSuffixes = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.d.ts',
  '.d.mts',
  '.d.cts',
  '/index.ts',
  '/index.d.ts',
];

/**
 * Checks whether the root of a package with no `exports` map resolves to JavaScript alone.
 *
 * A root with no JavaScript file to take is left typed, so a workspace link whose entry point is
 * TypeScript source stays fenced.
 *
 * @param {string} packageRoot The primary checkout's copy of the package.
 * @param {unknown} manifest The package's parsed `package.json`.
 */
const isJavaScriptOnlyRoot = (packageRoot: string, manifest: unknown): boolean => {
  if (['types', 'typings'].some(key => typeof field(manifest, key) === 'string')) {
    return false;
  }
  const main = field(manifest, 'main');
  const stems = [
    typeof main === 'string' ? main.replace(JavaScriptExtension, '') : 'index',
    'index',
  ];
  const holds = (suffixes: readonly string[]): boolean =>
    stems.some(stem => suffixes.some(suffix => existsSync(join(packageRoot, `${stem}${suffix}`))));
  return holds(JavaScriptSuffixes) && !holds(TypedSuffixes);
};

/**
 * Lists the subpaths a package offers with no declaration: each key of its `exports` map whose
 * target {@link offersDeclaration} rejects, or the root alone for a package that declares no map.
 *
 * TypeScript looks for a declaration in every ancestor `node_modules` before it accepts JavaScript
 * from any of them. A stand-in that offered a declaration for such a subpath would win over the
 * worktree's own JavaScript, or over the ambient module that answers an asset, which is what the
 * subpath resolves to everywhere the fence is absent.
 *
 * @param {string} packageRoot The primary checkout's copy of the package.
 *
 * @returns {string[]} The `exports` keys, sorted, with the root as `.`.
 */
export const untypedSubpaths = (packageRoot: string): string[] => {
  const manifestPath = join(packageRoot, 'package.json');
  if (!existsSync(manifestPath)) {
    return [];
  }
  const manifest: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const exports = field(manifest, 'exports');
  if (exports === undefined) {
    return isJavaScriptOnlyRoot(packageRoot, manifest) ? ['.'] : [];
  }
  return exportEntriesOf(exports)
    .filter(
      ([subpath, target]) => subpath.startsWith('.') && !offersDeclaration(packageRoot, target),
    )
    .map(([subpath]) => subpath)
    .sort();
};
