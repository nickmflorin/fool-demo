import type { ScriptTexts } from '../edit-kinds.mts';

import { isMarkdownPath } from '../../config/extensions.mts';

import {
  BareFenceLine,
  BlockBoundary,
  DelimiterDashes,
  DelimiterRow,
  EdgeBreak,
  FencedBlock,
  FencedCode,
  FenceLine,
  FrontMatter,
  ListItemLead,
  NonSpace,
  TableCellEdge,
  TabStop,
  TrailingIndent,
  Whitespace,
} from './constants.mts';

/**
 * Strips from each line of a fenced block as much indentation as its opening line carries.
 *
 * Prettier re-indents a fence nested in a list together with its contents.
 */
const fenceLayoutOf = (fence: string): string =>
  fence.replaceAll(new RegExp(String.raw`^[ \t]{0,${fence.search(NonSpace)}}`, 'gm'), '');

/**
 * Drops the padding around a Markdown table row's cells, and cuts each run of dashes in a
 * delimiter row to one.
 *
 * Prettier re-pads a table's cells and the dashes of its delimiter row, while the colons of a
 * delimiter row set each column's alignment and so are kept.
 */
const tableRowLayoutOf = (row: string): string => {
  const cells = row.replaceAll(TableCellEdge, '|');
  return DelimiterRow.test(cells) ? cells.replaceAll(DelimiterDashes, '-') : cells;
};

const foldedLayoutOf = (block: string): string => {
  const folded = block.replaceAll(Whitespace, ' ').trim();
  return folded.startsWith('|') ? tableRowLayoutOf(folded) : folded;
};

/**
 * Measures the column a line's indentation reaches.
 *
 * CommonMark measures indentation in columns rather than characters, so a tab and the spaces that
 * reach the same tab stop indent a line alike.
 */
const columnOf = (lead: string): number =>
  Array.from(lead).reduce(
    (column, character) => column + (character === '\t' ? TabStop - (column % TabStop) : 1),
    0,
  );

const proseBlocksOf = (prose: string): string[] =>
  prose.split(BlockBoundary).filter(block => NonSpace.test(block));

/**
 * Pairs each Markdown block's layout with its nesting depth rather than its indentation, telling a
 * nested list item from indented code, and with the line breaks before it, counted only for
 * indented code that follows indented code.
 *
 * Indentation sets a list item's nesting in Markdown, and the same nesting holds at different
 * columns, so re-indenting a nested item from two spaces to four leaves its layout unchanged. A
 * deeper indent short of the parent's content column is no nesting.
 *
 * CommonMark reads a list marker four or more columns past its container's content as indented
 * code rather than a list item. The whitespace of indented code is content, the blank lines between
 * two of its lines included.
 */
const nestedLayoutsOf = (
  body: string,
  blocks: readonly string[],
): [depth: number, layout: string, breaks: number][] => {
  let columns: number[] = [];
  let itemColumns: number[] = [];
  let isAfterCode = false;
  let end = 0;
  return blocks.map(block => {
    const start = body.indexOf(block, end);
    const gap = body.slice(end, start);
    end = start + block.length;
    const lead = block.slice(0, block.search(NonSpace));
    const column = columnOf(lead.slice(lead.search(TrailingIndent)));
    const openItems = itemColumns.filter(itemColumn => itemColumn <= column);
    const itemLead =
      column < (openItems.at(-1) ?? 0) + TabStop ? ListItemLead.exec(block)?.[0] : undefined;
    const ancestors = columns.filter(ancestor => ancestor <= column);
    columns = [...ancestors, itemLead === undefined ? column + 1 : columnOf(itemLead)];
    itemColumns = itemLead === undefined ? openItems : [...openItems, columnOf(itemLead)];
    const isFence = FencedCode.test(block);
    const isCode = !isFence && itemLead === undefined && column >= TabStop;
    const followsCode = isAfterCode;
    isAfterCode = isCode;
    if (isFence) {
      return [ancestors.length, fenceLayoutOf(block), 0];
    }
    if (isCode) {
      return [ancestors.length, block.trimEnd(), followsCode ? gap.split('\n').length - 1 : 0];
    }
    return [ancestors.length, foldedLayoutOf(block), 0];
  });
};

/**
 * Classifies the whitespace at one end of a Markdown text by the break it makes.
 *
 * An Edit's fragment meets the surrounding text at each end, so a change in that whitespace can
 * join two blocks, as `\n## Next` becoming `## Next` joins a heading onto the line before it.
 */
const edgeBreakOf = (edge: string): EdgeBreak => {
  if (edge === '') {
    return EdgeBreak.None;
  }
  const { length } = edge.split('\n');
  if (length === 1) {
    return EdgeBreak.Space;
  }
  return length === 2 ? EdgeBreak.Line : EdgeBreak.Blank;
};

export const markdownLayoutOf = (text: string): string | undefined => {
  const frontMatter = FrontMatter.exec(text)?.[0] ?? '';
  const body = text.slice(frontMatter.length);
  const blocks: string[] = [];
  let from = 0;
  for (const fence of body.matchAll(FencedBlock)) {
    const prose = body.slice(from, fence.index);
    if (FencedCode.test(prose)) {
      return undefined;
    }
    blocks.push(...proseBlocksOf(prose), fence[0]);
    from = fence.index + fence[0].length;
  }
  const tail = body.slice(from);
  if (FencedCode.test(tail)) {
    return undefined;
  }
  return JSON.stringify([
    frontMatter,
    edgeBreakOf(body.slice(0, body.length - body.trimStart().length)),
    ...nestedLayoutsOf(body, [...blocks, ...proseBlocksOf(tail)]),
    edgeBreakOf(body.slice(body.trimEnd().length)),
  ]);
};

export const isRewrapped = (path: string, { after, before }: ScriptTexts): boolean => {
  if (!isMarkdownPath(path)) {
    return false;
  }
  const layout = markdownLayoutOf(before);
  return layout !== undefined && layout === markdownLayoutOf(after);
};

/**
 * Reports whether the first fence line of a Markdown fragment is a bare fence.
 *
 * An Edit's fragment can start inside a fenced block, so a bare first fence may close a block
 * rather than open one, which inverts how every later fence pairs.
 */
export const opensAtBareFence = (fragment: string): boolean =>
  BareFenceLine.test(FenceLine.exec(fragment)?.[0] ?? '');
