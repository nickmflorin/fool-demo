import { join } from 'node:path';

import type {
  IReviewCorpusLayout,
  ReviewCorpusAllowanceOptions,
  ReviewCorpusChunk,
  ReviewCorpusDiffExcessOptions,
  ReviewCorpusEntry,
  ReviewCorpusExcess,
  ReviewCorpusLayoutReader,
  ReviewCorpusLayoutSource,
  ReviewCorpusLayoutSplit,
  ReviewCorpusLeadParts,
  ReviewCorpusLeadSplit,
  ReviewCorpusPackingOptions,
  ReviewCorpusPlanSource,
  ReviewCorpusReadersExcessOptions,
  ReviewCorpusRulesSource,
  ReviewCorpusSplitOf,
} from '../types.mts';

import { ReviewReader } from '../../../../../config/review-selection.mts';
import {
  ReviewCorpusBudgets,
  ReviewCorpusConventionStem,
  ReviewCorpusExcessKind,
  ReviewCorpusKind,
  ReviewCorpusLeadReader,
  ReviewCorpusSlicePrefix,
  ReviewCorpusTestsReader,
  ReviewCorpusTestsSlicePrefix,
  RuleId,
} from '../../../../../config/rules.mts';
import { Lazy } from '../../../../base/index.mts';
import { ReviewCorpusSplitFailure, ReviewCorpusSplitKind } from '../types.mts';

import { ReviewCorpusCutSearch } from './fit.mts';

/**
 * Lays out the readers of one pull request's review corpus and the rules each of them is handed,
 * which {@link ReviewCorpusPlan} then packs into chunks, and, where the plan is past its reader
 * ceiling, resolves how much diff is left after the shortest cut-order prefix that fits it.
 *
 * The lead reader reads the whole diff, and each slice reader is charged only the diff of the files
 * its rules govern. The convention-reading part of the code-review rule leads the entries of every
 * reader.
 *
 * A split of a slice reader halves its rules by their bytes between two new slice readers. A split
 * of a rules corpus's lead keeps the convention-reading part and the code-review rule with the lead
 * and sheds its other rules to new slice readers, and every reader a split does not replace stays
 * as it was.
 */
export class ReviewCorpusLayout implements IReviewCorpusLayout {
  readonly #source: ReviewCorpusPlanSource;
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
  readonly #base = new Lazy(
    (): { readonly isSliced: boolean; readonly readers: readonly ReviewCorpusLayoutReader[] } => {
      switch (this.#source.corpus) {
        case ReviewCorpusKind.Focus:
        case ReviewCorpusKind.Grounded:
          return { isSliced: false, readers: [this.leadReaderOf(this.#parts.value.pool)] };
        case ReviewCorpusKind.Rules: {
          if (
            ReviewCorpusLayout.bytesOf(this.#source.entries) +
              this.#source.diffBytes +
              this.#source.lensBytes <=
            ReviewCorpusBudgets.leadBytes
          ) {
            return { isSliced: false, readers: [this.leadReaderOf(this.#parts.value.pool)] };
          }
          return { isSliced: true, readers: this.slicedReadersOf(this.#source) };
        }
      }
    },
  );
  readonly #splitNames: readonly string[];
  readonly #splits = new Lazy((): readonly ReviewCorpusLayoutSplit[] =>
    this.#splitNames.reduce<readonly ReviewCorpusLayoutSplit[]>(
      (splits, name) => [...splits, ...this.splitsOf(name, splits)],
      [],
    ),
  );
  readonly #active = new Lazy((): readonly ReviewCorpusLayoutReader[] =>
    ReviewCorpusLayout.liveOf(this.#base.value.readers, this.#splits.value),
  );
  readonly #codeReview = new Lazy((): readonly ReviewCorpusEntry[] =>
    this.#parts.value.pool.filter(({ rule }) => rule.stem === RuleId.CodeReview),
  );
  readonly #besideSliceBytes = new Lazy((): number => {
    const { convention } = this.#parts.value;
    if (convention.length > 0) {
      return ReviewCorpusLayout.bytesOf(convention);
    }
    return ReviewCorpusLayout.bytesOf(this.#codeReview.value);
  });
  readonly #costBytes = new Lazy((): number => {
    const source = this.#source;
    switch (source.corpus) {
      case ReviewCorpusKind.Focus:
      case ReviewCorpusKind.Grounded:
        return ReviewCorpusLayout.bytesOf(source.entries);
      case ReviewCorpusKind.Rules:
        return this.#active.value.reduce(
          (total, { alsoRead, entries, paths }) =>
            total +
            ReviewCorpusLayout.bytesOf(entries) +
            (alsoRead.length > 0 ? this.alsoReadBytes : 0) +
            (paths === undefined
              ? source.diffBytes
              : ReviewCorpusLayout.diffBytesOf(source.diffs, paths)),
          source.lensBytes,
        );
    }
  });
  readonly #readerLimit = new Lazy(
    (): number => this.#source.readerLimit ?? ReviewCorpusBudgets.maxReaders,
  );
  readonly #excess = new Lazy((): null | ReviewCorpusExcess => {
    const source = this.#source;
    switch (source.corpus) {
      case ReviewCorpusKind.Focus:
        return ReviewCorpusLayout.diffExcessOf({
          bytes: source.diffBytes,
          limit: this.diffCeiling,
          subject: 'the diff',
        });
      case ReviewCorpusKind.Grounded:
        return null;
      case ReviewCorpusKind.Rules: {
        const limit = this.#readerLimit.value;
        const { cutOrder } = source;
        return (
          ReviewCorpusLayout.diffExcessOf({
            bytes: source.diffBytes,
            limit: this.diffCeiling,
            subject: 'the diff',
          }) ??
          ReviewCorpusLayout.readersExcessOf({
            diff:
              cutOrder === undefined
                ? { bytes: source.diffBytes, hasCutOrder: false }
                : {
                    bytes: source.diffBytes,
                    fittingBytes: () =>
                      ReviewCorpusCutSearch.of({ cutOrder, limit, source }).fittingBytes,
                    hasCutOrder: true,
                  },
            limit,
            readers: this.#active.value.length,
          })
        );
      }
    }
  });
  readonly #leadName = new Lazy(
    (): typeof ReviewCorpusLeadReader | typeof ReviewCorpusTestsReader => {
      switch (this.#source.reader ?? ReviewReader.Main) {
        case ReviewReader.Main:
          return ReviewCorpusLeadReader;
        case ReviewReader.Tests:
          return ReviewCorpusTestsReader;
      }
    },
  );
  readonly #sliceAlsoRead = new Lazy((): readonly string[] => {
    const root = this.#source.root;
    if (this.#parts.value.convention.length > 0 || root === undefined) {
      return [];
    }
    return this.#codeReview.value.map(({ rule }) => join(root, rule.path));
  });
  readonly #slicePrefix = new Lazy(
    (): typeof ReviewCorpusSlicePrefix | typeof ReviewCorpusTestsSlicePrefix => {
      switch (this.#source.reader ?? ReviewReader.Main) {
        case ReviewReader.Main:
          return ReviewCorpusSlicePrefix;
        case ReviewReader.Tests:
          return ReviewCorpusTestsSlicePrefix;
      }
    },
  );

  private constructor({ source, splits }: ReviewCorpusLayoutSource) {
    this.#source = source;
    this.#splitNames = splits;
  }

  public get alsoReadBytes(): number {
    return ReviewCorpusLayout.bytesOf(this.#codeReview.value);
  }

  public get corpus(): ReviewCorpusKind {
    return this.#source.corpus;
  }

  public get costBytes(): number {
    return this.#costBytes.value;
  }

  /**
   * The most bytes of diff this layout is planned against: for a rules corpus, the room its lead's
   * budget leaves beside the lenses, the convention part and the code-review rule.
   */
  public get diffCeiling(): number {
    const source = this.#source;
    switch (source.corpus) {
      case ReviewCorpusKind.Focus:
      case ReviewCorpusKind.Grounded:
        return ReviewCorpusBudgets.maxDiffBytes;
      case ReviewCorpusKind.Rules:
        return ReviewCorpusLayout.leadDiffCeilingOf(
          ReviewCorpusLayout.bytesOf(this.#parts.value.convention) +
            this.alsoReadBytes +
            source.lensBytes,
        );
    }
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

  public get readers(): readonly ReviewCorpusLayoutReader[] {
    return this.#base.value.readers;
  }

  public get splits(): readonly ReviewCorpusLayoutSplit[] {
    return this.#splits.value;
  }

  private static allowanceOf({ alongsideBytes, capacity }: ReviewCorpusAllowanceOptions): number {
    return Math.max(0, capacity - alongsideBytes);
  }

  private halvesOf(
    { alsoRead, entries }: ReviewCorpusLayoutReader,
    first: number,
  ): ReviewCorpusLayoutSplit['produced'] {
    const { convention } = this.#parts.value;
    const [earlier, later] = ReviewCorpusLayout.halved(entries.slice(convention.length));
    return [
      {
        alsoRead,
        entries: [...convention, ...earlier],
        name: `${this.#slicePrefix.value}${first}`,
        paths: ReviewCorpusLayout.pathsOf(earlier),
      },
      {
        alsoRead,
        entries: [...convention, ...later],
        name: `${this.#slicePrefix.value}${first + 1}`,
        paths: ReviewCorpusLayout.pathsOf(later),
      },
    ];
  }

  private leadReaderOf(entries: readonly ReviewCorpusEntry[]): ReviewCorpusLayoutReader {
    return {
      alsoRead: [],
      entries: [...this.#parts.value.convention, ...entries],
      name: this.#leadName.value,
    };
  }

  /**
   * Resolves the split of a lead reader that sheds its rules to slice readers numbered from a
   * given number, or the reason the lead cannot be split.
   */
  private leadSplitOf(
    lead: ReviewCorpusLayoutReader,
    first: number,
  ): ReviewCorpusLeadSplit<ReviewCorpusLayoutSplit> {
    switch (this.#source.corpus) {
      case ReviewCorpusKind.Focus:
      case ReviewCorpusKind.Grounded:
        return { failure: ReviewCorpusSplitFailure.WholeCorpus };
      case ReviewCorpusKind.Rules: {
        const { fixed, rest } = ReviewCorpusLayout.leadPartsOf(lead.entries);
        const slices = this.sliceReadersOf(
          this.slicesOf(ReviewCorpusLayout.orderedByGovernedPaths(rest), this.#source.diffs),
          first,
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
    }
  }

  private slicedReadersOf(source: ReviewCorpusRulesSource): readonly ReviewCorpusLayoutReader[] {
    const leadAllowance = ReviewCorpusLayout.allowanceOf({
      alongsideBytes:
        source.diffBytes +
        source.lensBytes +
        ReviewCorpusLayout.bytesOf(this.#parts.value.convention),
      capacity: ReviewCorpusBudgets.leadBytes,
    });
    const groundedPaths = new Set((source.grounded?.() ?? []).map(({ path }) => path));
    const { fixed, rest } = ReviewCorpusLayout.leadPartsOf(this.#parts.value.pool);
    const lead = [...fixed];
    let leadBytes = ReviewCorpusLayout.bytesOf(lead);
    for (const entry of rest) {
      const size = Buffer.byteLength(entry.body);
      if (groundedPaths.has(entry.rule.path) && leadBytes + size <= leadAllowance) {
        lead.push(entry);
        leadBytes += size;
      }
    }
    const inLead = new Set(lead);
    const slices = this.slicesOf(
      ReviewCorpusLayout.orderedByGovernedPaths(
        this.#parts.value.pool.filter(entry => !inLead.has(entry)),
      ),
      source.diffs,
    );
    const lastSlice = slices.at(-1);
    if (
      lastSlice !== undefined &&
      leadBytes + ReviewCorpusLayout.bytesOf(lastSlice.entries) <= leadAllowance
    ) {
      return [
        this.leadReaderOf([...lead, ...lastSlice.entries]),
        ...this.sliceReadersOf(slices.slice(0, -1), 1),
      ];
    }
    return [this.leadReaderOf(lead), ...this.sliceReadersOf(slices, 1)];
  }

  private sliceReadersOf(
    slices: readonly ReviewCorpusChunk[],
    first: number,
  ): readonly ReviewCorpusLayoutReader[] {
    return slices.map(({ entries }, index) => ({
      alsoRead: this.#sliceAlsoRead.value,
      entries: [...this.#parts.value.convention, ...entries],
      name: `${this.#slicePrefix.value}${first + index}`,
      paths: ReviewCorpusLayout.pathsOf(entries),
    }));
  }

  private slicesOf(
    entries: readonly ReviewCorpusEntry[],
    diffs: ReadonlyMap<string, number>,
  ): readonly ReviewCorpusChunk[] {
    const packs: {
      bytes: number;
      readonly entries: ReviewCorpusEntry[];
      readonly paths: Set<string>;
    }[] = [];
    for (const entry of entries) {
      const size = Buffer.byteLength(entry.body);
      const current = packs.at(-1);
      if (current !== undefined) {
        const added = entry.paths.filter(path => !current.paths.has(path));
        const addedBytes = ReviewCorpusLayout.diffBytesOf(diffs, added);
        if (current.bytes + size + addedBytes <= ReviewCorpusBudgets.sliceReaderBytes) {
          current.bytes += size + addedBytes;
          current.entries.push(entry);
          for (const path of added) {
            current.paths.add(path);
          }
          continue;
        }
      }
      packs.push({
        bytes:
          this.#besideSliceBytes.value + size + ReviewCorpusLayout.diffBytesOf(diffs, entry.paths),
        entries: [entry],
        paths: new Set(entry.paths),
      });
    }
    return packs;
  }

  private splitsOf(
    name: string,
    earlier: readonly ReviewCorpusLayoutSplit[],
  ): readonly ReviewCorpusLayoutSplit[] {
    const reader = ReviewCorpusLayout.liveOf(this.#base.value.readers, earlier).find(
      ({ name: candidate }) => candidate === name,
    );
    if (reader === undefined) {
      return [];
    }
    const first = ReviewCorpusLayout.nextSliceOf(
      [...this.#base.value.readers, ...earlier.flatMap(({ produced }) => produced)],
      this.#slicePrefix.value,
    );
    if (reader.name === this.#leadName.value) {
      const { split } = this.leadSplitOf(reader, first);
      return split === undefined ? [] : [split];
    }
    return [
      {
        kind: ReviewCorpusSplitKind.Halved,
        produced: this.halvesOf(reader, first),
        replaced: reader.name,
      },
    ];
  }

  public static bytesOf(entries: readonly ReviewCorpusEntry[]): number {
    return entries.reduce((running, { body }) => running + Buffer.byteLength(body), 0);
  }

  /**
   * Totals the bytes of diff the given paths take, counting each path once and a path with no entry
   * as nothing.
   */
  public static diffBytesOf(diffs: ReadonlyMap<string, number>, paths: Iterable<string>): number {
    return [...new Set(paths)].reduce((total, path) => total + (diffs.get(path) ?? 0), 0);
  }

  /**
   * Resolves the excess of a diff past the given limit, or null where the diff is within it.
   */
  public static diffExcessOf({
    bytes,
    limit,
    subject,
  }: ReviewCorpusDiffExcessOptions): null | ReviewCorpusExcess {
    if (bytes <= limit) {
      return null;
    }
    return {
      bytes,
      kind: ReviewCorpusExcessKind.Diff,
      limit,
      line: `${subject} is ${bytes} bytes, past the ceiling of ${limit}.`,
      route:
        'cut the lowest-risk paths with ' +
        `\`classify-review-files --propose-cut <file> --fit-bytes ${limit}\`, then write the ` +
        'chunks again.',
    };
  }

  /**
   * Divides entries, in order, into two halves of about equal bytes, each holding at least one
   * entry where there are two or more.
   */
  public static halved(
    entries: readonly ReviewCorpusEntry[],
  ): readonly [readonly ReviewCorpusEntry[], readonly ReviewCorpusEntry[]] {
    const total = ReviewCorpusLayout.bytesOf(entries);
    let running = 0;
    const reach = entries.findIndex(({ body }) => {
      running += Buffer.byteLength(body);
      return running * 2 >= total;
    });
    const cut = Math.min(reach + 1, entries.length - 1);
    return [entries.slice(0, cut), entries.slice(cut)];
  }

  /**
   * Resolves the most bytes of diff a lead reader can take beside the given bytes it also reads,
   * within both its own budget and the diff ceiling.
   */
  public static leadDiffCeilingOf(alongsideBytes: number): number {
    return Math.min(
      ReviewCorpusBudgets.maxDiffBytes,
      ReviewCorpusLayout.allowanceOf({ alongsideBytes, capacity: ReviewCorpusBudgets.leadBytes }),
    );
  }

  /**
   * Divides a lead reader's rules into those a split keeps with the lead and those it sheds.
   */
  public static leadPartsOf(entries: readonly ReviewCorpusEntry[]): ReviewCorpusLeadParts {
    return entries.reduce<ReviewCorpusLeadParts>(
      (parts, entry) =>
        entry.rule.stem === ReviewCorpusConventionStem || entry.rule.stem === RuleId.CodeReview
          ? { ...parts, fixed: [...parts.fixed, entry] }
          : { ...parts, rest: [...parts.rest, entry] },
      { fixed: [], rest: [] },
    );
  }

  /**
   * Resolves the readers left once each split has replaced its reader, in the order the splits were
   * made.
   */
  public static liveOf<Reader extends ReviewCorpusLayoutReader>(
    base: readonly Reader[],
    splits: readonly ReviewCorpusSplitOf<Reader>[],
  ): readonly Reader[] {
    return splits.reduce<readonly Reader[]>((live, split) => {
      switch (split.kind) {
        case ReviewCorpusSplitKind.Halved:
          return [...live.filter(({ name }) => name !== split.replaced), ...split.produced];
        case ReviewCorpusSplitKind.Shed: {
          const [lead, ...slices] = split.produced;
          return [
            ...live.map(reader => (reader.name === split.replaced ? lead : reader)),
            ...slices,
          ];
        }
      }
    }, base);
  }

  /**
   * Resolves the number the next slice reader takes, counting the readers whose name starts with
   * the prefix.
   */
  public static nextSliceOf(readers: readonly ReviewCorpusLayoutReader[], prefix: string): number {
    return readers.reduce((next, { name }) => (name.startsWith(prefix) ? next + 1 : next), 1);
  }

  public static of(source: ReviewCorpusLayoutSource): ReviewCorpusLayout {
    return new ReviewCorpusLayout(source);
  }

  /**
   * Orders entries so that those governing the same paths sit together.
   */
  public static orderedByGovernedPaths(entries: readonly ReviewCorpusEntry[]): ReviewCorpusEntry[] {
    return [...Map.groupBy(entries, ({ paths }) => paths.toSorted().join('\n')).values()].flat();
  }

  /**
   * Packs entries into chunks in order, opening a chunk where the next entry would pass the budget.
   *
   * An entry is never split across two chunks: a reader handed half a rule takes it as the whole.
   */
  public static packed(
    entries: readonly ReviewCorpusEntry[],
    { budget, openingBytes, sizeOf }: ReviewCorpusPackingOptions,
  ): readonly ReviewCorpusChunk[] {
    const packs: { bytes: number; entries: ReviewCorpusEntry[] }[] = [];
    for (const entry of entries) {
      const size = sizeOf(entry);
      const current = packs.at(-1);
      if (current === undefined || current.bytes + size > budget) {
        packs.push({ bytes: openingBytes + size, entries: [entry] });
      } else {
        current.bytes += size;
        current.entries.push(entry);
      }
    }
    return packs;
  }

  /**
   * Collects the paths the entries govern, each once, sorted.
   */
  public static pathsOf(entries: readonly ReviewCorpusEntry[]): string[] {
    return [...new Set(entries.flatMap(({ paths }) => paths))].toSorted();
  }

  /**
   * Resolves the excess of a plan's reader count past its ceiling, or null where the count is
   * within it.
   */
  public static readersExcessOf({
    diff,
    limit,
    readers,
  }: ReviewCorpusReadersExcessOptions): null | ReviewCorpusExcess {
    if (readers <= limit) {
      return null;
    }
    const listed = `this review's rules plan lists ${readers} readers`;
    const fit = ReviewCorpusCutSearch.sentenceOf(diff);
    return {
      kind: ReviewCorpusExcessKind.Readers,
      limit,
      line: `${listed}, past the ceiling of ${limit}.${fit}`,
      readers,
      route:
        'where the classification gave the test reviewer files and the request named no ' +
        '`--tests`, classify again with test files out of the rules and lenses checks ' +
        '(`classify-review-files --tests rules:none,lenses:none`, every other flag unchanged), ' +
        'and where the plan is still refused cut the lowest-risk paths with `--cut-file`, then ' +
        'write the chunks again.',
    };
  }

  public splitFailureOf(name: string): null | ReviewCorpusSplitFailure {
    const reader = this.#active.value.find(({ name: candidate }) => candidate === name);
    if (reader === undefined) {
      return ReviewCorpusSplitFailure.Unknown;
    }
    if (reader.name === this.#leadName.value) {
      const { failure } = this.leadSplitOf(reader, 1);
      if (failure !== undefined) {
        return failure;
      }
    } else if (reader.entries.length - this.#parts.value.convention.length < 2) {
      return ReviewCorpusSplitFailure.SingleRule;
    }
    return this.#active.value.length <= this.#readerLimit.value &&
      this.withSplit(name).#active.value.length > this.#readerLimit.value
      ? ReviewCorpusSplitFailure.ReaderCeiling
      : null;
  }

  public withSplit(name: string): ReviewCorpusLayout {
    return new ReviewCorpusLayout({ source: this.#source, splits: [...this.#splitNames, name] });
  }
}
