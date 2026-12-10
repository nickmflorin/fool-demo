import { fenceLineKindsOf, OutsideFenceByLineKind } from './fences.mts';

/**
 * Lists the offsets the blocks of a markdown page start at: the page's start, and each line that
 * follows a blank line outside a fenced code block.
 */
export const markdownBlockStartsOf = (text: string): number[] => {
  const starts = [0];
  const kinds = fenceLineKindsOf(text);
  let offset = 0;
  let isAfterBlank = false;
  for (const [index, line] of text.split('\n').entries()) {
    if (isAfterBlank && line.trim() !== '') {
      starts.push(offset);
    }
    const kind = kinds.at(index);
    isAfterBlank = kind !== undefined && OutsideFenceByLineKind[kind] && line.trim() === '';
    offset += line.length + 1;
  }
  return starts;
};
