import type { DraftsBlockParts, ReaderDraftsPartItems } from './types.mts';

import {
  ReaderDraftsHeadingLevel,
  ReaderDraftsHeadingText,
  ReaderDraftsPart,
} from '../../../../config/pull-requests/reader-drafts.mts';

/**
 * Defines the report heading a drafts block sits under, as it is written in markdown.
 */
export const ReaderDraftsHeading = [
  '#'.repeat(ReaderDraftsHeadingLevel),
  ReaderDraftsHeadingText,
].join(' ');

/**
 * Defines the parts of a drafts block that holds no draft in any part.
 */
export const DraftsBlockNoParts: DraftsBlockParts = {
  [ReaderDraftsPart.Correctness]: [],
  [ReaderDraftsPart.Lenses]: [],
  [ReaderDraftsPart.Rules]: [],
};

/**
 * Defines the items of a reading that holds no draft in any part.
 */
export const ReaderDraftsNoItems: ReaderDraftsPartItems = {
  [ReaderDraftsPart.Correctness]: [],
  [ReaderDraftsPart.Lenses]: [],
  [ReaderDraftsPart.Rules]: [],
};
