import type { FileLang } from './types.mts';

import {
  baseNameOf,
  extensionOf,
  FixedExclusions,
  headExclusionOf,
  isIgnoreFile,
  isOfKind,
  pathExclusionOf,
} from '../scope/exclusions.mts';

export { HeadByteCount } from '../scope/exclusions.mts';

/**
 * Defines the path prefix of the folder holding the repository's dated engineering documents.
 */
export const JournalPrefix = 'docs/engineering-journal/';

interface ExclusionInput {
  readonly head: string;
  readonly path: string;
}

/**
 * Resolves the reason a path or its head excludes the file, or null when nothing does.
 */
export const exclusionOf = ({ head, path }: ExclusionInput): null | string =>
  pathExclusionOf(path, FixedExclusions) ?? headExclusionOf(head);

/**
 * Judges whether the reflow handles the file at the path, by its type and by every exclusion a path
 * alone can decide.
 */
export const isInScope = (path: string): boolean =>
  isOfKind(path, 'comment') && pathExclusionOf(path, FixedExclusions) === null;

/**
 * Resolves the comment language of the file at the path, or null where the reflow has no handler.
 */
export const langOf = (path: string): FileLang | null => {
  const baseName = baseNameOf(path);
  if (isIgnoreFile(baseName)) {
    return 'ignore';
  }
  const extension = extensionOf(baseName);
  switch (extension) {
    case 'cjs':
    case 'css':
    case 'cts':
    case 'js':
    case 'json5':
    case 'jsonc':
    case 'jsx':
    case 'md':
    case 'mjs':
    case 'mts':
    case 'toml':
    case 'ts':
    case 'tsx':
      return extension;
    case 'scss':
      return 'css';
    case 'yaml':
    case 'yml':
      return 'yaml';
    default:
      return null;
  }
};
