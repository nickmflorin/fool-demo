import { SmallEditLimits } from '@tooling/monorepo/config/rules';
import type { GateProposal, ILibraryRule, RecordedWrite } from '@tooling/monorepo/model';
import { GateTable } from '@tooling/monorepo/model';

import { LoadingContext } from './measure.mts';

/**
 * Defines a pair of the same measurement taken before and after a proposal.
 */
export interface BeforeAfter<T> {
  readonly after: T;
  readonly before: T;
}

/**
 * Defines the text a write touched, as the report shows it for review.
 */
export interface ReplaySample {
  readonly context: string;
  readonly path: string;
  readonly text: string;
  readonly tool: string;
}

/**
 * Defines what replaying the recorded writes against one proposal found.
 */
export interface ProposalReplay {
  /**
   * The contexts held on the rule, counted by transcript because a read releases only the context
   * that made it. Only contexts that did not read the rule voluntarily count.
   */
  readonly contexts: BeforeAfter<Record<LoadingContext, number>>;
  readonly id: string;
  readonly matched: number;
  readonly sample: readonly ReplaySample[];
  readonly stem: string;
  readonly writes: BeforeAfter<number>;
}

/**
 * Defines the count of one context's writes held on a rule that the context was not held on, read
 * or carded.
 */
export interface UncoveredWrites {
  readonly context: string;
  readonly writes: number;
}

type ChangeSize = NonNullable<RecordedWrite['changeSize']>;

/**
 * Defines the held writes whose changed size falls in one range.
 */
export interface SizeBucket {
  /**
   * The number of writes in the range that were held on at least one rule.
   */
  readonly held: number;
  /**
   * The range the bucket covers, such as `up to 100` or `created or written`.
   */
  readonly label: string;
  /**
   * The number of held writes within the small-edit limits whose holds include a thin card, the
   * writes a size gate would release.
   */
  readonly small: number;
  /**
   * The number of held writes with at least one held rule whose card is thin.
   */
  readonly thin: number;
}

/**
 * Defines the size buckets of each context, from the smallest change to the largest.
 *
 * The last bucket holds a created file or a `Write`, which has no changed size and never qualifies
 * as small.
 */
export type SizeHistogram = Record<LoadingContext, readonly SizeBucket[]>;

/**
 * Defines the held writes bucketed once by changed lines and once by changed characters.
 */
export type HeldSizes = Record<keyof ChangeSize, SizeHistogram>;

/**
 * Defines the result of a replay: the writes it covered, the writes it could not judge, what each
 * proposal found, the held writes by changed size and the writes left uncovered in each context.
 */
export interface LoadingReplaySummary {
  readonly notJudged: number;
  readonly proposals: readonly ProposalReplay[];
  readonly sizes: HeldSizes;
  readonly uncovered: readonly UncoveredWrites[];
  readonly writes: number;
}

/**
 * Defines the rule library, the proposals and the sampling a replay runs with.
 */
export interface LoadingReplayOptions {
  readonly library: readonly ILibraryRule[];
  readonly proposals: readonly GateProposal[];
  /**
   * The source of randomness for sampling, injected so that sampling is deterministic under test.
   */
  readonly random: () => number;
  readonly sampleSize: number;
}

const MarkdownExtension = '.md';
const SizeLimits = {
  characters: [100, 300, 700, 1500],
  lines: [1, 2, 5, 10, 20],
} as const satisfies Record<keyof ChangeSize, readonly number[]>;
const NotSmallLabel = 'created or written';

const contextOf = (write: RecordedWrite): LoadingContext =>
  write.isSubagent ? LoadingContext.Subagent : LoadingContext.Main;

interface BucketCount {
  held: number;
  small: number;
  thin: number;
}

interface HeldFlags {
  readonly isSmall: boolean;
  readonly isThin: boolean;
}

interface BoundedCount {
  readonly count: BucketCount;
  readonly label: string;
  readonly most: number;
}

const emptyCount = (): BucketCount => ({ held: 0, small: 0, thin: 0 });

const boundedLabelOf = (previous: number | undefined, most: number): string => {
  if (previous === undefined) {
    return `up to ${String(most)}`;
  }
  return previous + 1 === most ? String(most) : `${String(previous + 1)} to ${String(most)}`;
};

class SizeBuckets {
  public get buckets(): readonly SizeBucket[] {
    return [
      ...this.#bounded.map(({ count, label }) => ({ ...count, label })),
      { ...this.#more, label: this.#moreLabel },
      { ...this.#notSmall, label: NotSmallLabel },
    ];
  }

  readonly #bounded: readonly BoundedCount[];
  readonly #more = emptyCount();
  readonly #moreLabel: string;
  readonly #notSmall = emptyCount();

  public constructor(limits: readonly number[]) {
    this.#bounded = limits.map((most, index) => ({
      count: emptyCount(),
      label: boundedLabelOf(index === 0 ? undefined : limits.at(index - 1), most),
      most,
    }));
    this.#moreLabel = `more than ${String(Math.max(...limits))}`;
  }

  public add(value: null | number, { isSmall, isThin }: HeldFlags): void {
    const count =
      value === null
        ? this.#notSmall
        : (this.#bounded.find(({ most }) => value <= most)?.count ?? this.#more);
    count.held += 1;
    count.thin += isThin ? 1 : 0;
    count.small += isSmall ? 1 : 0;
  }
}

const contextBucketsOf = (limits: readonly number[]): Record<LoadingContext, SizeBuckets> => ({
  main: new SizeBuckets(limits),
  subagent: new SizeBuckets(limits),
});

const histogramOf = ({ main, subagent }: Record<LoadingContext, SizeBuckets>): SizeHistogram => ({
  main: main.buckets,
  subagent: subagent.buckets,
});

class SizeTally {
  public get sizes(): HeldSizes {
    return {
      characters: histogramOf(this.#buckets.characters),
      lines: histogramOf(this.#buckets.lines),
    };
  }

  readonly #buckets: Record<keyof ChangeSize, Record<LoadingContext, SizeBuckets>> = {
    characters: contextBucketsOf(SizeLimits.characters),
    lines: contextBucketsOf(SizeLimits.lines),
  };
  readonly #thin: ReadonlySet<string>;

  public constructor(library: readonly ILibraryRule[]) {
    this.#thin = new Set(library.flatMap(rule => (rule.card.isComplete ? [] : [rule.stem])));
  }

  public add(write: RecordedWrite, held: ReadonlySet<string>): void {
    if (held.size === 0) {
      return;
    }
    const size = write.changeSize;
    const isThin = this.#isThin(held);
    const flags = {
      isSmall:
        isThin &&
        size !== null &&
        size.lines <= SmallEditLimits.lines &&
        size.characters <= SmallEditLimits.characters,
      isThin,
    };
    const context = contextOf(write);
    this.#buckets.characters[context].add(size?.characters ?? null, flags);
    this.#buckets.lines[context].add(size?.lines ?? null, flags);
  }

  #isThin(held: ReadonlySet<string>): boolean {
    for (const stem of held) {
      if (this.#thin.has(stem)) {
        return true;
      }
    }
    return false;
  }
}

class ProposalTally {
  public get replay(): ProposalReplay {
    return {
      contexts: {
        after: {
          main: this.#contexts.after.main.size,
          subagent: this.#contexts.after.subagent.size,
        },
        before: {
          main: this.#contexts.before.main.size,
          subagent: this.#contexts.before.subagent.size,
        },
      },
      id: this.#proposal.id,
      matched: this.#matched,
      sample: [...this.#sample],
      stem: this.#proposal.stem,
      writes: { ...this.#writes },
    };
  }

  readonly #contexts: BeforeAfter<Record<LoadingContext, Set<string>>> = {
    after: { main: new Set(), subagent: new Set() },
    before: { main: new Set(), subagent: new Set() },
  };
  readonly #gates: GateTable;
  #matched = 0;
  readonly #options: LoadingReplayOptions;
  readonly #proposal: GateProposal;
  readonly #rule: ILibraryRule;
  readonly #sample: ReplaySample[] = [];
  #sampleSeen = 0;
  readonly #writes = { after: 0, before: 0 };

  public constructor(proposal: GateProposal, options: LoadingReplayOptions) {
    const rule = options.library.find(entry => entry.stem === proposal.stem);
    if (rule === undefined) {
      throw new RangeError(`Proposal ${proposal.id} names ${proposal.stem}, which no rule has.`);
    }
    this.#gates = proposal.appliedTo(GateTable.Production);
    this.#options = options;
    this.#proposal = proposal;
    this.#rule = rule;
  }

  public add(write: RecordedWrite, baseline: ReadonlySet<string>): void {
    const isMatched = this.#rule.matches(write.repoPath);
    if (!isMatched && !write.repoPath.endsWith(MarkdownExtension)) {
      return;
    }
    this.#matched += isMatched ? 1 : 0;
    const stem = this.#proposal.stem;
    const isHeldBefore = baseline.has(stem);
    const isHeldAfter = write
      .heldStemsIn({ gates: this.#gates, library: this.#options.library })
      .has(stem);
    const isPaid = !write.hasReadUnprompted(stem);
    if (isHeldBefore) {
      this.#writes.before += 1;
      if (isPaid) {
        this.#contexts.before[contextOf(write)].add(write.transcript);
      }
    }
    if (isHeldAfter) {
      this.#writes.after += 1;
      if (isPaid) {
        this.#contexts.after[contextOf(write)].add(write.transcript);
      }
    }
    if (isHeldBefore && !isHeldAfter) {
      this.#addSample(write);
    }
  }

  #addSample(write: RecordedWrite): void {
    const sample = write.sample;
    if (sample === null) {
      return;
    }
    this.#sampleSeen += 1;
    if (this.#sample.length < this.#options.sampleSize) {
      this.#sample.push(sample);
      return;
    }
    const slot = Math.floor(this.#options.random() * this.#sampleSeen);
    if (slot < this.#options.sampleSize) {
      this.#sample.splice(slot, 1, sample);
    }
  }
}

/**
 * Owns the replay of recorded writes against a set of proposed gate detectors.
 *
 * Of the writes it can judge, the replay also counts, for each agent name, those whose
 * production-held rules the context did not card, hold or read, and buckets the held ones by the
 * size of their change.
 */
export class LoadingReplay {
  public get summary(): LoadingReplaySummary {
    return {
      notJudged: this.#notJudged,
      proposals: this.#tallies.map(tally => tally.replay),
      sizes: this.#sizes.sizes,
      uncovered: [...this.#uncovered].map(([context, writes]) => ({ context, writes })),
      writes: this.#writes,
    };
  }

  readonly #library: readonly ILibraryRule[];
  #notJudged = 0;
  readonly #sizes: SizeTally;
  readonly #tallies: readonly ProposalTally[];
  readonly #uncovered = new Map<string, number>();
  #writes = 0;

  public constructor(options: LoadingReplayOptions) {
    this.#library = options.library;
    this.#sizes = new SizeTally(options.library);
    this.#tallies = options.proposals.map(proposal => new ProposalTally(proposal, options));
  }

  /**
   * Replays one recorded write against every proposal.
   *
   * A retried write is skipped, because it duplicates its retry. A write that
   * {@link RecordedWrite.isJudgeable} rules out is counted among the writes and those not judged,
   * and is replayed against nothing.
   */
  public add(write: RecordedWrite): void {
    if (write.isRetried) {
      return;
    }
    this.#writes += 1;
    if (!write.isJudgeable) {
      this.#notJudged += 1;
      return;
    }
    const baseline = write.heldStemsIn({ gates: GateTable.Production, library: this.#library });
    const isUncovered = write.uncoveredOf(baseline).length > 0;
    this.#uncovered.set(
      write.context,
      (this.#uncovered.get(write.context) ?? 0) + (isUncovered ? 1 : 0),
    );
    this.#sizes.add(write, baseline);
    for (const tally of this.#tallies) {
      tally.add(write, baseline);
    }
  }
}
