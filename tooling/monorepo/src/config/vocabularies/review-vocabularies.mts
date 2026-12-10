import type { IVocabulary } from '../../model/vocabulary/index.mts';

import { AffectCapsVocabulary, SeverityFloorsVocabulary } from './bands.mts';
import { ClassificationTreeVocabulary } from './classifications.mts';
import { FeedbackFieldsVocabulary, FeedbackSourceKindsVocabulary } from './feedback-item.mts';
import {
  AffectsVocabulary,
  FeedbackAuthoritiesVocabulary,
  FeedbackKindsVocabulary,
  FeedbackVerdictsVocabulary,
  ImpactsVocabulary,
  LikelihoodsVocabulary,
} from './finding-properties.mts';
import { MergeHoldsVocabulary, WatchEventsVocabulary } from './landing.mts';
import { SeverityLadderVocabulary } from './severity.mts';

/**
 * Defines every review vocabulary, each rendered as the table of one generated page region.
 */
export const ReviewVocabularies: readonly IVocabulary[] = Object.freeze([
  SeverityFloorsVocabulary,
  AffectCapsVocabulary,
  ClassificationTreeVocabulary,
  FeedbackFieldsVocabulary,
  FeedbackSourceKindsVocabulary,
  FeedbackKindsVocabulary,
  LikelihoodsVocabulary,
  ImpactsVocabulary,
  AffectsVocabulary,
  FeedbackAuthoritiesVocabulary,
  FeedbackVerdictsVocabulary,
  SeverityLadderVocabulary,
  MergeHoldsVocabulary,
  WatchEventsVocabulary,
]);
