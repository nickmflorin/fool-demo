import { code } from '@tooling/lib/markdown';

import { FeedbackFloor } from '../../model/github/reviews/feedback/index.mts';
import { Vocabulary } from '../../model/vocabulary/index.mts';
import { GeneratedPageId, GeneratedPages } from '../pages.mts';
import {
  FeedbackAffect,
  FeedbackAffects,
  FeedbackFloorSeverity,
} from '../pull-requests/feedback/rating.mts';

import { FeedbackAffectMeanings } from './finding-properties.mts';

const BandsPage = GeneratedPages.get(GeneratedPageId.ReviewBands);

const FeedbackFloorMeanings = {
  'documentation-untrue': 'A statement in documentation made untrue',
  'error-swallowed': 'An error caught and swallowed',
  'finite-branching-unchecked': 'Branching over a finite type that the compiler does not check',
  performance: 'A measurable performance cost',
  'untrusted-assertion': 'An `as` assertion on an untrusted value',
} as const satisfies Record<FeedbackFloor, string>;

/**
 * Defines the vocabulary of feedback floor classes, rendered into the severity floors region of the
 * bands page.
 */
export const SeverityFloorsVocabulary = Vocabulary.define({
  columns: [{ field: 'lowestSeverity', format: code, header: 'Lowest severity' }],
  entries: Object.values(FeedbackFloor).map(floor => ({
    docs: { meaning: FeedbackFloorMeanings[floor] },
    id: floor,
    lowestSeverity: FeedbackFloorSeverity,
  })),
  ids: FeedbackFloor,
  keyHeader: 'Floor class',
  page: GeneratedPageId.ReviewBands,
  region: BandsPage.regions.severityFloors,
});

/**
 * Defines the vocabulary of what a finding can affect with the severity cap each carries, rendered
 * into the party caps region of the bands page.
 */
export const AffectCapsVocabulary = Vocabulary.define({
  columns: [
    {
      field: 'cap',
      format: cap => (cap === null ? 'None' : code(cap.severity)),
      header: 'Severity cap',
    },
    {
      field: 'cap',
      format: cap => (cap === null ? 'None' : code(cap.exemptImpact)),
      header: 'Impact exempt from the cap',
    },
  ],
  entries: Object.values(FeedbackAffect).map(affect => ({
    ...FeedbackAffects[affect],
    docs: { meaning: FeedbackAffectMeanings[affect] },
    id: affect,
  })),
  ids: FeedbackAffect,
  keyHeader: 'Affects',
  page: GeneratedPageId.ReviewBands,
  region: BandsPage.regions.partyCaps,
});
