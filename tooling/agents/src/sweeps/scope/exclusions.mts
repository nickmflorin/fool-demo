import type { SweepKind } from '@tooling/monorepo/config/sweeps';
import {
  DoNotEditPattern,
  ExcludedBaseNames,
  ExcludedNameMarkers,
  ExcludedPathSegments,
  GeneratedHeaderPattern,
  IgnoreFileNames,
  IgnoreFilePattern,
  LocalMarker,
  SweepKinds,
} from '@tooling/monorepo/config/sweeps';

export {
  DoNotEditPattern,
  ExcludedBaseNames,
  ExcludedNameMarkers,
  ExcludedPathSegments,
  FixedExclusions,
  GeneratedHeaderPattern,
  HeadByteCount,
  LocalMarker,
} from '@tooling/monorepo/config/sweeps';

const KindExtensions: Readonly<Record<SweepKind, ReadonlySet<string>>> = {
  code: new Set(SweepKinds.code.extensions),
  comment: new Set(SweepKinds.comment.extensions),
  jsdoc: new Set(SweepKinds.jsdoc.extensions),
  prose: new Set(SweepKinds.prose.extensions),
};

export const baseNameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

export const extensionOf = (baseName: string): string =>
  baseName.includes('.') ? baseName.slice(baseName.lastIndexOf('.') + 1).toLowerCase() : '';

export const isIgnoreFile = (baseName: string): boolean =>
  IgnoreFileNames.has(baseName) || IgnoreFilePattern.test(baseName);

/**
 * Judges whether the path is the prefix itself or lies beneath it, ignoring trailing slashes.
 */
export const isUnderPrefix = (path: string, prefix: string): boolean => {
  const bare = prefix.replace(/\/+$/, '');
  return path === bare || path.startsWith(`${bare}/`);
};

/**
 * Judges whether the path has an extension the sweep kind rewrites.
 */
export const isOfKind = (path: string, kind: SweepKind): boolean => {
  const baseName = baseNameOf(path);
  if (kind === 'comment' && isIgnoreFile(baseName)) {
    return true;
  }
  return KindExtensions[kind].has(extensionOf(baseName));
};

/**
 * Resolves the reason a path is excluded by its name or location, or null where it is not.
 */
export const pathExclusionOf = (path: string, prefixes: readonly string[]): null | string => {
  const baseName = baseNameOf(path);
  if (path.includes(LocalMarker)) {
    return 'path holds .local.';
  }
  const prefix = prefixes.find(candidate => isUnderPrefix(path, candidate));
  if (prefix !== undefined) {
    return `excluded prefix ${prefix}`;
  }
  if (ExcludedBaseNames.has(baseName)) {
    return 'lockfile';
  }
  if (ExcludedNameMarkers.some(marker => baseName.includes(marker))) {
    return 'generated or vendored by name';
  }
  if (path.split('/').some(segment => ExcludedPathSegments.has(segment))) {
    return 'excluded folder';
  }
  return null;
};

/**
 * Resolves the reason a file is excluded by its header, or null where it is not generated.
 */
export const headExclusionOf = (head: string): null | string => {
  const generated = GeneratedHeaderPattern.exec(head) ?? DoNotEditPattern.exec(head);
  return generated === null ? null : `generated header: ${generated[0]}`;
};
