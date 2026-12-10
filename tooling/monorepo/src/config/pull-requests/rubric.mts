import type { IVocabulary } from '../../model/vocabulary/types.mts';

import { SeverityFloorsVocabulary } from '../vocabularies/bands.mts';
import { ClassificationTreeVocabulary } from '../vocabularies/classifications.mts';
import { FeedbackSourceKindsVocabulary } from '../vocabularies/feedback-item.mts';
import {
  AffectsVocabulary,
  FeedbackAuthoritiesVocabulary,
  FeedbackKindsVocabulary,
  FeedbackVerdictsVocabulary,
  ImpactsVocabulary,
  LikelihoodsVocabulary,
} from '../vocabularies/finding-properties.mts';

/**
 * Defines a titled section of the generated feedback rubric, rendered from one vocabulary.
 */
export interface FeedbackRubricSection {
  readonly heading: string;
  readonly intro: string;
  readonly meaningOnly?: boolean;
  readonly vocabulary: IVocabulary;
}

/**
 * Defines the sections of the generated feedback rubric, in the order they appear.
 */
export const FeedbackRubricSections: readonly FeedbackRubricSection[] = [
  {
    heading: 'Classification',
    intro: 'The tree a piece of feedback is classified through, with the label each leaf yields.',
    meaningOnly: true,
    vocabulary: ClassificationTreeVocabulary,
  },
  {
    heading: 'Kind',
    intro: 'The kind of change or observation a piece of feedback asks for.',
    vocabulary: FeedbackKindsVocabulary,
  },
  {
    heading: 'Likelihood',
    intro:
      'How likely the problem a piece of feedback describes is to occur. The likelihood is half ' +
      'of the rating a defect carries with its impact, and a convention, style or organization ' +
      'item carries no rating.',
    vocabulary: LikelihoodsVocabulary,
  },
  {
    heading: 'Impact',
    intro:
      'How much harm the problem does when it occurs. The impact is half of the rating a defect ' +
      'carries with its likelihood, and a convention, style or organization item carries no ' +
      'rating.',
    vocabulary: ImpactsVocabulary,
  },
  {
    heading: 'Affects',
    intro: 'What the problem reaches when it occurs.',
    vocabulary: AffectsVocabulary,
  },
  {
    heading: 'Authority',
    intro: 'What backs a piece of feedback, which decides how far it binds.',
    vocabulary: FeedbackAuthoritiesVocabulary,
  },
  {
    heading: 'Verdict',
    intro:
      'What the reader concluded about a piece of feedback after checking it against the code.',
    vocabulary: FeedbackVerdictsVocabulary,
  },
  {
    heading: 'Severity floors',
    intro:
      'The lowest severity a band of properties may take. A finding or question lists the floor ' +
      'classes below that apply to it in its floors field, and the list is empty when none ' +
      'applies. The floor does not rate a severity: the pipeline does. A classification can ' +
      'carry a floor of its own, which an item classified under it never rates below, whatever ' +
      'its band, its authority or its affects cap. An item classified as ' +
      "`documentation.bookkeeping`, a plan's own bookkeeping, stays at nit even where it breaks " +
      'a committed rule, and only a floor class it lists raises it.',
    vocabulary: SeverityFloorsVocabulary,
  },
  {
    heading: 'Source kinds',
    intro: 'The places a piece of feedback can come from.',
    vocabulary: FeedbackSourceKindsVocabulary,
  },
];
