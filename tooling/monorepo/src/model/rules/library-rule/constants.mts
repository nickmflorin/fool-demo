import type { RuleTreeSpec } from '../trees.mts';
import type { SeverityDeclaration } from '../types.mts';

import { Paths } from '../../../config/paths.mts';
import { FeedbackSeverities } from '../../../config/pull-requests/feedback/rating.mts';
import { ProgrammingFamilyExtensions, RuleGenre, SeverityKind } from '../../../config/rules.mts';
import { RuleTrees } from '../trees.mts';

export const ContinuationLine = /^\s{2,}\S/;

export const LookForLine = /^\s+look-for:/gm;

/**
 * Defines the extension a glob ends on, written alone or as a brace list.
 *
 * Only a literal extension or a brace list of them at a glob's end bounds the files the glob can
 * match.
 */
export const GlobExtension = /\.(?:(?<single>\w+)|\{(?<listed>[\w,]+)\})$/;

/**
 * Defines the extensions of the programming family each extension belongs to.
 */
export const FamiliesByExtension: ReadonlyMap<string, readonly string[]> = new Map(
  Object.values(ProgrammingFamilyExtensions).flatMap((family: readonly string[]) =>
    family.map((extension): [string, readonly string[]] => [extension, family]),
  ),
);

export const LocalRuleName = /\.local(?:\.|$)/;

/**
 * Defines the prefix of the line that gives a rule's path above its requirements card.
 */
export const RuleCardMarker = 'Card: ';

export const DefaultSeverityByGenre: Record<
  RuleGenre,
  (paths: readonly string[]) => SeverityDeclaration
> = {
  [RuleGenre.Lens]: paths => ({
    bands: [
      {
        max: FeedbackSeverities[FeedbackSeverities.length - 1],
        min: FeedbackSeverities[0],
        when: paths,
      },
    ],
    kind: SeverityKind.Bands,
  }),
  [RuleGenre.Rule]: () => ({ kind: SeverityKind.Absent }),
};

export const GroundingTrees = [RuleTrees.rules, RuleTrees.wiki] as const;

export const RuleStemTrees = [
  ...Object.values(RuleTrees),
  { dir: Paths.rules.path, suffix: '.md' },
] as const satisfies readonly RuleTreeSpec[];
