import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';

import type { CompositionFileText, ReviewPart, ReviewPartFileData } from './types.mts';
import type { z } from 'zod';

import { PartStatus } from '../../../../../config/pull-requests/composition.mts';
import { CompositionFileError } from '../errors.mts';
import { FeedbackDraft } from '../feedback-draft.mts';
import { FeedbackItem } from '../feedback-item.mts';

import { PartDraftsSchema, PartItemsSchema } from './constants.mts';

/**
 * Parses the file a review part is passed in into its feedback drafts or items, and checks it
 * against the status the part ended with.
 */
export class ReviewPartFile<Item> {
  readonly #data: ReviewPartFileData<Item>;

  private constructor(data: ReviewPartFileData<Item>) {
    this.#data = data;
  }

  public get items(): readonly Item[] {
    return this.#data.items;
  }

  static #entriesOf<Entry>(
    { path, text }: CompositionFileText,
    schema: z.ZodType<Entry[], z.ZodTypeDef, unknown>,
  ): Result<Entry[], CompositionFileError> {
    const json = parseJson(text);
    if (json.error !== undefined) {
      return {
        error: new CompositionFileError({ cause: json.error, detail: json.error.message, path }),
      };
    }
    const parsed = schema.safeParse(json.data);
    return parsed.success
      ? { data: parsed.data }
      : {
          error: new CompositionFileError({
            cause: parsed.error,
            detail: parsed.error.message,
            path,
          }),
        };
  }

  /**
   * Parses a part's file of feedback drafts, failing with a {@link CompositionFileError} that names
   * the file where its text is no valid JSON list of drafts.
   */
  public static ofDrafts(
    file: CompositionFileText,
  ): Result<ReviewPartFile<FeedbackDraft>, CompositionFileError> {
    const records = ReviewPartFile.#entriesOf(file, PartDraftsSchema);
    return records.error === undefined
      ? {
          data: new ReviewPartFile({
            items: records.data.map(record => FeedbackDraft.of(record)),
            path: file.path,
          }),
        }
      : { error: records.error };
  }

  /**
   * Parses a part's file of feedback items, failing with a {@link CompositionFileError} that names
   * the file where its text is no valid JSON list of items.
   */
  public static ofItems(
    file: CompositionFileText,
  ): Result<ReviewPartFile<FeedbackItem>, CompositionFileError> {
    const records = ReviewPartFile.#entriesOf(file, PartItemsSchema);
    return records.error === undefined
      ? {
          data: new ReviewPartFile({
            items: records.data.map(record => FeedbackItem.of(record)),
            path: file.path,
          }),
        }
      : { error: records.error };
  }

  /**
   * Builds the part the file stands for under the status the part ended with, failing with a
   * {@link CompositionFileError} where the file holds items under any status but returned.
   */
  public partWith(status: PartStatus): Result<ReviewPart<Item>, CompositionFileError> {
    switch (status) {
      case PartStatus.Failed:
      case PartStatus.Pending:
      case PartStatus.TurnedOff:
        return this.#data.items.length > 0
          ? {
              error: new CompositionFileError({
                detail: `it holds ${this.#data.items.length} items; a ${status} part holds none.`,
                path: this.#data.path,
              }),
            }
          : { data: { status } };
      case PartStatus.Returned:
        return { data: { items: this.#data.items, status } };
    }
  }
}
