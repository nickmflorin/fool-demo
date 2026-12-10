import type { ILibraryRule, IRequirementsCard, WritingContext } from '@tooling/monorepo/model';
import { Lazy, RequirementsCard, SessionTranscript } from '@tooling/monorepo/model';

import type { BundleReleaseOptions } from './bundle-release.mts';
import type { SentinelOptions } from '../../sessions/index.mts';

import { releasePreloadedBundle } from './bundle-release.mts';
import {
  canRecord,
  pendingCardsOf,
  recordCarded,
  recordPendingCard,
  wasCarded,
} from './read-sentinels.mts';

type CardIdentity = Pick<IRequirementsCard, 'bodyDigest' | 'stem'>;

/**
 * Defines a full read of a requirements card file, as {@link recordCardFileRead} takes it.
 */
export interface CardFileRead {
  readonly stem: string;
  readonly text: string | undefined;
}

/**
 * Records the card a requirements card file holds as delivered to the context that read the file.
 *
 * A file that could not be read, or that holds no card body, records nothing.
 */
export const recordCardFileRead = (
  { stem, text }: CardFileRead,
  sentinels: SentinelOptions,
): void => {
  const digest = text === undefined ? null : RequirementsCard.bodyDigestOf(text);
  if (digest !== null) {
    recordCarded({ bodyDigest: digest, stem }, sentinels);
  }
};

/**
 * Defines the context and the denied call {@link recordPendingCards} records cards against.
 */
export interface RecordPendingCardsOptions {
  readonly sentinels: SentinelOptions;
  readonly toolUseId: string | undefined;
}

/**
 * Records each card a denial carries as pending delivery against the denied call's tool-use id.
 *
 * A call with no tool-use id records nothing.
 */
export const recordPendingCards = (
  cards: readonly CardIdentity[],
  { sentinels, toolUseId }: RecordPendingCardsOptions,
): void => {
  if (toolUseId === undefined || toolUseId === '') {
    return;
  }
  for (const card of cards) {
    recordPendingCard(card, { ...sentinels, toolUseId });
  }
};

/**
 * Defines the context, as a hook payload names it, whose transcript a card's delivery is read from.
 */
export interface CardDeliveryContext {
  readonly agentId: string | undefined;
  readonly transcriptPath: string | undefined;
}

/**
 * Builds the deferred transcript of the context a hook ran in, which is `undefined` where the
 * payload names no transcript.
 */
export const deliveryTranscriptOf = ({
  agentId,
  transcriptPath,
}: CardDeliveryContext): Lazy<SessionTranscript | undefined> =>
  new Lazy(() =>
    transcriptPath === undefined || transcriptPath === ''
      ? undefined
      : SessionTranscript.ofContext({ agentId, transcriptPath }),
  );

/**
 * Defines what {@link releaseAgentBundle} needs to release an agent's preloaded bundle.
 */
export interface ReleaseAgentBundleOptions
  extends CardDeliveryContext, Pick<BundleReleaseOptions, 'library' | 'sentinels'> {}

/**
 * Releases the cards of an agent's preloaded bundle, where the payload names the agent and its
 * transcript and the state directory can record.
 *
 * Claude Code places a skill an agent definition lists under `skills:` in the agent's context when
 * the agent starts, with no `Read` call, so the cards arrive without a read to record.
 */
export const releaseAgentBundle = ({
  agentId,
  library,
  sentinels,
  transcriptPath,
}: ReleaseAgentBundleOptions): void => {
  if (
    agentId !== undefined &&
    agentId !== '' &&
    transcriptPath !== undefined &&
    canRecord(sentinels.stateDir)
  ) {
    releasePreloadedBundle({ agentId, library, sentinels, transcriptPath });
  }
};

interface CardDeliveryOptions {
  readonly sentinels: SentinelOptions;
  readonly text: string;
  readonly transcript: Lazy<SessionTranscript | undefined>;
}

interface OtherCallCardOptions extends CardDeliveryOptions {
  readonly toolUseId: string | undefined;
}

/**
 * Reports whether the transcript records another call's denial result holding a card's text, for
 * any call recorded as carrying the card.
 *
 * Claude Code runs a later write's hook after an earlier call's denial is recorded and before the
 * model has read it, and the earlier call can sit several messages back.
 */
export const isCardInAnotherCallResult = (
  card: CardIdentity,
  { sentinels, text, toolUseId, transcript }: OtherCallCardOptions,
): boolean =>
  pendingCardsOf(card, sentinels).some(
    pending =>
      pending.toolUseId !== toolUseId &&
      transcript.value?.resultTextOf(pending.toolUseId)?.includes(text) === true,
  );

/**
 * Reports whether any denial recorded as carrying a card has reached the model, and records the
 * card as carded once one has.
 *
 * The proof is the denied call's result, as the transcript records it, holding the card's text, and
 * a later line showing that result reached the model. Claude Code fires no `PostToolUse` hook on a
 * denied call, and can cut or replace a denial's text before the model reads it, so a later line in
 * the transcript does not show that a card arrived.
 *
 * Any recorded denial counts, because in a parallel batch Claude Code records an earlier call's
 * result while the latest call's is still missing.
 */
export const wasPendingCardDelivered = (
  card: CardIdentity,
  { sentinels, text, transcript }: CardDeliveryOptions,
): boolean => {
  if (
    !pendingCardsOf(card, sentinels).some(
      pending =>
        transcript.value?.hasDeliveredText({ text, toolUseId: pending.toolUseId }) === true,
    )
  ) {
    return false;
  }
  recordCarded(card, sentinels);
  return true;
};

/**
 * Defines what {@link cardedRulesOf} reads a context's carded rules from.
 */
export interface CardedRulesOptions {
  readonly library: Lazy<readonly ILibraryRule[]>;
  readonly sentinels: SentinelOptions;
  readonly transcript: Lazy<SessionTranscript | undefined>;
}

/**
 * Builds the test of whether a rule's card counts as delivered to a context: the context recorded
 * the card as carded, or a denial carried it and the transcript shows that denial's result, holding
 * the card's text, reached the model.
 *
 * @see {@link wasPendingCardDelivered} for why a denial's card counts only once it is delivered.
 */
export const cardedRulesOf = ({
  library,
  sentinels,
  transcript,
}: CardedRulesOptions): WritingContext['carded'] => {
  const rulesByStem = new Lazy(() => new Map(library.value.map(rule => [rule.stem, rule])));

  const wasDeliveredByDenial = (card: CardIdentity): boolean => {
    const rule = rulesByStem.value.get(card.stem);
    return (
      rule !== undefined &&
      wasPendingCardDelivered(card, { sentinels, text: rule.cardBlock, transcript })
    );
  };
  return { has: card => wasCarded(card, sentinels) || wasDeliveredByDenial(card) };
};
