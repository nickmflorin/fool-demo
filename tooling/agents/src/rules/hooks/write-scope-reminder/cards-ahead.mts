import type { ILibraryRule, WritingContext } from '@tooling/monorepo/model';
import { rulesAheadOf } from '@tooling/monorepo/model';

import type { SentinelOptions } from '../../../sessions/index.mts';

import { ContextPathKind, contextPathsOf, recordContextPath } from '../../reads/context-paths.mts';

/**
 * Defines what {@link cardsAheadOf} selects the early cards from.
 */
export interface CardsAheadOptions {
  readonly checkoutRoot: string;
  readonly context: Pick<WritingContext, 'carded' | 'name' | 'read'>;
  readonly gated: readonly ILibraryRule[];
  readonly library: readonly ILibraryRule[];
  readonly sentinels: SentinelOptions;
}

/**
 * Defines one file the context has read, with the rules carried ahead for it.
 */
export interface AheadPath {
  readonly repoPath: string;
  readonly rules: readonly ILibraryRule[];
}

/**
 * Defines the rules carried ahead, by the file each is carried for and once each across the files.
 */
export interface CardsAhead {
  readonly paths: readonly AheadPath[];
  readonly rules: readonly ILibraryRule[];
}

const unprocessedReadsOf = (sentinels: SentinelOptions): string[] => {
  const processed = new Set(contextPathsOf(ContextPathKind.CarriedAhead, sentinels));
  return contextPathsOf(ContextPathKind.Read, sentinels).filter(
    repoPath => !processed.has(repoPath),
  );
};

/**
 * Selects, for each file the subagent has read and no earlier denial carried ahead, the rules a
 * whole-file write to it would be held on that the current write is not held on and the subagent
 * has neither read nor been carded.
 *
 * A subagent reads a file before it edits it, and each denial replays its whole context, so cards
 * carried on the first denial spare it the later denials those rules would raise.
 */
export const cardsAheadOf = ({
  checkoutRoot,
  context,
  gated,
  library,
  sentinels,
}: CardsAheadOptions): CardsAhead => {
  const gatedStems = new Set(gated.map(rule => rule.stem));

  const paths = unprocessedReadsOf(sentinels).map(repoPath => ({
    repoPath,
    rules: rulesAheadOf(repoPath, { checkoutRoot, context, entries: library, gatedStems }),
  }));
  return {
    paths,
    rules: [...new Map(paths.flatMap(path => path.rules).map(rule => [rule.stem, rule])).values()],
  };
};

/**
 * Defines what {@link recordCarriedAhead} records against: the rules a denial carried, and the
 * context it carried them to.
 */
export interface CarriedAheadOptions {
  readonly carriedStems: ReadonlySet<string>;
  readonly sentinels: SentinelOptions;
}

/**
 * Records as carried ahead each read file whose rules a denial carried in full.
 */
export const recordCarriedAhead = (
  paths: readonly AheadPath[],
  { carriedStems, sentinels }: CarriedAheadOptions,
): void => {
  for (const { repoPath, rules } of paths) {
    if (rules.every(rule => carriedStems.has(rule.stem))) {
      recordContextPath(ContextPathKind.CarriedAhead, { ...sentinels, repoPath });
    }
  }
};
