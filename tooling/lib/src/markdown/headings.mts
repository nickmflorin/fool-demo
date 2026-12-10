import { withoutFencedLines } from './fences.mts';

/**
 * Defines the anchor one heading of a markdown page produces.
 */
export interface MarkdownHeadingAnchor {
  readonly level: number;
  readonly line: number;
  readonly slug: string;
  readonly text: string;
}

const AtxHeading = /^#{1,6}[ \t]+./;

const HeadingMarkerEnd = /[ \t]/;

const InlineLink = /\[([^\]]*)\]\([^()]*\)/g;

const EmphasisUnderscore = /(^|[^\p{L}\p{N}])_([^_]+)_(?=[^\p{L}\p{N}]|$)/gu;

const InlineMarkupCharacter = /[`*~]/g;

const NonSlugCharacter = /[^\p{L}\p{N}_ -]/gu;

const Space = / /g;

/**
 * Lists the anchor of each heading in a markdown page, in document order, leaving out a heading
 * inside a fence.
 *
 * The slug follows GitHub's heading-anchor algorithm, which slugs the heading as GitHub displays it
 * rather than as written.
 */
export const headingAnchorsOf = (markdown: string): readonly MarkdownHeadingAnchor[] => {
  const occurrences = new Map<string, number>();
  return withoutFencedLines(markdown, { fill: 'empty' })
    .split('\n')
    .flatMap((heading, line) => {
      if (!AtxHeading.test(heading)) {
        return [];
      }
      const level = heading.search(HeadingMarkerEnd);
      const text = heading
        .slice(level)
        .trim()
        .replace(InlineLink, '$1')
        .replace(EmphasisUnderscore, '$1$2')
        .replace(InlineMarkupCharacter, '')
        .trim();
      const slug = text.toLowerCase().replace(NonSlugCharacter, '').replace(Space, '-');
      const seen = occurrences.get(slug) ?? 0;
      occurrences.set(slug, seen + 1);
      return [{ level, line, slug: seen === 0 ? slug : `${slug}-${seen}`, text }];
    });
};
