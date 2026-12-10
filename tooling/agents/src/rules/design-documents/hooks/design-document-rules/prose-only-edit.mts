import { field, stringField } from '@tooling/lib/claude-hooks';
import { fencedBlocks, isFenceLine } from '@tooling/lib/markdown';
import type { TextSpan } from '@tooling/monorepo/markdown';
import { fileTreesOf, treeRowOf } from '@tooling/monorepo/markdown';

import { editPlacementOf, spansOverlap } from './edit-placement.mts';

const TableRow = /^[ \t]*\|/;

const TreeIndentGlyph = '│';

const DelimiterRow = /^[ \t|:-]+$/;

const DelimiterCell = /^:?-+:?$/;

interface DocumentLine extends TextSpan {
  readonly text: string;
}

const isStructureLine = (line: string): boolean =>
  isFenceLine(line) ||
  TableRow.test(line) ||
  line.includes(TreeIndentGlyph) ||
  treeRowOf(line.trimStart()) !== null;

const isDelimiterRow = (line: string): boolean => {
  const cells = line
    .split('|')
    .map(cell => cell.trim())
    .filter(cell => cell !== '');
  return (
    line.includes('|') &&
    DelimiterRow.test(line) &&
    cells.length > 0 &&
    cells.every(cell => DelimiterCell.test(cell))
  );
};

const linesOf = (document: string): DocumentLine[] => {
  let start = 0;
  return document.split('\n').map(text => {
    const line = { end: start + text.length, start, text };
    start = line.end + 1;
    return line;
  });
};

const tableLinesOf = (lines: readonly DocumentLine[]): DocumentLine[] => {
  const blocks: DocumentLine[][] = [[]];
  for (const line of lines) {
    if (line.text.trim() === '') {
      blocks.push([]);
    } else {
      blocks.at(-1)?.push(line);
    }
  }
  return blocks
    .filter(block => block.some(line => isDelimiterRow(line.text)))
    .flatMap(block => block.filter(line => line.text.includes('|')));
};

const carriesStructure = (fragment: string): boolean => {
  const lines = linesOf(fragment);
  return (
    lines.some(line => isStructureLine(line.text)) ||
    tableLinesOf(lines).length > 0 ||
    fileTreesOf(fragment).length > 0
  );
};

const structureLineSpansOf = (document: string): TextSpan[] => {
  const lines = linesOf(document);
  return [...lines.filter(line => isStructureLine(line.text)), ...tableLinesOf(lines)].map(
    ({ end, start }) => ({ end, start }),
  );
};

const structureSpansOf = (document: string): TextSpan[] => [
  ...structureLineSpansOf(document),
  ...fencedBlocks(document).map(({ end, start }) => ({ end, start })),
  ...fileTreesOf(document).map(({ end, start }) => ({ end, start })),
];

const touches = (span: TextSpan, structure: TextSpan): boolean =>
  span.start === span.end
    ? structure.start <= span.start && span.start <= structure.end
    : spansOverlap(span, structure);

const isProseReplacement = (edit: unknown): boolean => {
  const before = stringField(edit, 'old_string');
  const after = stringField(edit, 'new_string');
  return (
    before !== undefined &&
    after !== undefined &&
    field(edit, 'replace_all') !== true &&
    !carriesStructure(before) &&
    !carriesStructure(after)
  );
};

interface IsProseOnlyEditOptions {
  readonly fileText: string;
}

/**
 * Reports whether every edit of an `Edit` or a `MultiEdit` changes prose alone, outside every
 * fenced block, file tree and table of the document.
 */
export const isProseOnlyEdit = (input: unknown, { fileText }: IsProseOnlyEditOptions): boolean => {
  if (stringField(input, 'content') !== undefined) {
    return false;
  }
  const edits = field(input, 'edits');
  const each: unknown[] = Array.isArray(edits) ? edits : [input];
  if (each.length === 0 || !each.every(isProseReplacement)) {
    return false;
  }
  const placement = editPlacementOf(input, fileText);
  if (placement === null) {
    return false;
  }
  const structures = structureSpansOf(placement.text);
  return !placement.spans.some(span => structures.some(structure => touches(span, structure)));
};
