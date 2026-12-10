import { field, stringField } from '@tooling/lib/claude-hooks';
import { FenceLineKind, fenceLineKindsOf } from '@tooling/lib/markdown';

const CheckboxMarker = /\[[ x]\]/g;

const isTickBetween = (before: string, after: string): boolean =>
  before !== after &&
  before.replaceAll(CheckboxMarker, '[ ]') === after.replaceAll(CheckboxMarker, '[ ]');

const isTickedEdit = (edit: unknown): boolean => {
  const before = stringField(edit, 'old_string');
  const after = stringField(edit, 'new_string');
  return before !== undefined && after !== undefined && isTickBetween(before, after);
};

/**
 * Reports whether an `Edit` or a `MultiEdit` changes checkbox markers and nothing else.
 */
export const isCheckboxTick = (input: unknown): boolean => {
  const edits = field(input, 'edits');
  return Array.isArray(edits) ? edits.length > 0 && edits.every(isTickedEdit) : isTickedEdit(input);
};

const ChecklistItemOpener = /^ *[-*+] \[[ x]\] \S/;

const ContinuationBreak = /^(?:[-*+] |\d+[.)] |#|```|~~~|[│├└|><])/;

const TrailingNewline = /\r?\n$/;

const LineBreak = /\r?\n/;

const ItemMarkerWidth = '- [ ] '.length;

const IndentedCodeDepth = 4;

const itemIndentOf = (text: string): number | undefined => {
  if (!ChecklistItemOpener.test(text)) {
    return undefined;
  }
  const indent = text.length - text.trimStart().length;
  const codeIndent = indent + ItemMarkerWidth + IndentedCodeDepth;

  const continues = (line: string): boolean => {
    const content = line.trimStart();
    const depth = line.length - content.length;
    return (
      content !== '' && depth > indent && depth < codeIndent && !ContinuationBreak.test(content)
    );
  };
  return text.replace(TrailingNewline, '').split(LineBreak).slice(1).every(continues)
    ? indent
    : undefined;
};

const startsLineAt = (text: string, offset: number): boolean =>
  offset === 0 || text.charAt(offset - 1) === '\n';

const endsLineAt = (text: string, end: number): boolean =>
  text.charAt(end - 1) === '\n' || ['', '\n', '\r'].includes(text.charAt(end));

const isOutsideFenceAt = (text: string, offset: number): boolean => {
  const kind = fenceLineKindsOf(text).at(text.slice(0, offset).split('\n').length - 1);
  return kind === FenceLineKind.None || kind === FenceLineKind.Opening;
};

const isItemRewriteIn = (fileText: string, edit: unknown): boolean => {
  const before = stringField(edit, 'old_string');
  const after = stringField(edit, 'new_string');
  if (
    before === undefined ||
    after === undefined ||
    before === after ||
    field(edit, 'replace_all') === true
  ) {
    return false;
  }
  const offset = fileText.indexOf(before);
  const indent = itemIndentOf(before);
  return (
    offset !== -1 &&
    startsLineAt(fileText, offset) &&
    endsLineAt(fileText, offset + before.length) &&
    isOutsideFenceAt(fileText, offset) &&
    indent !== undefined &&
    itemIndentOf(after) === indent
  );
};

interface IsChecklistItemEditOptions {
  /**
   * The file's text before the edit, which places each original the edit replaces.
   */
  readonly fileText: string;
}

/**
 * Reports whether every edit of an `Edit` or a `MultiEdit` is confined to one checklist item,
 * ticked, cleared or reworded.
 *
 * An item is a list item opening with `[ ]` or `[x]` behind a `-`, `*` or `+` bullet, and the lines
 * continuing it, indented past the bullet and short of an indented code block, at the same depth
 * before and after the edit. A nested list item, a heading, a code fence, a table row, a quote, an
 * HTML block, a file-tree line or a blank line ends the item, so an edit carrying one is not
 * confined to it.
 */
export const isChecklistItemEdit = (
  input: unknown,
  { fileText }: IsChecklistItemEditOptions,
): boolean => {
  const edits = field(input, 'edits');
  return Array.isArray(edits)
    ? edits.length > 0 && edits.every(edit => isItemRewriteIn(fileText, edit))
    : isItemRewriteIn(fileText, input);
};
