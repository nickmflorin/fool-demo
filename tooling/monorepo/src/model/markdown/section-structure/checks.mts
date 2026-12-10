import type { SectionStructureCheck } from './types.mts';

import {
  SectionStructureCeilings,
  SectionStructureKind,
} from '../../../config/section-structure.mts';

const EmptyParentDescription =
  'the heading has no text before its first subheading, so nothing says what its subsections ' +
  'divide';

/**
 * Defines, for each kind of finding, the test that finds a section's breaches and the wording that
 * reports one.
 */
export const SectionStructureChecks = {
  [SectionStructureKind.EmptyParent]: {
    breachesOf: section => (section.subheadingFollowsDirectly ? [0] : []),
    describe: () => EmptyParentDescription,
  },
  [SectionStructureKind.ItemSentences]: {
    breachesOf: section =>
      section.items
        .map(item => item.sentenceCount)
        .filter(count => count > SectionStructureCeilings.itemSentences),
    describe: measure =>
      `${SectionStructureKind.ItemSentences} is ${measure}, above ` +
      `${SectionStructureCeilings.itemSentences}`,
  },
  [SectionStructureKind.ParagraphRun]: {
    breachesOf: section =>
      [section.longestParagraphRun].filter(run => run > SectionStructureCeilings.paragraphRun),
    describe: measure =>
      `${SectionStructureKind.ParagraphRun} is ${measure}, above ` +
      `${SectionStructureCeilings.paragraphRun}`,
  },
  [SectionStructureKind.ParagraphSentences]: {
    breachesOf: section =>
      section.paragraphs
        .map(paragraph => paragraph.sentenceCount)
        .filter(count => count > SectionStructureCeilings.paragraphSentences),
    describe: measure =>
      `${SectionStructureKind.ParagraphSentences} is ${measure}, above ` +
      `${SectionStructureCeilings.paragraphSentences}`,
  },
} satisfies Record<SectionStructureKind, SectionStructureCheck>;
