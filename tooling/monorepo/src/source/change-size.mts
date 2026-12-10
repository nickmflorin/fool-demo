import { field, stringField } from '@tooling/lib/claude-hooks';

/**
 * Defines how much text a change replaced, in changed lines and in changed characters.
 */
export interface ChangeSize {
  readonly characters: number;
  readonly lines: number;
}

interface Replacement {
  readonly added: ArrayLike<string>;
  readonly removed: ArrayLike<string>;
}

const changedCountOf = ({ added, removed }: Replacement): number => {
  const shorter = Math.min(added.length, removed.length);
  let prefix = 0;
  while (prefix < shorter && added[prefix] === removed[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < shorter - prefix &&
    added[added.length - 1 - suffix] === removed[removed.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  return Math.max(added.length, removed.length) - prefix - suffix;
};

const occurrencesOf = (removed: string, before: string): number =>
  removed === '' ? 1 : Math.max(1, before.split(removed).length - 1);

const sizeOfEdit = (edit: unknown, before: string): ChangeSize => {
  const added = stringField(edit, 'new_string') ?? '';
  const removed = stringField(edit, 'old_string') ?? '';
  const occurrences = field(edit, 'replace_all') === true ? occurrencesOf(removed, before) : 1;
  return {
    characters: occurrences * changedCountOf({ added, removed }),
    lines: occurrences * changedCountOf({ added: added.split('\n'), removed: removed.split('\n') }),
  };
};

/**
 * Measures the text an `Edit` or a `MultiEdit` changed, as the lines and the characters left once
 * the text a replacement shares with the one it replaces is set aside.
 *
 * An edit with `replace_all` counts once for each occurrence of its old text in the file. A
 * `Write`, a created file and a file whose earlier text is unknown have no size, which is `null`.
 *
 * @param {unknown} input The `tool_input` of the write.
 * @param {string | undefined} before The file's text before the write, where it had one.
 *
 * @returns {ChangeSize | null} The size of the change, or `null` where it has none.
 */
export const changeSizeOf = (input: unknown, before: string | undefined): ChangeSize | null => {
  if (before === undefined || stringField(input, 'content') !== undefined) {
    return null;
  }
  const edits = field(input, 'edits');
  const each: unknown[] = Array.isArray(edits) ? edits : [input];
  return each
    .map(edit => sizeOfEdit(edit, before))
    .reduce<ChangeSize>(
      (total, size) => ({
        characters: total.characters + size.characters,
        lines: total.lines + size.lines,
      }),
      { characters: 0, lines: 0 },
    );
};
