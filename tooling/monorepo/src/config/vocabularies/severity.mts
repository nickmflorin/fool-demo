import type { FeedbackSeverity } from '../pull-requests/feedback/rating.mts';

import { Vocabulary } from '../../model/vocabulary/index.mts';
import { GeneratedPageId, GeneratedPages } from '../pages.mts';
import { FeedbackSeverities, FeedbackSeverityBadges } from '../pull-requests/feedback/rating.mts';

const SeverityPage = GeneratedPages.get(GeneratedPageId.ReviewSeverity);

const FeedbackSeverityId = Object.freeze({
  Blocking: 'blocking',
  Fix: 'fix',
  Nit: 'nit',
} as const satisfies { readonly [Severity in FeedbackSeverity as Capitalize<Severity>]: Severity });

const FeedbackSeverityMeanings = {
  blocking: 'A failure serious enough that the pull request does not merge until it is fixed',
  fix: 'A failure path or a measurable cost the author is expected to address',
  nit: "A small improvement that never affects the review's outcome",
} as const satisfies Record<FeedbackSeverity, string>;

/**
 * Defines the vocabulary of feedback severities, listed from the highest rung down and rendered
 * into the severity ladder region of the severity page.
 */
export const SeverityLadderVocabulary = Vocabulary.define({
  columns: [{ field: 'badge', header: 'Badge' }],
  entries: FeedbackSeverities.toReversed().map(severity => ({
    badge: FeedbackSeverityBadges[severity],
    docs: { meaning: FeedbackSeverityMeanings[severity] },
    id: severity,
  })),
  ids: FeedbackSeverityId,
  keyHeader: 'Severity',
  page: GeneratedPageId.ReviewSeverity,
  region: SeverityPage.regions.severityLadder,
});
