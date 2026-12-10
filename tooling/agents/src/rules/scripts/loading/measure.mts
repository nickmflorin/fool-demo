import { ManagedWorktreesPrefix } from '@tooling/monorepo/config/paths';
import type { LocatedTranscriptDenial, SessionTranscript } from '@tooling/monorepo/model';

import type { DispatchRow } from './dispatches.mts';
import type {
  ActTally,
  DenialRuleTally,
  GateCostCounts,
  HoldTallies,
  LoadingAgentRow,
  RootTally,
} from './tallies.mts';

import {
  WriteGateDenialKind,
  WriteGateDenialReader,
  WriteHoldingDenialKinds,
} from '../../hooks/write-scope-reminder/denial-reader.mts';

import { actsOf } from './acts.mts';
import { spendOf, wallSecondsOf } from './dispatches.mts';
import { GateCostTally } from './gate-cost.mts';
import { spreadOf } from './spread.mts';
import { loadingTablesOf } from './tables.mts';
import { writeLinesOf } from './writes.mts';

/**
 * Defines whether a transcript is the main thread's or a subagent's.
 */
export const LoadingContext = Object.freeze({ Main: 'main', Subagent: 'subagent' } as const);

export type LoadingContext = (typeof LoadingContext)[keyof typeof LoadingContext];

/**
 * Defines the kind of checkout a session started in.
 *
 * The kind is read from the first `cwd` the transcript records rather than from the transcript's
 * project directory, which records where the session ended up and not where it started.
 */
export const StartRoot = Object.freeze({
  MainCheckout: 'main-checkout',
  Worktree: 'worktree',
} as const);

export type StartRoot = (typeof StartRoot)[keyof typeof StartRoot];

/**
 * Defines the checkout and the rule and card sizes a {@link LoadingTally} measures against.
 */
export interface LoadingMeasureOptions {
  /**
   * The token size of each rule's requirements card by stem.
   */
  readonly cardTokens: ReadonlyMap<string, number>;
  readonly checkoutRoot: string;
  /**
   * The token size of each rule by stem, covering the local corpus too so that holds on `.local.`
   * rules are not scored 0.
   */
  readonly ruleTokens: ReadonlyMap<string, number>;
}

/**
 * Defines one tab-separated table of a measurement, with the file it is written to.
 */
export interface LoadingTable {
  readonly file: string;
  readonly header: readonly string[];
  readonly rows: readonly (readonly (number | string)[])[];
}

/**
 * Defines the median, 90th percentile and maximum of a set of measurements.
 */
export interface Spread {
  readonly max: number;
  readonly median: number;
  /**
   * The sorted element at floor((n - 1) x share), the convention the hand-run audit used, so totals
   * stay comparable with it.
   */
  readonly p90: number;
}

/**
 * Defines the spend of the dispatches of one agent type, fresh or resumed.
 *
 * Resumed dispatches are kept apart because a resume replays its context.
 */
export interface DispatchSpend {
  readonly agent: string;
  readonly dispatches: number;
  readonly gateReadTokens: Spread;
  readonly isResumed: boolean;
  readonly tokens: Spread;
  readonly toolCalls: Spread;
  readonly wallSeconds: Spread;
}

/**
 * Defines what a measurement run reports to the console and writes to `summary.json`.
 */
export interface LoadingSummary {
  readonly agents: readonly LoadingAgentRow[];
  readonly attachmentTokens: Record<LoadingContext, Spread>;
  readonly denials: readonly (readonly [kind: WriteGateDenialKind, count: number])[];
  readonly gateCost: Record<LoadingContext, GateCostCounts>;
  readonly heldCardReadTokens: Record<LoadingContext, number>;
  readonly heldCardTokens: Record<LoadingContext, number>;
  readonly heldContexts: Record<LoadingContext, number>;
  readonly heldReadTokens: Record<LoadingContext, number>;
  readonly heldTokens: Record<LoadingContext, number>;
  readonly rulesPerGate: Spread;
  readonly spend: readonly DispatchSpend[];
  readonly transcripts: Record<LoadingContext, number>;
  /**
   * The stems of the cards, carried or held, that have no current size and so count as zero tokens,
   * in name order.
   */
  readonly unpricedCardStems: readonly string[];
  readonly writes: number;
}

interface AttachmentFacts {
  readonly context: LoadingContext;
  readonly startRoot: StartRoot;
}

interface HeldTallyFacts {
  readonly context: LoadingContext;
  readonly first: ReadonlyMap<string, number>;
  readonly tallies: HoldTallies;
}

interface HeldPriceFacts {
  readonly price: (stem: string) => number;
  readonly readAfter: boolean;
  readonly tallies: HoldTallies;
}

interface HoldFacts {
  readonly context: LoadingContext;
  readonly denials: readonly LocatedTranscriptDenial<WriteGateDenialKind>[];
}

const DenialKinds = Object.values(WriteGateDenialKind);

const contextOf = (transcript: SessionTranscript): LoadingContext =>
  transcript.isSubagent ? LoadingContext.Subagent : LoadingContext.Main;

/**
 * Defines the worktrees directory as Claude Code writes it into the name of a projects directory.
 *
 * Claude Code names a transcript's directory after the session's working directory with every
 * character outside letters and digits replaced by a hyphen, so a worktree session is filed under a
 * name carrying `--claude-worktrees-` and never under a path carrying `/.claude/worktrees/`.
 */
const EncodedWorktreesInfix = `-${ManagedWorktreesPrefix.replaceAll(/[^a-zA-Z\d]/g, '-')}`;

const startRootOf = ({ path, startDirectory }: SessionTranscript): StartRoot => {
  const isInWorktree =
    startDirectory === null
      ? path.includes(EncodedWorktreesInfix)
      : startDirectory.includes(`/${ManagedWorktreesPrefix}`);
  return isInWorktree ? StartRoot.Worktree : StartRoot.MainCheckout;
};

const callOf = ({ line, toolUseId }: LocatedTranscriptDenial<WriteGateDenialKind>): string =>
  toolUseId ?? String(line);

const isUnheldAdvisory = (
  denial: LocatedTranscriptDenial<WriteGateDenialKind>,
  heldCalls: ReadonlySet<string>,
): boolean => {
  switch (denial.kind) {
    case WriteGateDenialKind.Advisory:
      return !heldCalls.has(callOf(denial));
    case WriteGateDenialKind.Card:
    case WriteGateDenialKind.Degraded:
    case WriteGateDenialKind.Gate:
    case WriteGateDenialKind.ProseDeferred:
    case WriteGateDenialKind.ProseOnly:
    case WriteGateDenialKind.Scope:
      return false;
  }
};

const increment = (counts: Map<string, number>, key: string): void => {
  counts.set(key, (counts.get(key) ?? 0) + 1);
};

/**
 * Owns the running tallies of a loading measurement across the transcripts added to it, counting
 * each hold once per context.
 */
export class LoadingTally {
  public get summary(): LoadingSummary {
    return {
      agents: [...this.#agents],
      attachmentTokens: {
        main: spreadOf(this.#attachmentTokens.main),
        subagent: spreadOf(this.#attachmentTokens.subagent),
      },
      denials: DenialKinds.map(kind => [kind, this.#denials.get(kind) ?? 0] as const),
      gateCost: this.#gateCost.summary,
      heldCardReadTokens: {
        main: this.#heldTokensOf(LoadingContext.Main, {
          price: stem => this.#tokensOf(stem),
          readAfter: true,
          tallies: this.#cardHolds,
        }),
        subagent: this.#heldTokensOf(LoadingContext.Subagent, {
          price: stem => this.#tokensOf(stem),
          readAfter: true,
          tallies: this.#cardHolds,
        }),
      },
      heldCardTokens: {
        main: this.#heldTokensOf(LoadingContext.Main, {
          price: stem => this.#cardTokensOf(stem),
          readAfter: false,
          tallies: this.#cardHolds,
        }),
        subagent: this.#heldTokensOf(LoadingContext.Subagent, {
          price: stem => this.#cardTokensOf(stem),
          readAfter: false,
          tallies: this.#cardHolds,
        }),
      },
      heldContexts: { ...this.#heldContexts },
      heldReadTokens: {
        main: this.#heldTokensOf(LoadingContext.Main, {
          price: stem => this.#tokensOf(stem),
          readAfter: true,
          tallies: this.#holds,
        }),
        subagent: this.#heldTokensOf(LoadingContext.Subagent, {
          price: stem => this.#tokensOf(stem),
          readAfter: true,
          tallies: this.#holds,
        }),
      },
      heldTokens: {
        main: this.#heldTokensOf(LoadingContext.Main, {
          price: stem => this.#tokensOf(stem),
          readAfter: false,
          tallies: this.#holds,
        }),
        subagent: this.#heldTokensOf(LoadingContext.Subagent, {
          price: stem => this.#tokensOf(stem),
          readAfter: false,
          tallies: this.#holds,
        }),
      },
      rulesPerGate: spreadOf(this.#rulesPerGate),
      spend: spendOf(this.#dispatches),
      transcripts: { ...this.#transcripts },
      unpricedCardStems: this.#unpricedCardStems(),
      writes: this.#writes,
    };
  }

  public get tables(): readonly LoadingTable[] {
    return loadingTablesOf({
      acts: this.#acts,
      agents: this.#agents,
      attachmentRows: this.#attachmentRows,
      cardTokensOf: stem => this.#cardTokensOf(stem),
      denialRules: this.#denialRules,
      denials: this.#denials,
      dispatches: this.#dispatches,
      gateCostTable: this.#gateCost.table,
      holds: this.#holds,
      roots: this.#roots,
      spend: spendOf(this.#dispatches),
      tokensOf: stem => this.#tokensOf(stem),
    });
  }
  readonly #acts = new Map<string, ActTally>();
  readonly #agents: LoadingAgentRow[] = [];
  readonly #attachmentRows: (readonly (number | string)[])[] = [];
  readonly #attachmentTokens: Record<LoadingContext, number[]> = { main: [], subagent: [] };
  readonly #cardHolds: HoldTallies = new Map();
  readonly #denialRules = new Map<string, DenialRuleTally>();
  readonly #denials = new Map<string, number>();
  readonly #dispatches: DispatchRow[] = [];
  readonly #gateCost: GateCostTally;
  readonly #heldContexts: Record<LoadingContext, number> = { main: 0, subagent: 0 };
  readonly #holds: HoldTallies = new Map();
  readonly #options: LoadingMeasureOptions;
  readonly #roots = new Map<string, RootTally>();
  readonly #rulesPerGate: number[] = [];
  readonly #transcripts: Record<LoadingContext, number> = { main: 0, subagent: 0 };
  #writes = 0;

  public constructor(options: LoadingMeasureOptions) {
    this.#options = options;
    this.#gateCost = new GateCostTally(options);
  }

  /**
   * Adds one transcript to the tallies and returns the lines for each write it made.
   *
   * The write lines are returned so the caller appends them per transcript, because `writes.jsonl`
   * reaches about 46 MB.
   *
   * Each write line separates the reads the gate prompted from voluntary ones, so that a replay
   * does not count a read the current gate caused as releasing a later write, and it lists the
   * stems whose cards the context had received before the write.
   *
   * A card denial's stems count as received only from the first later assistant message, because
   * Claude Code can write the sibling calls of the denying message after the denial's result, and
   * the model composed those siblings before it saw the cards.
   *
   * A denied write is left out of the lines and of the count, because a missing `originalFile`
   * cannot mark a denial: a landed edit can lack it too, so a denied attempt with no identical
   * retry would replay as a landed write.
   */
  public add(transcript: SessionTranscript): string[] {
    const context = contextOf(transcript);
    const startRoot = startRootOf(transcript);
    this.#transcripts[context] += 1;
    const denials = transcript.denials(WriteGateDenialReader);
    const gateReads = this.#addHolds(transcript, { context, denials });
    this.#gateCost.add(transcript, { context, denials });
    this.#addAttachment(transcript, { context, startRoot });
    this.#addActs(transcript, context);
    this.#addAgent(transcript, denials);
    this.#addDispatches(transcript, gateReads);
    const lines = writeLinesOf(transcript, {
      checkoutRoot: this.#options.checkoutRoot,
      denials,
      startRoot,
    });
    this.#writes += lines.length;
    return lines;
  }

  #addActs(transcript: SessionTranscript, context: LoadingContext): void {
    const calls = new Map<string, ActTally>();
    for (const use of transcript.toolUses) {
      for (const [family, name] of actsOf(use)) {
        const key = `${context}\t${family}\t${name}`;
        const tally = calls.get(key) ?? { calls: 0, context, family, name, transcripts: 1 };
        tally.calls += 1;
        calls.set(key, tally);
      }
    }
    for (const [key, tally] of calls) {
      const total = this.#acts.get(key) ?? { ...tally, calls: 0, transcripts: 0 };
      total.calls += tally.calls;
      total.transcripts += 1;
      this.#acts.set(key, total);
    }
  }

  #addAgent(
    transcript: SessionTranscript,
    denials: readonly LocatedTranscriptDenial<WriteGateDenialKind>[],
  ): void {
    const held = denials.filter(denial => WriteHoldingDenialKinds.has(denial.kind));
    const heldCalls = new Set(held.map(denial => callOf(denial)));
    this.#agents.push({
      advisories: denials.filter(denial => isUnheldAdvisory(denial, heldCalls)).length,
      agent: transcript.contextName,
      calls: transcript.toolUses.length,
      denials: held.length,
      ruleReadTokens: transcript.ruleReads.reduce(
        (sum, read) => sum + (read.isFull ? this.#tokensOf(read.stem) : 0),
        0,
      ),
      session: transcript.sessionId,
      startedAt: transcript.startedAt,
      startingContextTokens: transcript.startingContextTokens,
    });
  }

  #addAttachment(transcript: SessionTranscript, { context, startRoot }: AttachmentFacts): void {
    const attachments = transcript.attachments;
    const stems = new Set(attachments.map(attachment => attachment.stem));
    const roots = new Set(attachments.map(attachment => attachment.root));
    const tokens = [...stems].reduce((sum, stem) => sum + this.#tokensOf(stem), 0);
    if (stems.size > 0) {
      this.#attachmentTokens[context].push(tokens);
    }
    this.#attachmentRows.push([
      transcript.sessionId,
      context,
      transcript.contextName,
      transcript.startedAt ?? '',
      startRoot,
      stems.size,
      tokens,
      roots.size,
    ]);
    const key = `${startRoot}\t${context}`;
    const tally = this.#roots.get(key) ?? {
      both: 0,
      context,
      mainRoot: 0,
      otherRoot: 0,
      startRoot,
      transcripts: 0,
    };
    const hasMainRoot = roots.has(this.#options.checkoutRoot);
    const hasOtherRoot = [...roots].some(root => root !== this.#options.checkoutRoot);
    tally.transcripts += 1;
    tally.mainRoot += hasMainRoot ? 1 : 0;
    tally.otherRoot += hasOtherRoot ? 1 : 0;
    tally.both += hasMainRoot && hasOtherRoot ? 1 : 0;
    this.#roots.set(key, tally);
  }

  #addDispatches(transcript: SessionTranscript, gateReads: ReadonlyMap<number, number>): void {
    for (const dispatch of transcript.dispatches) {
      this.#dispatches.push({
        agent: transcript.contextName,
        gateReadTokens: [...gateReads]
          .filter(([line]) => line >= dispatch.firstLine && line <= dispatch.lastLine)
          .reduce((sum, [, tokens]) => sum + tokens, 0),
        isResumed: dispatch.isResumed,
        session: transcript.sessionId,
        toolCalls: dispatch.toolCalls,
        usage: dispatch.usage,
        wallSeconds: wallSecondsOf(dispatch),
      });
    }
  }

  #addHolds(transcript: SessionTranscript, { context, denials }: HoldFacts): Map<number, number> {
    const firstHold = new Map<string, number>();
    const firstCardHold = new Map<string, number>();
    for (const denial of denials) {
      increment(this.#denials, denial.kind);
      for (const stem of denial.rules) {
        const key = `${denial.kind}\t${stem}`;
        const tally = this.#denialRules.get(key) ?? { count: 0, kind: denial.kind, stem };
        tally.count += 1;
        this.#denialRules.set(key, tally);
      }
      if (denial.kind === WriteGateDenialKind.Gate || denial.kind === WriteGateDenialKind.Card) {
        const first = denial.kind === WriteGateDenialKind.Card ? firstCardHold : firstHold;
        this.#rulesPerGate.push(denial.rules.length);
        for (const stem of denial.rules) {
          first.set(stem, Math.min(first.get(stem) ?? denial.line, denial.line));
        }
      }
    }
    if (firstHold.size === 0 && firstCardHold.size === 0) {
      return new Map();
    }
    this.#heldContexts[context] += 1;
    return new Map([
      ...this.#tallyHolds(transcript, { context, first: firstHold, tallies: this.#holds }),
      ...this.#tallyHolds(transcript, { context, first: firstCardHold, tallies: this.#cardHolds }),
    ]);
  }

  #cardTokensOf(stem: string): number {
    return this.#options.cardTokens.get(stem) ?? 0;
  }

  #heldTokensOf(context: LoadingContext, { price, readAfter, tallies }: HeldPriceFacts): number {
    return [...tallies].reduce(
      (sum, [stem, tally]) =>
        sum + (readAfter ? tally[context].readAfter : tally[context].contexts) * price(stem),
      0,
    );
  }

  #tallyHolds(
    transcript: SessionTranscript,
    { context, first, tallies }: HeldTallyFacts,
  ): Map<number, number> {
    const gateReads = transcript.ruleReads.filter(read => {
      const held = first.get(read.stem);
      return read.isFull && held !== undefined && read.line > held;
    });
    const readStems = new Set(gateReads.map(read => read.stem));
    for (const stem of first.keys()) {
      const tally = tallies.get(stem) ?? {
        main: { contexts: 0, readAfter: 0 },
        subagent: { contexts: 0, readAfter: 0 },
      };
      tally[context].contexts += 1;
      tally[context].readAfter += readStems.has(stem) ? 1 : 0;
      tallies.set(stem, tally);
    }
    return new Map(gateReads.map(read => [read.line, this.#tokensOf(read.stem)]));
  }

  #tokensOf(stem: string): number {
    return this.#options.ruleTokens.get(stem) ?? 0;
  }

  #unpricedCardStems(): string[] {
    return [...new Set([...this.#gateCost.unpricedStems, ...this.#cardHolds.keys()])]
      .filter(stem => !this.#options.cardTokens.has(stem))
      .toSorted((left, right) => left.localeCompare(right));
  }
}
