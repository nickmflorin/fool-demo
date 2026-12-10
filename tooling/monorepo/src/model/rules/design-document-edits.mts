import type { FileEdit } from '@tooling/lib/claude-hooks';
import { FileWrite } from '@tooling/lib/claude-hooks';
import { fencedBlocks, hasFenceLine } from '@tooling/lib/markdown';
import { escapeRegExp } from '@tooling/lib/regexp';

import { isManifestFileName } from '../../config/monorepo.mts';
import {
  fileTreeEntriesOf,
  fileTreeEntryOf,
  mentionsPackage,
  pathMentionsOf,
} from '../../markdown/index.mts';

interface TextRange {
  readonly end: number;
  readonly start: number;
}

const addsStructureToken = (
  original: string,
  { replacement }: { readonly replacement: string },
): boolean => {
  const replaced = pathMentionsOf(original);
  return [...pathMentionsOf(replacement)].some(token => !replaced.has(token));
};

interface AddedEntry {
  readonly line: string;
  readonly name: string;
}

const entryKeysOf = (text: string): Set<string> =>
  new Set(fileTreeEntriesOf(text).map(entry => entry.key));

const introducesPackage = ({ line, name }: AddedEntry): boolean =>
  isManifestFileName(name) || mentionsPackage(line);

const carriesFence = (
  original: string,
  { replacement }: { readonly replacement: string },
): boolean => hasFenceLine(original) || hasFenceLine(replacement);

const occurrencesIn = (fileText: string, { search }: { readonly search: string }): TextRange[] =>
  search === ''
    ? []
    : [...fileText.matchAll(new RegExp(escapeRegExp(search), 'g'))].map(match => ({
        end: match.index + search.length,
        start: match.index,
      }));

interface ReplacementOptions {
  readonly blocks: readonly TextRange[];
  readonly fileText: string;
}

const isReplacedOutsideBlocks = (
  search: string,
  { blocks, fileText }: ReplacementOptions,
): boolean => {
  const occurrences = occurrencesIn(fileText, { search });
  return (
    occurrences.length > 0 &&
    occurrences.every(range =>
      blocks.every(block => range.end <= block.start || block.end <= range.start),
    )
  );
};

/**
 * Defines how far an edit to a design document is held, as {@link designEditKindOf} classifies it.
 */
export const DesignEditKind = Object.freeze({
  Full: 'full',
  Prose: 'prose',
  TreeAddition: 'tree-addition',
} as const);

export type DesignEditKind = (typeof DesignEditKind)[keyof typeof DesignEditKind];

const editKindOf = (edit: FileEdit, options: ReplacementOptions): DesignEditKind => {
  const original = edit.old_string;
  const replacement = edit.new_string ?? '';
  if (
    original === undefined ||
    carriesFence(original, { replacement }) ||
    !isReplacedOutsideBlocks(original, options)
  ) {
    return DesignEditKind.Full;
  }
  const replacementLines = replacement.split('\n');
  const originalKeys = entryKeysOf(original);
  const replacementKeys = entryKeysOf(replacement);
  const addedEntries = replacementLines.flatMap((line): AddedEntry[] => {
    const entry = fileTreeEntryOf(line);
    return entry === null || originalKeys.has(entry.key) ? [] : [{ line, name: entry.name }];
  });
  const addedLines = new Set(addedEntries.map(entry => entry.line));
  if (
    [...originalKeys].some(key => !replacementKeys.has(key)) ||
    addedEntries.some(introducesPackage) ||
    addsStructureToken(original, {
      replacement: replacementLines.filter(line => !addedLines.has(line)).join('\n'),
    })
  ) {
    return DesignEditKind.Full;
  }
  return addedEntries.length === 0 ? DesignEditKind.Prose : DesignEditKind.TreeAddition;
};

/**
 * Defines the design document's text before the edit, which {@link designEditKindOf} places the
 * edit in, or undefined where the file does not exist yet.
 */
export interface DesignEditOptions {
  readonly fileText: string | undefined;
}

/**
 * Classifies an edit to an existing design document by how far it is held:
 *
 * 1. **Prose**: it changes only prose or a table outside every fenced block, and adds no file,
 *    path, package, dependency or fence.
 * 2. **A tree addition**: it adds entries to a file tree outside a fenced block, and changes no
 *    existing entry and introduces no package.
 * 3. **Full**: anything else, a whole-document write or an edit to a file that does not exist yet
 *    included.
 *
 * The test for added structure over-matches on purpose, so a doubtful hunk keeps the full hold.
 */
export const designEditKindOf = (
  input: unknown,
  { fileText }: DesignEditOptions,
): DesignEditKind => {
  const write = new FileWrite(input);
  if (fileText === undefined || write.isWholeFile) {
    return DesignEditKind.Full;
  }
  const { edits } = write;
  const blocks = fencedBlocks(fileText);
  const kinds = new Set(edits.map(edit => editKindOf(edit, { blocks, fileText })));
  if (edits.length === 0 || kinds.has(DesignEditKind.Full)) {
    return DesignEditKind.Full;
  }
  return kinds.has(DesignEditKind.TreeAddition)
    ? DesignEditKind.TreeAddition
    : DesignEditKind.Prose;
};
