import type { FileEdit } from '@tooling/lib/claude-hooks';
import { FileWrite } from '@tooling/lib/claude-hooks';
import type { TextSpan } from '@tooling/monorepo/markdown';

/**
 * Defines a document as an edit leaves it, with the spans its replacements occupy.
 */
export interface EditPlacement {
  /**
   * The spans of `text` the new text of each replacement occupies.
   */
  readonly spans: readonly TextSpan[];
  readonly text: string;
}

interface OccurrenceOptions {
  readonly isAll: boolean;
  readonly search: string;
}

const occurrencesIn = (text: string, { isAll, search }: OccurrenceOptions): TextSpan[] => {
  const spans: TextSpan[] = [];
  for (let at = text.indexOf(search); at !== -1; at = text.indexOf(search, at + search.length)) {
    spans.push({ end: at + search.length, start: at });
    if (!isAll) {
      break;
    }
  }
  return spans;
};

/**
 * Reports whether two spans of one text share a character.
 */
export const spansOverlap = (first: TextSpan, second: TextSpan): boolean =>
  first.start < second.end && second.start < first.end;

const placeReplacement = (placed: EditPlacement | null, edit: FileEdit): EditPlacement | null => {
  const search = edit.old_string ?? '';
  const replacement = edit.new_string ?? '';
  if (placed === null || search === '') {
    return null;
  }
  const replaced = occurrencesIn(placed.text, {
    isAll: edit.replace_all,
    search,
  });
  if (
    replaced.length === 0 ||
    placed.spans.some(span => replaced.some(old => spansOverlap(span, old)))
  ) {
    return null;
  }

  const shiftAt = (offset: number): number =>
    (replacement.length - search.length) * replaced.filter(old => old.start < offset).length;
  return {
    spans: [
      ...placed.spans.map(span => ({
        end: span.end + shiftAt(span.start),
        start: span.start + shiftAt(span.start),
      })),
      ...replaced.map(old => ({
        end: old.start + shiftAt(old.start) + replacement.length,
        start: old.start + shiftAt(old.start),
      })),
    ],
    text: replaced.reduceRight(
      (text, old) => `${text.slice(0, old.start)}${replacement}${text.slice(old.end)}`,
      placed.text,
    ),
  };
};

/**
 * Places an `Edit` or a `MultiEdit` in the file it changes, applying each replacement in order, or
 * returns null where one cannot be placed: its original is empty or not in the file, or it replaces
 * text an earlier replacement wrote.
 *
 * @param {unknown} input The payload's `tool_input`.
 * @param {string} before The file as it stands before the edit, empty where it does not exist.
 *
 * @returns {EditPlacement | null} The edited text and the spans the new text occupies, or null.
 */
export const editPlacementOf = (input: unknown, before: string): EditPlacement | null => {
  const { edits } = new FileWrite(input);
  return edits.length === 0
    ? null
    : edits.reduce<EditPlacement | null>(placeReplacement, { spans: [], text: before });
};
