import type { DuplicatePointerOptions, RewrittenDuplicate } from './types.mts';

import {
  DuplicatePostKind,
  DuplicatePostPointer,
} from '../../../../config/pull-requests/duplicate-posts.mts';
import { Lazy } from '../../../base/lazy.mts';

/**
 * Builds the pointer a rewritten duplicate holds in place of its text, and the link to the copy
 * kept that the pointer names.
 */
export class DuplicatePointer {
  readonly #options: DuplicatePointerOptions;
  readonly #link = new Lazy(
    (): string =>
      `https://github.com/${this.#options.owner}/${this.#options.repo}` +
      `/pull/${this.#options.pullRequest}${DuplicatePointer.#fragmentOf(this.#options.finding)}`,
  );

  private constructor(options: DuplicatePointerOptions) {
    this.#options = options;
  }

  public get link(): string {
    return this.#link.value;
  }

  public get text(): string {
    return `${DuplicatePostPointer.Prefix}${this.link}${DuplicatePostPointer.Suffix}`;
  }

  static #fragmentOf(finding: RewrittenDuplicate): string {
    switch (finding.kind) {
      case DuplicatePostKind.InlineComment:
      case DuplicatePostKind.Reply:
        return `#discussion_r${finding.kept.commentId}`;
      case DuplicatePostKind.Review:
        return `#pullrequestreview-${finding.kept.reviewId}`;
    }
  }

  public static isPointer(body: string): boolean {
    const firstLine = body.split('\n', 1).join('');
    return (
      firstLine.startsWith(DuplicatePostPointer.Prefix) &&
      firstLine.endsWith(DuplicatePostPointer.Suffix)
    );
  }

  public static of(options: DuplicatePointerOptions): DuplicatePointer {
    return new DuplicatePointer(options);
  }
}
