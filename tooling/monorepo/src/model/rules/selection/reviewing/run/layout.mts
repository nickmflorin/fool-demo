import { join } from 'node:path';

import type {
  IReviewCorpusLayout,
  ReviewCorpusEntry,
  ReviewCorpusExcess,
  ReviewCorpusLeadSplit,
  ReviewCorpusReaderName,
  ReviewCorpusRunBase,
  ReviewCorpusRunLayoutReader,
  ReviewCorpusRunLayoutSource,
  ReviewCorpusRunLayoutSplit,
  ReviewCorpusRunLead,
  ReviewCorpusRunReach,
  ReviewCorpusRunReaderSource,
  ReviewCorpusRunSlice,
  ReviewCorpusRunSource,
  ReviewCorpusServedPullRequest,
} from '../types.mts';

import { ReviewReader } from '../../../../../config/review-selection.mts';
import {
  ReviewCorpusBudgets,
  ReviewCorpusConventionStem,
  ReviewCorpusKind,
  ReviewCorpusLeadReader,
  ReviewCorpusSlicePrefix,
  ReviewCorpusTestsReader,
  ReviewCorpusTestsSlicePrefix,
  RuleId,
} from '../../../../../config/rules.mts';
import { Lazy } from '../../../../base/index.mts';
import { ReviewCorpusLayout } from '../corpus/layout.mts';
import { ReviewCorpusSplitFailure, ReviewCorpusSplitKind } from '../types.mts';

import { ReviewCorpusRunDiffs } from './diffs.mts';

/**
 * Lays out the readers of one rules corpus planned for several pull requests reviewed together,
 * and the rules each of them is handed, which {@link ReviewCorpusPlan} then packs into chunks.
 *
 * A split of a slice reader halves its rules between two new slice readers. A split of a lead keeps
 * the convention-reading part and the code-review rule with the lead and sheds its other rules to
 * new slice readers that serve the lead's pull requests.
 *
 * Each pull request keeps a lead reader of its own, which is a product decision. The slice readers
 * are shared between the pull requests their rules reach, because reviews started together that
 * each read a corpus of their own share no cached corpus, and each pays for writing a corpus
 * nearly identical to the others'.
 */
export class ReviewCorpusRunLayout implements IReviewCorpusLayout {
  readonly #source: ReviewCorpusRunSource;
  readonly #everyPosition = new Lazy((): readonly number[] =>
    this.#source.members.map((_member, position) => position),
  );
  readonly #parts = new Lazy(
    (): {
      readonly convention: readonly ReviewCorpusEntry[];
      readonly pool: readonly ReviewCorpusEntry[];
    } => ({
      convention: this.#source.entries.filter(
        ({ rule }) => rule.stem === ReviewCorpusConventionStem,
      ),
      pool: this.#source.entries.filter(({ rule }) => rule.stem !== ReviewCorpusConventionStem),
    }),
  );
  readonly #base = new Lazy((): ReviewCorpusRunBase => {
    switch (this.#source.reader) {
      case ReviewReader.Main:
        return this.slicedBaseOf();
      case ReviewReader.Tests: {
        if (
          ReviewCorpusLayout.bytesOf(this.#source.entries) +
            this.#source.members.reduce(
              (total, { diffBytes, lensBytes }) => total + diffBytes + lensBytes,
              0,
            ) <=
          ReviewCorpusBudgets.leadBytes
        ) {
          return {
            isSliced: false,
            leads: new Set([ReviewCorpusTestsReader]),
            readers: [
              this.readerOf({
                alsoRead: [],
                entries: this.#parts.value.pool,
                name: ReviewCorpusTestsReader,
                positions: this.#everyPosition.value,
              }),
            ],
          };
        }
        return this.slicedBaseOf();
      }
    }
  });
  readonly #splitNames: readonly string[];
  readonly #splits = new Lazy((): readonly ReviewCorpusRunLayoutSplit[] =>
    this.#splitNames.reduce<readonly ReviewCorpusRunLayoutSplit[]>(
      (splits, name) => [...splits, ...this.splitsOf(name, splits)],
      [],
    ),
  );
  readonly #active = new Lazy((): readonly ReviewCorpusRunLayoutReader[] =>
    ReviewCorpusLayout.liveOf(this.#base.value.readers, this.#splits.value),
  );
  readonly #codeReview = new Lazy((): readonly ReviewCorpusEntry[] =>
    this.#parts.value.pool.filter(({ rule }) => rule.stem === RuleId.CodeReview),
  );
  readonly #besideSliceBytes = new Lazy((): number => {
    if (this.#parts.value.convention.length > 0) {
      return ReviewCorpusLayout.bytesOf(this.#parts.value.convention);
    }
    return ReviewCorpusLayout.bytesOf(this.#codeReview.value);
  });
  readonly #held = new Lazy((): ReadonlySet<string> => this.heldOf(new Set()));
  readonly #diffs = new Lazy((): ReviewCorpusRunDiffs => this.diffsOf(this.#held.value));
  readonly #costBytes = new Lazy((): number =>
    this.#active.value.reduce(
      (total, reader) =>
        total +
        ReviewCorpusLayout.bytesOf(reader.entries) +
        (reader.alsoRead.length > 0 ? this.alsoReadBytes : 0) +
        this.#diffs.value.readerBytesOf(reader),
      this.#source.members.reduce((total, { lensBytes }) => total + lensBytes, 0),
    ),
  );
  readonly #leads = new Lazy((): readonly ReviewCorpusRunLead[] => {
    switch (this.#source.reader) {
      case ReviewReader.Main:
        return this.#source.members.map(({ number }, position) =>
          this.leadOf({
            name: ReviewCorpusRunLayout.leadNameOf(number),
            positions: [position],
          }),
        );
      case ReviewReader.Tests:
        return [
          this.leadOf({ name: ReviewCorpusTestsReader, positions: this.#everyPosition.value }),
        ];
    }
  });
  readonly #excess = new Lazy(
    (): null | ReviewCorpusExcess =>
      this.#leads.value
        .flatMap(({ positions }) => {
          const served = new Set(positions);
          const members = this.#source.members.filter((_member, position) => served.has(position));
          const named = members.map(({ number }) => `pull request ${number}`).join(' and ');
          const totals = members.reduce(
            (sum, { diffBytes, lensBytes }) => ({
              diffBytes: sum.diffBytes + diffBytes,
              lensBytes: sum.lensBytes + lensBytes,
            }),
            { diffBytes: 0, lensBytes: 0 },
          );
          const excess = ReviewCorpusLayout.diffExcessOf({
            bytes: totals.diffBytes,
            limit: ReviewCorpusLayout.leadDiffCeilingOf(
              ReviewCorpusLayout.bytesOf(this.#parts.value.convention) +
                this.alsoReadBytes +
                totals.lensBytes,
            ),
            subject: `${named}'s diff`,
          });
          return excess === null ? [] : [excess];
        })
        .at(0) ??
      ReviewCorpusLayout.readersExcessOf({
        limit: this.#source.readerLimit,
        readers: this.#active.value.length,
      }),
  );
  readonly #groups = new Lazy((): readonly (readonly number[])[] =>
    this.#source.members.reduce<readonly (readonly number[])[]>(
      (groups, { diffBytes }, position) => {
        const open = groups.at(-1);
        if (
          open !== undefined &&
          this.#diffs.value.bytesOf(new Set(open)) + diffBytes <= ReviewCorpusBudgets.maxDiffBytes
        ) {
          return [...groups.slice(0, -1), [...open, position]];
        }
        return [...groups, [position]];
      },
      [],
    ),
  );
  readonly #reaches = new Lazy((): readonly ReviewCorpusRunReach[] =>
    ReviewCorpusLayout.orderedByGovernedPaths(this.#parts.value.pool).flatMap(entry => {
      const positions = this.slicePositionsOf([entry], this.#held.value);
      return positions.length === 0 ? [] : [{ entry, positions }];
    }),
  );
  readonly #sliceAlsoRead = new Lazy((): readonly string[] => {
    if (this.#parts.value.convention.length > 0) {
      return [];
    }
    return this.#codeReview.value.map(({ rule }) => join(this.#source.root, rule.path));
  });
  readonly #slicePrefix = new Lazy(
    (): typeof ReviewCorpusSlicePrefix | typeof ReviewCorpusTestsSlicePrefix => {
      switch (this.#source.reader) {
        case ReviewReader.Main:
          return ReviewCorpusSlicePrefix;
        case ReviewReader.Tests:
          return ReviewCorpusTestsSlicePrefix;
      }
    },
  );

  private constructor({ source, splits }: ReviewCorpusRunLayoutSource) {
    this.#source = source;
    this.#splitNames = splits;
  }

  /**
   * The bytes of the code-review rule's file, which a slice reader that reads it whole counts
   * beside its rules.
   */
  public get alsoReadBytes(): number {
    return ReviewCorpusLayout.bytesOf(this.#codeReview.value);
  }

  public get corpus(): typeof ReviewCorpusKind.Rules {
    return ReviewCorpusKind.Rules;
  }

  public get costBytes(): number {
    return this.#costBytes.value;
  }

  public get entries(): readonly ReviewCorpusEntry[] {
    return this.#source.entries;
  }

  public get excess(): null | ReviewCorpusExcess {
    return this.#excess.value;
  }

  public get isSliced(): boolean {
    return this.#base.value.isSliced || this.#splits.value.length > 0;
  }

  public get readers(): readonly ReviewCorpusRunLayoutReader[] {
    return this.#base.value.readers;
  }

  public get splits(): readonly ReviewCorpusRunLayoutSplit[] {
    return this.#splits.value;
  }

  private static heldKeyOf(position: number, path: string): string {
    return `${position} ${path}`;
  }

  private diffsOf(held: ReadonlySet<string>): ReviewCorpusRunDiffs {
    return ReviewCorpusRunDiffs.of(this.#source.members, (position, rulePath) =>
      held.has(ReviewCorpusRunLayout.heldKeyOf(position, rulePath)),
    );
  }

  private firstSliceAfter(earlier: readonly ReviewCorpusRunLayoutSplit[]): number {
    return ReviewCorpusLayout.nextSliceOf(
      [...this.#base.value.readers, ...earlier.flatMap(({ produced }) => produced)],
      this.#slicePrefix.value,
    );
  }

  private halvesOf(
    { alsoRead, entries, name, served }: ReviewCorpusRunLayoutReader,
    first: number,
    held: ReadonlySet<string>,
  ): ReviewCorpusRunLayoutSplit {
    const positions = this.positionsOf(served);
    const diffs = this.diffsOf(held);
    const [earlier, later] = ReviewCorpusLayout.halved(
      entries.slice(this.#parts.value.convention.length),
    );

    const halfOf = (
      half: readonly ReviewCorpusEntry[],
      ordinal: number,
    ): ReviewCorpusRunLayoutReader =>
      this.sliceReaderOf(
        {
          alsoRead,
          entries: half,
          name: `${this.#slicePrefix.value}${ordinal}`,
          positions: this.slicePositionsOf(half, held).filter(position => positions.has(position)),
        },
        diffs,
      );
    return {
      kind: ReviewCorpusSplitKind.Halved,
      produced: [halfOf(earlier, first), halfOf(later, first + 1)],
      replaced: name,
    };
  }

  private heldOf(shed: ReadonlySet<string>): ReadonlySet<string> {
    return new Set(
      this.#leads.value.flatMap(({ entries, name, positions }) => {
        const kept = shed.has(name) ? ReviewCorpusLayout.leadPartsOf(entries).fixed : entries;
        return positions.flatMap(position =>
          kept.map(({ rule }) => ReviewCorpusRunLayout.heldKeyOf(position, rule.path)),
        );
      }),
    );
  }

  private leadOf({
    name,
    positions,
  }: Pick<ReviewCorpusRunLead, 'name' | 'positions'>): ReviewCorpusRunLead {
    const served = new Set(positions);
    const members = this.#source.members.filter((_member, position) => served.has(position));
    const servedPaths = new Set(members.flatMap(({ rules }) => rules.map(({ rule }) => rule.path)));
    const groundedPaths = new Set(
      members.flatMap(({ grounded }) => grounded.map(({ path }) => path)),
    );
    const allowance = Math.max(
      0,
      ReviewCorpusBudgets.leadBytes -
        members.reduce((total, { diffBytes, lensBytes }) => total + diffBytes + lensBytes, 0) -
        ReviewCorpusLayout.bytesOf(this.#parts.value.convention),
    );
    const codeReview = this.#codeReview.value.filter(({ rule }) => servedPaths.has(rule.path));
    const { entries } = this.#parts.value.pool.reduce<{
      readonly bytes: number;
      readonly entries: readonly ReviewCorpusEntry[];
    }>(
      (held, entry) => {
        const size = Buffer.byteLength(entry.body);
        return entry.rule.stem !== RuleId.CodeReview &&
          groundedPaths.has(entry.rule.path) &&
          servedPaths.has(entry.rule.path) &&
          held.bytes + size <= allowance
          ? { bytes: held.bytes + size, entries: [...held.entries, entry] }
          : held;
      },
      { bytes: ReviewCorpusLayout.bytesOf(codeReview), entries: codeReview },
    );
    return { entries, name, positions };
  }

  /**
   * Resolves the split of a lead reader that sheds its rules to new slice readers serving the
   * pull requests the lead serves, or the reason the lead cannot be split.
   */
  private leadSplitOf(
    lead: ReviewCorpusRunLayoutReader,
    earlier: readonly ReviewCorpusRunLayoutSplit[],
  ): ReviewCorpusLeadSplit<ReviewCorpusRunLayoutSplit> {
    const first = this.firstSliceAfter(earlier);
    const held = this.heldOf(new Set([...this.shedNamesOf(earlier), lead.name]));
    const { fixed, rest } = ReviewCorpusLayout.leadPartsOf(lead.entries);
    const served = this.positionsOf(lead.served);
    const diffs = this.diffsOf(held);
    const slices = this.packedOf(
      ReviewCorpusLayout.orderedByGovernedPaths(rest).map(entry => ({
        entry,
        positions: this.slicePositionsOf([entry], held).filter(position => served.has(position)),
      })),
      diffs,
    ).map(({ entries, positions }, index) =>
      this.sliceReaderOf(
        {
          alsoRead: this.#sliceAlsoRead.value,
          entries,
          name: `${this.#slicePrefix.value}${first + index}`,
          positions,
        },
        diffs,
      ),
    );
    const slice = slices.at(0);
    if (slice === undefined) {
      return { failure: ReviewCorpusSplitFailure.BareLead };
    }
    return {
      split: {
        kind: ReviewCorpusSplitKind.Shed,
        produced: [{ ...lead, entries: fixed }, slice, ...slices.slice(1)],
        replaced: lead.name,
      },
    };
  }

  private packedOf(
    reaches: readonly ReviewCorpusRunReach[],
    diffs: ReviewCorpusRunDiffs,
  ): readonly ReviewCorpusRunSlice[] {
    return reaches
      .toSorted((left, right) => {
        const order = left.positions.reduce(
          (running, position, index) =>
            running === 0 ? position - (right.positions.at(index) ?? -1) : running,
          0,
        );
        return order === 0 ? left.positions.length - right.positions.length : order;
      })
      .reduce<readonly ReviewCorpusRunSlice[]>((slices, { entry, positions }) => {
        const size = Buffer.byteLength(entry.body);
        const open = slices.at(-1);
        if (open !== undefined) {
          const joined = new Set([...open.positions, ...positions]);
          if (
            open.bytes +
              size +
              diffs.sliceBytesOf([...open.entries, entry], joined) +
              this.#besideSliceBytes.value <=
            ReviewCorpusBudgets.sliceReaderBytes
          ) {
            return [
              ...slices.slice(0, -1),
              {
                bytes: open.bytes + size,
                entries: [...open.entries, entry],
                positions: this.#everyPosition.value.filter(position => joined.has(position)),
              },
            ];
          }
        }
        return [...slices, { bytes: size, entries: [entry], positions }];
      }, []);
  }

  private positionsOf(served: readonly ReviewCorpusServedPullRequest[]): ReadonlySet<number> {
    const numbers = new Set(served.map(({ number }) => number));
    return new Set(
      this.#source.members.flatMap(({ number }, position) =>
        numbers.has(number) ? [position] : [],
      ),
    );
  }

  private readerOf({
    alsoRead,
    entries,
    name,
    positions,
  }: ReviewCorpusRunReaderSource): ReviewCorpusRunLayoutReader {
    const served = new Set(positions);
    return {
      alsoRead,
      entries: [...this.#parts.value.convention, ...entries],
      name,
      served: this.#source.members.flatMap(({ number }, position) =>
        served.has(position) ? [{ number, paths: null }] : [],
      ),
    };
  }

  private shedNamesOf(
    earlier: readonly ReviewCorpusRunLayoutSplit[],
  ): readonly ReviewCorpusReaderName[] {
    return earlier.flatMap(({ kind, replaced }): readonly ReviewCorpusReaderName[] => {
      switch (kind) {
        case ReviewCorpusSplitKind.Halved:
          return [];
        case ReviewCorpusSplitKind.Shed:
          return [replaced];
      }
    });
  }

  private slicedBaseOf(): ReviewCorpusRunBase {
    return {
      isSliced: true,
      leads: new Set(this.#leads.value.map(({ name }) => name)),
      readers: [
        ...this.#leads.value.map(lead => this.readerOf({ ...lead, alsoRead: [] })),
        ...this.#groups.value
          .flatMap(group => this.slicesOf(group))
          .map(({ entries, positions }, index) =>
            this.sliceReaderOf(
              {
                alsoRead: this.#sliceAlsoRead.value,
                entries,
                name: `${this.#slicePrefix.value}${index + 1}`,
                positions,
              },
              this.#diffs.value,
            ),
          ),
      ],
    };
  }

  private slicePositionsOf(
    entries: readonly ReviewCorpusEntry[],
    held: ReadonlySet<string>,
  ): readonly number[] {
    return this.#source.members.flatMap((_member, position) =>
      entries.some(
        ({ rule }) =>
          this.#diffs.value.selects(position, rule.path) &&
          !held.has(ReviewCorpusRunLayout.heldKeyOf(position, rule.path)),
      )
        ? [position]
        : [],
    );
  }

  private sliceReaderOf(
    source: ReviewCorpusRunReaderSource,
    diffs: ReviewCorpusRunDiffs,
  ): ReviewCorpusRunLayoutReader {
    return {
      ...this.readerOf(source),
      served: diffs
        .pathsOf(source.entries, new Set(source.positions))
        .map(({ member: { number }, paths }) => ({ number, paths })),
    };
  }

  private slicesOf(group: readonly number[]): readonly ReviewCorpusRunSlice[] {
    const inGroup = new Set(group);
    return this.packedOf(
      this.#reaches.value.flatMap(({ entry, positions }) => {
        const served = positions.filter(position => inGroup.has(position));
        return served.length === 0 ? [] : [{ entry, positions: served }];
      }),
      this.#diffs.value,
    );
  }

  private splitsOf(
    name: string,
    earlier: readonly ReviewCorpusRunLayoutSplit[],
  ): readonly ReviewCorpusRunLayoutSplit[] {
    const reader = ReviewCorpusLayout.liveOf(this.#base.value.readers, earlier).find(
      ({ name: candidate }) => candidate === name,
    );
    if (reader === undefined) {
      return [];
    }
    if (this.#base.value.leads.has(reader.name)) {
      const { split } = this.leadSplitOf(reader, earlier);
      return split === undefined ? [] : [split];
    }
    return [
      this.halvesOf(
        reader,
        this.firstSliceAfter(earlier),
        this.heldOf(new Set(this.shedNamesOf(earlier))),
      ),
    ];
  }

  /**
   * Names the lead reader of one pull request in a run.
   *
   * @param {number} number The number of the pull request the lead reads.
   */
  public static leadNameOf(number: number): `${typeof ReviewCorpusLeadReader}-${number}` {
    return `${ReviewCorpusLeadReader}-${number}`;
  }

  public static of(source: ReviewCorpusRunLayoutSource): ReviewCorpusRunLayout {
    return new ReviewCorpusRunLayout(source);
  }

  public splitFailureOf(name: string): null | ReviewCorpusSplitFailure {
    const reader = this.#active.value.find(({ name: candidate }) => candidate === name);
    if (reader === undefined) {
      return ReviewCorpusSplitFailure.Unknown;
    }
    if (this.#base.value.leads.has(reader.name)) {
      const { failure } = this.leadSplitOf(reader, this.#splits.value);
      if (failure !== undefined) {
        return failure;
      }
    } else if (reader.entries.length - this.#parts.value.convention.length < 2) {
      return ReviewCorpusSplitFailure.SingleRule;
    }
    return this.#active.value.length <= this.#source.readerLimit &&
      this.withSplit(name).#active.value.length > this.#source.readerLimit
      ? ReviewCorpusSplitFailure.ReaderCeiling
      : null;
  }

  public withSplit(name: string): ReviewCorpusRunLayout {
    return new ReviewCorpusRunLayout({ source: this.#source, splits: [...this.#splitNames, name] });
  }
}
