import type {
  ReviewCorpusEntry,
  ReviewCorpusRunHeldTest,
  ReviewCorpusRunLayoutReader,
  ReviewCorpusRunMember,
  ReviewCorpusRunServedPaths,
} from '../types.mts';

import { Lazy } from '../../../../base/index.mts';
import { ReviewCorpusLayout } from '../corpus/layout.mts';

/**
 * Holds the diffs of a run's pull requests and answers which files a set of rules governs in them,
 * and what reading those files costs.
 */
export class ReviewCorpusRunDiffs {
  readonly #isHeld: ReviewCorpusRunHeldTest;
  readonly #members: readonly ReviewCorpusRunMember[];
  readonly #memberRules = new Lazy(
    (): readonly {
      readonly governed: ReadonlyMap<string, readonly string[]>;
      readonly member: ReviewCorpusRunMember;
    }[] =>
      this.#members.map(member => ({
        governed: new Map(member.rules.map(({ paths, rule }) => [rule.path, paths])),
        member,
      })),
  );

  private constructor(members: readonly ReviewCorpusRunMember[], isHeld: ReviewCorpusRunHeldTest) {
    this.#members = members;
    this.#isHeld = isHeld;
  }

  public static of(
    members: readonly ReviewCorpusRunMember[],
    isHeld: ReviewCorpusRunHeldTest,
  ): ReviewCorpusRunDiffs {
    return new ReviewCorpusRunDiffs(members, isHeld);
  }

  public bytesOf(positions: ReadonlySet<number>): number {
    return this.#members.reduce(
      (total, { diffBytes }, position) => (positions.has(position) ? total + diffBytes : total),
      0,
    );
  }

  public pathsOf(
    entries: readonly ReviewCorpusEntry[],
    positions: ReadonlySet<number>,
  ): ReviewCorpusRunServedPaths[] {
    return this.#memberRules.value.flatMap(({ governed, member }, position) =>
      positions.has(position)
        ? [
            {
              member,
              paths: [
                ...new Set(
                  entries.flatMap(({ rule }) =>
                    this.#isHeld(position, rule.path) ? [] : (governed.get(rule.path) ?? []),
                  ),
                ),
              ].toSorted(),
            },
          ]
        : [],
    );
  }

  /**
   * Totals the bytes of diff a reader reads across the pull requests it serves. A pull request the
   * reader does not serve contributes nothing, and a null `paths` costs the pull request's whole
   * diff.
   */
  public readerBytesOf({ served }: ReviewCorpusRunLayoutReader): number {
    const pathsByNumber = new Map(served.map(({ number, paths }) => [number, paths]));
    return this.#members.reduce((total, { diffBytes, diffs, number }) => {
      const paths = pathsByNumber.get(number);
      if (paths === undefined) {
        return total;
      }
      if (paths === null) {
        return total + diffBytes;
      }
      return total + ReviewCorpusLayout.diffBytesOf(diffs, paths);
    }, 0);
  }

  public selects(position: number, rulePath: string): boolean {
    return this.#memberRules.value.at(position)?.governed.has(rulePath) ?? false;
  }

  public sliceBytesOf(
    entries: readonly ReviewCorpusEntry[],
    positions: ReadonlySet<number>,
  ): number {
    return this.pathsOf(entries, positions).reduce(
      (total, { member, paths }) => total + ReviewCorpusLayout.diffBytesOf(member.diffs, paths),
      0,
    );
  }
}
