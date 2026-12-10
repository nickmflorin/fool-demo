import type { Result } from '@tooling/lib/errors';

import type { ReviewLead } from '../model.mts';
import type { CompositionFileText } from './types.mts';

import { CompositionFileError } from '../errors.mts';
import { ReviewLeadSchema } from '../model.mts';

/**
 * Parses the file a review's lead section is passed in into its {@link ReviewLead}.
 */
export class ReviewLeadFile {
  readonly #lead: ReviewLead;

  private constructor(lead: ReviewLead) {
    this.#lead = lead;
  }

  public get lead(): ReviewLead {
    return this.#lead;
  }

  /**
   * Parses a lead file's text, failing with a {@link CompositionFileError} that names the file
   * where the text is no valid lead section.
   */
  public static of({
    path,
    text,
  }: CompositionFileText): Result<ReviewLeadFile, CompositionFileError> {
    const parsed = ReviewLeadSchema.safeParse({ body: text });
    return parsed.success
      ? { data: new ReviewLeadFile(parsed.data) }
      : {
          error: new CompositionFileError({
            cause: parsed.error,
            detail: parsed.error.message,
            path,
          }),
        };
  }
}
