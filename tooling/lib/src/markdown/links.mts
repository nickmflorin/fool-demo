import { withoutFencedLines } from './fences.mts';

const InlineTarget = /\]\(\s*<?([^)\s>]+)/g;

const LinkDefinition = /^ {0,3}\[([^\]^][^\]]*)\]:[ \t]*<?([^\s>]+)/gm;

const Image = /!\[((?:[^[\]]|\[[^[\]]*\])*)\](?:\(\s*<?([^)\s>]+)|\[([^[\]]+)\]|\[\])/g;

const Whitespace = /\s+/g;

const labelOf = (label: string): string => label.trim().replace(Whitespace, ' ').toLowerCase();

/**
 * Lists the target of each inline link, inline image and link reference definition in a markdown
 * text.
 *
 * A footnote definition (`[^id]:`) and a line indented four or more spaces are not taken as a
 * definition, because CommonMark reads neither as a link reference definition.
 */
export const linkTargetsOf = (text: string): readonly string[] => [
  ...[...text.matchAll(InlineTarget)].map(([, target]) => target),
  ...[...text.matchAll(LinkDefinition)].map(([, , target]) => target),
];

const imageTargetOf = (
  image: RegExpMatchArray,
  definitions: ReadonlyMap<string, string>,
): string | undefined => {
  const inline = image.at(2);
  if (inline !== undefined) {
    return inline;
  }
  return definitions.get(labelOf(image.at(3) ?? image[1]));
};

/**
 * Lists the target of each image in a markdown page, inline or by reference, leaving out an image
 * inside a fence.
 *
 * A reference resolves as CommonMark resolves it: labels match regardless of case and whitespace,
 * the first definition of a repeated label wins, and a reference with no definition renders as
 * plain text, so it yields no target.
 */
export const imageTargetsOf = (markdown: string): readonly string[] => {
  const prose = withoutFencedLines(markdown, { fill: 'empty' });
  const definitions = new Map(
    [...prose.matchAll(LinkDefinition)]
      .map(([, label, target]) => [labelOf(label), target] as const)
      .toReversed(),
  );
  return [...prose.matchAll(Image)].flatMap(image => imageTargetOf(image, definitions) ?? []);
};
