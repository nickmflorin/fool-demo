import { dirname, extname, join, normalize, relative } from 'node:path/posix';

import type { JavaScriptExtension, TypeScriptExtension } from '@tooling/monorepo/config/extensions';

/**
 * Defines how a specifier named its target, which a rewritten specifier keeps.
 */
export type SpecifierForm = 'exact' | 'extensionless' | 'index';

/**
 * Defines the file a relative specifier resolves to.
 */
export interface ResolvedSpecifier {
  readonly form: SpecifierForm;
  readonly target: string;
}

/**
 * Defines a specifier, the file it is written in and the files the repository tracks.
 */
export interface ResolveArgs {
  readonly importer: string;
  readonly specifier: string;
  readonly tracked: ReadonlySet<string>;
}

/**
 * Defines a specifier to write, the form it keeps and where it is written and points.
 */
export interface SpecifierForArgs {
  readonly form: SpecifierForm;
  readonly importer: string;
  readonly target: string;
}

const ResolutionOrder = [
  'mts',
  'ts',
  'tsx',
  'cts',
  'mjs',
  'js',
  'jsx',
  'cjs',
  'json',
] as const satisfies readonly ('json' | JavaScriptExtension | TypeScriptExtension)[];

const Extensions = ResolutionOrder.map(extension => `.${extension}`);

const RelativeSpecifier = /^\.{1,2}(?:\/|$)/;

/**
 * Resolves a relative specifier to the tracked file it names.
 *
 * @returns {null | ResolvedSpecifier}
 *   The file and the form the specifier named it in, or null for a specifier that is not relative
 *   or names no tracked file.
 */
export const resolveSpecifier = ({
  importer,
  specifier,
  tracked,
}: ResolveArgs): null | ResolvedSpecifier => {
  if (!RelativeSpecifier.test(specifier)) {
    return null;
  }
  const base = normalize(join(dirname(importer), specifier));
  if (tracked.has(base)) {
    return { form: 'exact', target: base };
  }
  const extended = Extensions.map(extension => `${base}${extension}`).find(path =>
    tracked.has(path),
  );
  if (extended !== undefined) {
    return { form: 'extensionless', target: extended };
  }
  const indexed = Extensions.map(extension => `${base}/index${extension}`).find(path =>
    tracked.has(path),
  );
  return indexed === undefined ? null : { form: 'index', target: indexed };
};

/**
 * Writes the relative specifier a file uses to name a target, in the form the old one used.
 *
 * @returns {string} The specifier, starting with `./` or `../`.
 */
export const specifierFor = ({ form, importer, target }: SpecifierForArgs): string => {
  const named =
    form === 'extensionless'
      ? target.slice(0, target.length - extname(target).length)
      : form === 'index'
        ? dirname(target)
        : target;
  const path = relative(dirname(importer), named);
  if (path === '') {
    return '.';
  }
  return RelativeSpecifier.test(path) ? path : `./${path}`;
};
