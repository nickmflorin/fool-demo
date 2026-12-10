import type { FileEdit } from '@tooling/lib/claude-hooks';
import { FileWrite, stringField } from '@tooling/lib/claude-hooks';
import { fencedBlocks, hasFenceLine, isCodeLanguage } from '@tooling/lib/markdown';
import { isManifestFileName } from '@tooling/monorepo/config/monorepo';
import type { TextSpan } from '@tooling/monorepo/markdown';
import { isFilePath, repositoryPathsIn, treeRowOf } from '@tooling/monorepo/markdown';

import type { EditPlacement } from './edit-placement.mts';

const TreePrefix = /^[\s│├└─]*/;

const TreeGlyph = /[└│]/g;

const ListedPath = /^[\w$@.()[\]/-]+/;

interface ListingLine {
  readonly key: string;
  readonly token: string;
}

const listingLineOf = (line: string): ListingLine | null => {
  const row = treeRowOf(line.trimStart());
  const prefix = line.slice(
    0,
    line.length - (row === null ? line.replace(TreePrefix, '') : row.text).length,
  );
  const token = ListedPath.exec(line.slice(prefix.length))?.at(0) ?? '';
  return token.includes('/') || isFilePath(token)
    ? {
        key: `${prefix.replaceAll(TreeGlyph, glyph => (glyph === '└' ? '├' : ' '))}${token}`,
        token,
      }
    : null;
};

const isBlank = (line: string): boolean => line.trim() === '';

const isGlyphOnly = (line: string): boolean =>
  !isBlank(line) && line.replace(TreePrefix, '') === '';

const isListingBlock = (code: string): boolean => {
  const lines = code.split('\n');
  return (
    lines.some(line => listingLineOf(line) !== null) &&
    lines.every(line => isBlank(line) || isGlyphOnly(line) || listingLineOf(line) !== null)
  );
};

interface OpenRun extends TextSpan {
  readonly hasBranch: boolean;
}

const unfencedRunsOf = (
  document: string,
  { fenced }: { readonly fenced: readonly TextSpan[] },
): TextSpan[] => {
  const runs: TextSpan[] = [];
  const open: OpenRun[] = [];
  let start = 0;
  for (const line of [...document.split('\n'), '']) {
    const end = start + line.length;
    const isFenced = fenced.some(block => start <= block.end + 1 && end >= block.start - 1);
    if (isFenced || isBlank(line) || (!isGlyphOnly(line) && listingLineOf(line) === null)) {
      const closed = open.pop();
      if (closed?.hasBranch === true) {
        runs.push({ end: closed.end, start: closed.start });
      }
    } else {
      const previous = open.pop();
      open.push({
        end,
        hasBranch: previous?.hasBranch === true || treeRowOf(line.trimStart()) !== null,
        start: previous?.start ?? start,
      });
    }
    start = end + 1;
  }
  return runs;
};

const listingRegionsOf = (document: string): TextSpan[] => {
  const blocks = fencedBlocks(document);
  return [
    ...blocks.flatMap(({ code, end, start, tag }) =>
      !isCodeLanguage(tag) && isListingBlock(code) ? [{ end, start }] : [],
    ),
    ...unfencedRunsOf(document, { fenced: blocks }),
  ];
};

const holds = (region: TextSpan, span: TextSpan): boolean =>
  region.start - 1 <= span.start && span.end <= region.end + 1;

const isListingReplacement = ({
  new_string: replacement,
  old_string: original,
  replace_all: isAll,
}: FileEdit): boolean =>
  original !== undefined &&
  replacement !== undefined &&
  !isAll &&
  !hasFenceLine(original) &&
  !hasFenceLine(replacement);

const listingLinesIn = (text: string): ListingLine[] =>
  text.split('\n').flatMap(line => listingLineOf(line) ?? []);

const isManifest = (token: string): boolean =>
  isManifestFileName(token.slice(token.lastIndexOf('/') + 1));

/**
 * Defines what an edit to a design document's file listing changes.
 */
export interface FileListingEdit {
  /**
   * Whether the edit adds or changes an entry, as against editing an entry's note alone.
   */
  readonly isEntryChanged: boolean;
  /**
   * The paths the edit introduces.
   */
  readonly paths: readonly string[];
}

interface FileListingEditOptions {
  readonly fileText: string;
  readonly placement: EditPlacement | null;
}

/**
 * Reads what an edit to a design document changes in a file listing, or returns null where the edit
 * changes more than a listing or adds a manifest to one, a manifest whose entry matches an existing
 * line included.
 */
export const fileListingEditOf = (
  input: unknown,
  { fileText, placement }: FileListingEditOptions,
): FileListingEdit | null => {
  if (stringField(input, 'content') !== undefined) {
    return null;
  }
  const { edits } = new FileWrite(input);
  if (edits.length === 0 || !edits.every(isListingReplacement)) {
    return null;
  }
  if (placement === null) {
    return null;
  }
  const regions = listingRegionsOf(placement.text);
  if (!placement.spans.every(span => regions.some(region => holds(region, span)))) {
    return null;
  }
  const priorTexts = listingRegionsOf(fileText).map(({ end, start }) => fileText.slice(start, end));
  const touchedTexts = regions.flatMap(region =>
    placement.spans.some(span => holds(region, span))
      ? [placement.text.slice(region.start, region.end)]
      : [],
  );
  const priorPaths = new Set(priorTexts.flatMap(repositoryPathsIn));
  const paths = [...new Set(touchedTexts.flatMap(repositoryPathsIn))].filter(
    path => !priorPaths.has(path),
  );
  const priorKeys = new Set(priorTexts.flatMap(listingLinesIn).map(line => line.key));
  const addedLines = touchedTexts.flatMap(listingLinesIn).filter(line => !priorKeys.has(line.key));
  if (paths.some(isManifest) || addedLines.some(line => isManifest(line.token))) {
    return null;
  }
  return { isEntryChanged: addedLines.length > 0 || paths.length > 0, paths };
};
