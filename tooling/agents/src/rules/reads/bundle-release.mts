import type { ILibraryRule, Lazy } from '@tooling/monorepo/model';
import { SessionTranscript } from '@tooling/monorepo/model';

import type { SentinelOptions } from '../../sessions/index.mts';

import { recordBundleReleased, recordCarded, wasBundleReleased } from './read-sentinels.mts';

/**
 * Defines the agent, its transcript, its sentinels and the rule library a bundle release runs with.
 */
export interface BundleReleaseOptions {
  readonly agentId: string;
  readonly library: Lazy<readonly ILibraryRule[]>;
  readonly sentinels: SentinelOptions;
  readonly transcriptPath: string;
}

/**
 * Records as carded each rule whose whole card an agent's preloaded bundle put in its context.
 *
 * A skill preloaded through an agent definition's `skills:` puts card text in the agent's context
 * without a `Read`, so the read recorder never sees it, and the agent would otherwise be denied
 * once per file.
 *
 * @param {BundleReleaseOptions} options The agent, its transcript, its sentinels and the library.
 */
export const releasePreloadedBundle = ({
  agentId,
  library,
  sentinels,
  transcriptPath,
}: BundleReleaseOptions): void => {
  if (wasBundleReleased(sentinels)) {
    return;
  }
  const cards = new Map(
    library.value.flatMap(rule => (rule.card.isComplete ? [[rule.stem, rule.card] as const] : [])),
  );
  for (const marker of SessionTranscript.ofAgent({ agentId, transcriptPath }).preloadedCards) {
    const card = cards.get(marker.stem);
    if (card?.bodyDigest === marker.digest && card.text.trim() === marker.text) {
      recordCarded(card, sentinels);
    }
  }
  recordBundleReleased(sentinels);
};
