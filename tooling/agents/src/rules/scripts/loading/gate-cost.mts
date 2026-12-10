import { DenialByteBudget } from '@tooling/monorepo/config/write-gate';
import type {
  LocatedTranscriptDenial,
  SessionTranscript,
  TranscriptDenialCard,
} from '@tooling/monorepo/model';

import type { LoadingContext, LoadingMeasureOptions, LoadingTable } from './measure.mts';
import type { GateCostCounts } from './tallies.mts';
import type { WriteGateDenialKind } from '../../hooks/write-scope-reminder/denial-reader.mts';

import { RuleHoldingDenialKinds } from '../../hooks/write-scope-reminder/denial-reader.mts';

import { gateCostTableOf } from './tables.mts';
import { GateCostCountNames } from './tallies.mts';

type GateDenial = LocatedTranscriptDenial<WriteGateDenialKind>;

type GateTurn = readonly GateDenial[];

interface CarriedCard extends Pick<TranscriptDenialCard, 'isAhead'> {
  readonly isPreloaded: boolean;
  readonly isRepeated: boolean;
  readonly isSibling: boolean;
  readonly tokens: number;
}

interface GateCostFacts {
  readonly cards: readonly CarriedCard[];
  readonly turns: readonly GateTurn[];
}

const tokensIn = (cards: readonly CarriedCard[]): number =>
  cards.reduce((sum, card) => sum + card.tokens, 0);

const holdsOneRule = (denial: GateDenial): boolean => denial.count === 1;

const isOverBudget = ({ carried }: GateDenial): boolean =>
  (carried?.cards.reduce((sum, card) => sum + card.bytes, 0) ?? 0) > DenialByteBudget;

const countsOf = ({ cards, turns }: GateCostFacts): GateCostCounts => {
  const denials = turns.flat();
  const aheadCards = cards.filter(card => card.isAhead);
  const siblingCards = cards.filter(card => card.isSibling);
  const preloadedRepeatCards = cards.filter(card => card.isPreloaded);
  return {
    aheadCards: aheadCards.length,
    aheadCardTokens: tokensIn(aheadCards),
    cards: cards.length,
    cardTokens: tokensIn(cards),
    cutDenials: denials.filter(denial => denial.carried?.isCut).length,
    denials: denials.length,
    denialTurns: turns.length,
    laterDenialTurns: Math.max(turns.length - 1, 0),
    overBudgetDenials: denials.filter(isOverBudget).length,
    preloadedRepeatCards: preloadedRepeatCards.length,
    preloadedRepeatCardTokens: tokensIn(preloadedRepeatCards),
    referencedCards: denials.reduce(
      (sum, denial) => sum + (denial.carried?.referenced.length ?? 0),
      0,
    ),
    repeatedCards: cards.filter(card => card.isRepeated).length,
    siblingCards: siblingCards.length,
    siblingCardTokens: tokensIn(siblingCards),
    singleRuleDenials: denials.filter(holdsOneRule).length,
    singleRuleTurns: turns.filter(turn => turn.every(holdsOneRule)).length,
  };
};

const zeroCounts = (): GateCostCounts => countsOf({ cards: [], turns: [] });

interface GateCostAddOptions {
  readonly context: LoadingContext;
  readonly denials: readonly GateDenial[];
}

/**
 * Owns the gate-cost counts of a loading measurement for each kind of context, across the
 * transcripts added to it.
 */
export class GateCostTally {
  public get summary(): Record<LoadingContext, GateCostCounts> {
    return { main: { ...this.#counts.main }, subagent: { ...this.#counts.subagent } };
  }

  public get table(): LoadingTable {
    return gateCostTableOf(this.summary);
  }

  /**
   * The stems of the carried cards with no current size, each counted as zero tokens, such as a
   * card whose rule was renamed or removed after the transcript recorded it.
   */
  public get unpricedStems(): string[] {
    return [...this.#unpricedStems];
  }

  readonly #cardTokens: LoadingMeasureOptions['cardTokens'];
  readonly #counts: Record<LoadingContext, GateCostCounts> = {
    main: zeroCounts(),
    subagent: zeroCounts(),
  };
  readonly #unpricedStems = new Set<string>();

  public constructor({ cardTokens }: Pick<LoadingMeasureOptions, 'cardTokens'>) {
    this.#cardTokens = cardTokens;
  }

  public add(transcript: SessionTranscript, { context, denials }: GateCostAddOptions): void {
    const turns = [
      ...Map.groupBy(
        denials.filter(denial => RuleHoldingDenialKinds.has(denial.kind)),
        denial => denial.messageId ?? denial,
      ).values(),
    ];
    const added = countsOf({
      cards: this.#carriedCardsOf(turns, new Set(transcript.preloadedCards.map(card => card.stem))),
      turns,
    });
    for (const name of GateCostCountNames) {
      this.#counts[context][name] += added[name];
    }
  }

  #carriedCardsOf(turns: readonly GateTurn[], preloadedStems: ReadonlySet<string>): CarriedCard[] {
    const earlierTurnStems = new Set<string>();
    return turns.flatMap(turn => {
      const sameTurnStems = new Set<string>();
      const carried = turn.flatMap(denial => {
        const cards = denial.carried?.cards ?? [];
        const described = cards.map(({ isAhead, stem }) => ({
          isAhead,
          isPreloaded: preloadedStems.has(stem),
          isRepeated: earlierTurnStems.has(stem),
          isSibling: sameTurnStems.has(stem),
          tokens: this.#tokensOf(stem),
        }));
        for (const { stem } of cards) {
          sameTurnStems.add(stem);
        }
        return described;
      });
      for (const stem of sameTurnStems) {
        earlierTurnStems.add(stem);
      }
      return carried;
    });
  }

  #tokensOf(stem: string): number {
    const tokens = this.#cardTokens.get(stem);
    if (tokens === undefined) {
      this.#unpricedStems.add(stem);
      return 0;
    }
    return tokens;
  }
}
