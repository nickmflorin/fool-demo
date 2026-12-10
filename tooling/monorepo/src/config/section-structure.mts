/**
 * Defines the kinds of finding a markdown section draws, one for each structure test it is held to.
 */
export const SectionStructureKind = Object.freeze({
  EmptyParent: 'empty-parent',
  ItemSentences: 'item-sentences',
  ParagraphRun: 'paragraph-run',
  ParagraphSentences: 'paragraph-sentences',
} as const);

export type SectionStructureKind = (typeof SectionStructureKind)[keyof typeof SectionStructureKind];

/**
 * Defines the structure ceilings a markdown section is held to: the most sentences a paragraph and
 * a list item may hold, and the most paragraphs that may run in a row.
 */
export const SectionStructureCeilings = {
  itemSentences: 3,
  paragraphRun: 3,
  paragraphSentences: 5,
} as const;
