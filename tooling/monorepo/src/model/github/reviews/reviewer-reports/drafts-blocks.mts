import { z } from 'zod';
import type { Result } from '@tooling/lib/errors';
import { fencedBlocks, headingAnchorsOf } from '@tooling/lib/markdown';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  DraftsBlock,
  DraftsBlockParts,
  DraftsBlockQuery,
  DraftsBlockReading,
  DraftsBlockSelection,
  DraftsBlockSource,
  IDraftsBlocks,
} from './types.mts';
import type { ReaderDraftsRole } from '../../../../config/pull-requests/reader-drafts.mts';

import {
  ReaderDraftsBlockTag,
  ReaderDraftsHeadingLevel,
  ReaderDraftsHeadingText,
  ReaderDraftsPullRequestHeadingMark,
  ReaderDraftsPullRequestHeadingPattern,
  ReaderDraftsRoles,
  ReviewerLaunchPullRequestsSeparator,
} from '../../../../config/pull-requests/reader-drafts.mts';
import { Lazy } from '../../../base/lazy.mts';

import { DraftsBlockNoParts, ReaderDraftsHeading } from './constants.mts';
import { ReaderDraftsProblemKind } from './types.mts';

/**
 * Reads the drafts blocks a review reader's or a feedback triager's report holds, each under the
 * plain drafts heading or under the drafts heading of one pull request.
 */
export class DraftsBlocks implements IDraftsBlocks {
  readonly #message: string;
  readonly #blocks = new Lazy((): readonly DraftsBlock[] => {
    const headings = headingAnchorsOf(this.#message);
    return fencedBlocks(this.#message).flatMap(({ code, start, tag }): readonly DraftsBlock[] => {
      if (tag !== ReaderDraftsBlockTag) {
        return [];
      }
      const line = this.#message.slice(0, start).split('\n').length - 1;
      const heading = headings.findLast(
        anchor => anchor.level <= ReaderDraftsHeadingLevel && anchor.line < line,
      );
      if (heading?.level !== ReaderDraftsHeadingLevel) {
        return [];
      }
      if (heading.text === ReaderDraftsHeadingText) {
        return [{ code, pullRequest: null }];
      }
      const digits = ReaderDraftsPullRequestHeadingPattern.exec(heading.text)?.at(1);
      return digits === undefined ? [] : [{ code, pullRequest: Number(digits) }];
    });
  });

  private constructor(message: string) {
    this.#message = message;
  }

  static #partsOf({
    code,
    role,
  }: DraftsBlockSource): Result<DraftsBlockParts, SyntaxError | z.ZodError> {
    const json = parseJson(code);
    if (json.error !== undefined) {
      return json;
    }
    const parsed = DraftsBlocks.#schemaOf(role).safeParse(json.data);
    return parsed.success
      ? { data: { ...DraftsBlockNoParts, ...parsed.data } }
      : { error: parsed.error };
  }

  static #readingOf({ blocks, role }: DraftsBlockSelection): DraftsBlockReading {
    const block = blocks.at(0);
    if (block === undefined) {
      return { problem: { kind: ReaderDraftsProblemKind.MissingBlock } };
    }
    if (blocks.length > 1) {
      return { problem: { count: blocks.length, kind: ReaderDraftsProblemKind.ExtraBlocks } };
    }
    const parts = DraftsBlocks.#partsOf({ code: block.code, role });
    if (parts.error !== undefined) {
      return {
        problem: { detail: parts.error.message, kind: ReaderDraftsProblemKind.InvalidBlock },
      };
    }
    return { parts: parts.data };
  }

  static #schemaOf(role: ReaderDraftsRole) {
    return z.object(
      Object.fromEntries(
        ReaderDraftsRoles[role].parts.toSorted().map(part => [part, z.array(z.unknown())] as const),
      ),
    );
  }

  static #severalDetailOf(served: readonly number[]): string {
    const numbers = served
      .map(pullRequest => `#${pullRequest}`)
      .join(ReviewerLaunchPullRequestsSeparator);
    return [
      `it reviews pull requests ${numbers},`,
      'so each of its blocks is headed',
      `${ReaderDraftsHeading}${ReaderDraftsPullRequestHeadingMark}<number>`,
    ].join(' ');
  }

  public static of(message: string): DraftsBlocks {
    return new DraftsBlocks(message);
  }

  public readableFor(role: ReaderDraftsRole): readonly DraftsBlockParts[] {
    return this.#blocks.value.flatMap(({ code, pullRequest }) => {
      if (pullRequest !== null) {
        return [];
      }
      const parts = DraftsBlocks.#partsOf({ code, role });
      return parts.error === undefined ? [parts.data] : [];
    });
  }

  public readingFor({ pullRequest, role, served }: DraftsBlockQuery): DraftsBlockReading {
    if (served.length > 1) {
      if (this.#blocks.value.some(block => block.pullRequest === null)) {
        return {
          problem: {
            detail: DraftsBlocks.#severalDetailOf(served),
            kind: ReaderDraftsProblemKind.InvalidBlock,
          },
        };
      }
      return DraftsBlocks.#readingOf({
        blocks: this.#blocks.value.filter(block => block.pullRequest === pullRequest),
        role,
      });
    }
    return DraftsBlocks.#readingOf({
      blocks: this.#blocks.value.filter(
        block => block.pullRequest === null || block.pullRequest === pullRequest,
      ),
      role,
    });
  }

  public unservedBy(served: readonly number[]): readonly number[] {
    const members = new Set(served);
    return this.#blocks.value.flatMap(({ pullRequest }) =>
      pullRequest === null || members.has(pullRequest) ? [] : [pullRequest],
    );
  }
}
