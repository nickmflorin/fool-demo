import { field, stringField } from '@tooling/lib/claude-hooks';

import type { ScriptTexts } from '../edit-kinds.mts';

import { isMarkdownPath } from '../../config/extensions.mts';

import { isRewrapped, opensAtBareFence } from './markdown.mts';
import { isLayoutFree } from './script.mts';

/**
 * Reports whether two texts of one path differ, and differ in layout alone.
 *
 * Layout depends on the path's language:
 *
 * 1. **A script or a JSON file**: whitespace, line wrapping, trailing commas, the quote style of
 *    string literals, the split of a string literal into pieces joined by `+` (or the join of
 *    such pieces) where the value is unchanged, and the wrapping of a comment's prose before its
 *    first `@example` tag. Whether a line comment sits after code or on a line of its own is not
 *    layout, and a script whose comments a text scan places apart from the parser, as where a
 *    regular expression holds `//` or `/*`, never changes in layout alone. A script's parsed code
 *    tokens must also match, apart from string literals, commas, a `+` joining two literals and
 *    JSX whitespace holding a line break.
 * 2. **Markdown**: the wrapping of prose, the padding of list markers and table cells, the dash
 *    count of a table's delimiter row, the number of blank lines between blocks, the indentation
 *    of a fenced block, and the indentation of a block whose nesting depth is unchanged. Front
 *    matter and lines indented as code are compared as written, and so is whether each end of the
 *    text is a space, a line break or a blank line. A break after a heading, a divider or a hard
 *    break, or beside a line opening a quote, a link reference definition or HTML, is kept.
 * 3. **Any other language**: nothing, so no change is in layout alone.
 */
export const isLayoutOnlyChange = (path: string, texts: ScriptTexts): boolean =>
  texts.before !== texts.after && (isLayoutFree(path, texts) || isRewrapped(path, texts));

const isLayoutEdit = (edit: unknown, path: string): boolean => {
  const before = stringField(edit, 'old_string');
  const after = stringField(edit, 'new_string');
  if (before === undefined || after === undefined) {
    return false;
  }
  if (isMarkdownPath(path) && [before, after].some(opensAtBareFence)) {
    return false;
  }
  return isLayoutOnlyChange(path, { after, before });
};

/**
 * Reports whether an `Edit` or a `MultiEdit` makes at least one replacement, and each replacement
 * it makes changes layout alone, as {@link isLayoutOnlyChange} judges it, with no Markdown
 * replacement whose first fence line, on either side, is bare.
 */
export const isLayoutOnlyEdit = (input: unknown): boolean => {
  const path = stringField(input, 'file_path') ?? '';
  const edits = field(input, 'edits');
  return Array.isArray(edits)
    ? edits.length > 0 && edits.every(edit => isLayoutEdit(edit, path))
    : isLayoutEdit(input, path);
};
