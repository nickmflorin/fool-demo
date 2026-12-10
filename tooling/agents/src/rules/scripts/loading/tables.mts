import type { DispatchRow } from './dispatches.mts';
import type { DispatchSpend, LoadingContext, LoadingTable } from './measure.mts';
import type {
  ActTally,
  DenialRuleTally,
  GateCostCountName,
  GateCostCounts,
  HoldTallies,
  LoadingAgentRow,
  RootTally,
} from './tallies.mts';

import { WriteGateDenialKind } from '../../hooks/write-scope-reminder/denial-reader.mts';

import { totalTokensOf } from './dispatches.mts';
import { spreadCells } from './spread.mts';
import { GateCostCountNames } from './tallies.mts';

export const LoadingTableFile = Object.freeze({
  Acts: 'acts.tsv',
  Agents: 'agents.tsv',
  Attachment: 'attachment.tsv',
  AttachmentRoots: 'attachment-roots.tsv',
  DenialRules: 'denial-rules.tsv',
  Denials: 'denials.tsv',
  Dispatches: 'dispatches.tsv',
  GateCost: 'gate-cost.tsv',
  Holds: 'holds.tsv',
  SpendByAgent: 'spend-by-agent.tsv',
} as const);

export type LoadingTableFile = (typeof LoadingTableFile)[keyof typeof LoadingTableFile];

export const LoadingColumn = Object.freeze({
  Advisories: 'advisories',
  Agent: 'agent',
  AheadCards: 'ahead_cards',
  AheadCardTokens: 'ahead_card_tokens',
  BothRoots: 'both_roots',
  CacheCreation: 'cache_creation',
  CacheRead: 'cache_read',
  Calls: 'calls',
  Cards: 'cards',
  CardTokens: 'card_tokens',
  Context: 'context',
  CutDenials: 'cut_denials',
  Denials: 'denials',
  DenialTurns: 'denial_turns',
  Dispatches: 'dispatches',
  Family: 'family',
  GateReadTokens: 'gate_read_tokens',
  GateReadTokensMax: 'gate_read_tokens_max',
  GateReadTokensP50: 'gate_read_tokens_p50',
  GateReadTokensP90: 'gate_read_tokens_p90',
  HeldTokens: 'held_tokens',
  Input: 'input',
  Kind: 'kind',
  LaterDenialTurns: 'later_denial_turns',
  Listings: 'listings',
  MainContexts: 'main_contexts',
  MainReadAfter: 'main_read_after',
  MainRoot: 'main_root',
  Name: 'name',
  OtherRoot: 'other_root',
  Output: 'output',
  OverBudgetDenials: 'over_budget_denials',
  /**
   * The count of carried cards whose rule is already in the agent's preloaded bundle.
   */
  PreloadedRepeatCards: 'preloaded_repeat_cards',
  PreloadedRepeatCardTokens: 'preloaded_repeat_card_tokens',
  ReferencedCards: 'referenced_cards',
  /**
   * The count of carried cards whose rule a denial in an earlier turn already carried.
   */
  RepeatedCards: 'repeated_cards',
  Resumed: 'resumed',
  Roots: 'roots',
  Rule: 'rule',
  RuleReadTokens: 'rule_read_tokens',
  Rules: 'rules',
  Session: 'session',
  SiblingCards: 'sibling_cards',
  SiblingCardTokens: 'sibling_card_tokens',
  SingleRuleDenials: 'single_rule_denials',
  SingleRuleTurns: 'single_rule_turns',
  Started: 'started',
  StartingContextTokens: 'starting_context_tokens',
  StartRoot: 'start_root',
  SubagentContexts: 'subagent_contexts',
  SubagentReadAfter: 'subagent_read_after',
  Tokens: 'tokens',
  TokensMax: 'tokens_max',
  TokensP50: 'tokens_p50',
  TokensP90: 'tokens_p90',
  ToolCalls: 'tool_calls',
  ToolCallsMax: 'tool_calls_max',
  ToolCallsP50: 'tool_calls_p50',
  ToolCallsP90: 'tool_calls_p90',
  Transcripts: 'transcripts',
  WallSeconds: 'wall_seconds',
  WallSecondsMax: 'wall_seconds_max',
  WallSecondsP50: 'wall_seconds_p50',
  WallSecondsP90: 'wall_seconds_p90',
} as const);

export type LoadingColumn = (typeof LoadingColumn)[keyof typeof LoadingColumn];

export const DispatchResumption = Object.freeze({ Fresh: 'fresh', Resumed: 'resumed' } as const);

export type DispatchResumption = (typeof DispatchResumption)[keyof typeof DispatchResumption];

export const UnknownCell = 'unknown';

const GateCostColumns = {
  aheadCards: LoadingColumn.AheadCards,
  aheadCardTokens: LoadingColumn.AheadCardTokens,
  cards: LoadingColumn.Cards,
  cardTokens: LoadingColumn.CardTokens,
  cutDenials: LoadingColumn.CutDenials,
  denials: LoadingColumn.Denials,
  denialTurns: LoadingColumn.DenialTurns,
  laterDenialTurns: LoadingColumn.LaterDenialTurns,
  overBudgetDenials: LoadingColumn.OverBudgetDenials,
  preloadedRepeatCards: LoadingColumn.PreloadedRepeatCards,
  preloadedRepeatCardTokens: LoadingColumn.PreloadedRepeatCardTokens,
  referencedCards: LoadingColumn.ReferencedCards,
  repeatedCards: LoadingColumn.RepeatedCards,
  siblingCards: LoadingColumn.SiblingCards,
  siblingCardTokens: LoadingColumn.SiblingCardTokens,
  singleRuleDenials: LoadingColumn.SingleRuleDenials,
  singleRuleTurns: LoadingColumn.SingleRuleTurns,
} as const satisfies Record<GateCostCountName, LoadingColumn>;

/**
 * Builds the gate-cost table, with one row for each kind of context.
 */
export const gateCostTableOf = (
  counts: Readonly<Record<LoadingContext, GateCostCounts>>,
): LoadingTable => ({
  file: LoadingTableFile.GateCost,
  header: [LoadingColumn.Context, ...GateCostCountNames.map(name => GateCostColumns[name])],
  rows: Object.entries(counts).map(([context, row]) => [
    context,
    ...GateCostCountNames.map(name => row[name]),
  ]),
});

/**
 * Defines the tallies, the lookups and the finished gate-cost table the loading measure's tables
 * are built from.
 */
export interface LoadingTableFacts {
  readonly acts: ReadonlyMap<string, ActTally>;
  readonly agents: readonly LoadingAgentRow[];
  readonly attachmentRows: readonly (readonly (number | string)[])[];
  readonly cardTokensOf: (stem: string) => number;
  readonly denialRules: ReadonlyMap<string, DenialRuleTally>;
  readonly denials: ReadonlyMap<string, number>;
  readonly dispatches: readonly DispatchRow[];
  readonly gateCostTable: LoadingTable;
  readonly holds: HoldTallies;
  readonly roots: ReadonlyMap<string, RootTally>;
  readonly spend: readonly DispatchSpend[];
  readonly tokensOf: (stem: string) => number;
}

/**
 * Builds the tables the loading measure writes out of its tallies, with the gate-cost table as it
 * was given.
 */
export const loadingTablesOf = (facts: LoadingTableFacts): readonly LoadingTable[] => [
  {
    file: LoadingTableFile.Attachment,
    header: [
      LoadingColumn.Session,
      LoadingColumn.Context,
      LoadingColumn.Agent,
      LoadingColumn.Started,
      LoadingColumn.StartRoot,
      LoadingColumn.Rules,
      LoadingColumn.Tokens,
      LoadingColumn.Roots,
    ],
    rows: facts.attachmentRows,
  },
  {
    file: LoadingTableFile.Agents,
    header: [
      LoadingColumn.Session,
      LoadingColumn.Agent,
      LoadingColumn.Started,
      LoadingColumn.Calls,
      LoadingColumn.StartingContextTokens,
      LoadingColumn.RuleReadTokens,
      LoadingColumn.Denials,
      LoadingColumn.Advisories,
    ],
    rows: facts.agents.map(row => [
      row.session,
      row.agent,
      row.startedAt ?? '',
      row.calls,
      row.startingContextTokens ?? UnknownCell,
      row.ruleReadTokens,
      row.denials,
      row.advisories,
    ]),
  },
  {
    file: LoadingTableFile.AttachmentRoots,
    header: [
      LoadingColumn.StartRoot,
      LoadingColumn.Context,
      LoadingColumn.Transcripts,
      LoadingColumn.MainRoot,
      LoadingColumn.OtherRoot,
      LoadingColumn.BothRoots,
    ],
    rows: [...facts.roots.values()].map(tally => [
      tally.startRoot,
      tally.context,
      tally.transcripts,
      tally.mainRoot,
      tally.otherRoot,
      tally.both,
    ]),
  },
  {
    file: LoadingTableFile.Denials,
    header: [LoadingColumn.Kind, LoadingColumn.Denials],
    rows: [...facts.denials],
  },
  {
    file: LoadingTableFile.DenialRules,
    header: [LoadingColumn.Kind, LoadingColumn.Rule, LoadingColumn.Tokens, LoadingColumn.Listings],
    rows: [...facts.denialRules.values()]
      .map(
        tally =>
          [
            tally.kind,
            tally.stem,
            tally.kind === WriteGateDenialKind.Card
              ? facts.cardTokensOf(tally.stem)
              : facts.tokensOf(tally.stem),
            tally.count,
          ] as const,
      )
      .toSorted((left, right) => right[3] * right[2] - left[3] * left[2]),
  },
  {
    file: LoadingTableFile.Holds,
    header: [
      LoadingColumn.Rule,
      LoadingColumn.Tokens,
      LoadingColumn.MainContexts,
      LoadingColumn.SubagentContexts,
      LoadingColumn.MainReadAfter,
      LoadingColumn.SubagentReadAfter,
      LoadingColumn.HeldTokens,
    ],
    rows: [...facts.holds]
      .map(([stem, tally]) => {
        const tokens = facts.tokensOf(stem);
        return [
          stem,
          tokens,
          tally.main.contexts,
          tally.subagent.contexts,
          tally.main.readAfter,
          tally.subagent.readAfter,
          (tally.main.contexts + tally.subagent.contexts) * tokens,
        ] as const;
      })
      .toSorted((left, right) => right[6] - left[6]),
  },
  {
    file: LoadingTableFile.Acts,
    header: [
      LoadingColumn.Context,
      LoadingColumn.Family,
      LoadingColumn.Name,
      LoadingColumn.Transcripts,
      LoadingColumn.Calls,
    ],
    rows: [...facts.acts.values()]
      .toSorted((left, right) => right.transcripts - left.transcripts)
      .map(tally => [tally.context, tally.family, tally.name, tally.transcripts, tally.calls]),
  },
  {
    file: LoadingTableFile.Dispatches,
    header: [
      LoadingColumn.Session,
      LoadingColumn.Agent,
      LoadingColumn.Resumed,
      LoadingColumn.Tokens,
      LoadingColumn.Input,
      LoadingColumn.CacheRead,
      LoadingColumn.CacheCreation,
      LoadingColumn.Output,
      LoadingColumn.WallSeconds,
      LoadingColumn.ToolCalls,
      LoadingColumn.GateReadTokens,
    ],
    rows: facts.dispatches.map(row => [
      row.session,
      row.agent,
      row.isResumed ? DispatchResumption.Resumed : DispatchResumption.Fresh,
      totalTokensOf(row.usage),
      row.usage.input,
      row.usage.cacheRead,
      row.usage.cacheCreation,
      row.usage.output,
      row.wallSeconds,
      row.toolCalls,
      row.gateReadTokens,
    ]),
  },
  {
    file: LoadingTableFile.SpendByAgent,
    header: [
      LoadingColumn.Agent,
      LoadingColumn.Resumed,
      LoadingColumn.Dispatches,
      LoadingColumn.TokensP50,
      LoadingColumn.TokensP90,
      LoadingColumn.TokensMax,
      LoadingColumn.WallSecondsP50,
      LoadingColumn.WallSecondsP90,
      LoadingColumn.WallSecondsMax,
      LoadingColumn.ToolCallsP50,
      LoadingColumn.ToolCallsP90,
      LoadingColumn.ToolCallsMax,
      LoadingColumn.GateReadTokensP50,
      LoadingColumn.GateReadTokensP90,
      LoadingColumn.GateReadTokensMax,
    ],
    rows: facts.spend.map(spend => [
      spend.agent,
      spend.isResumed ? DispatchResumption.Resumed : DispatchResumption.Fresh,
      spend.dispatches,
      ...spreadCells(spend.tokens),
      ...spreadCells(spend.wallSeconds),
      ...spreadCells(spend.toolCalls),
      ...spreadCells(spend.gateReadTokens),
    ]),
  },
  facts.gateCostTable,
];
