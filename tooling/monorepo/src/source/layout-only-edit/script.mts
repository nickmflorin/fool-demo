import type { ScriptTexts } from '../edit-kinds.mts';
import type { CommentParts } from './types.mts';

import { isJsxPath, isScriptPath } from '../../config/extensions.mts';

import {
  AutomaticSemicolonHazard,
  CommentEnd,
  CommentGutter,
  DelimiterLess,
  ExampleTag,
  FoldableAfter,
  FoldableBefore,
  JsonFile,
  JsxText,
  OwnLineBefore,
  PlainLiteral,
  Segment,
  TagLine,
} from './constants.mts';
import { markdownLayoutOf } from './markdown.mts';
import { isParsedAlike } from './parsed-code.mts';

/**
 * Reports whether a path names a file whose whitespace carries no meaning outside a literal, which
 * a formatter is free to rewrite: the script languages and JSON.
 *
 * A stylesheet is left out because a space is its descendant combinator, so `.card .title` and
 * `.card.title` select different elements, and a language such as C reads a line break after a
 * directive.
 */
const isLayoutFreePath = (path: string): boolean => isScriptPath(path) || JsonFile.test(path);

/**
 * Reduces a text to the part that is code.
 *
 * Automatic semicolon insertion reads no comment or string text, so a prose line ending in
 * `return`, `yield` or `async` cannot trigger it, but it treats the end of a line comment, and a
 * block comment holding a line break, as a line break.
 */
const codeTextOf = (text: string): string =>
  text.replaceAll(Segment, segment => {
    if (segment.startsWith('//')) {
      return '//';
    }
    if (segment.startsWith('/*')) {
      return segment.includes('\n') ? '\n' : '/**/';
    }
    return "''";
  });

const codeLayoutOf = (code: string): string =>
  code
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/\s*([^\w\s'])\s*/g, '$1')
    .replaceAll(/,(?=[)\]}])/g, '')
    .trim();

const contentOf = (literal: string): string => literal.replaceAll(DelimiterLess, '');

const chainLayoutOf = (text: string, chain: RegExpExecArray): string => {
  const literals = Array.from(chain[0].matchAll(PlainLiteral), ([literal]) => literal);
  if (literals.length < 2) {
    return `'${contentOf(chain[0])}'`;
  }
  const head = FoldableBefore.test(text.slice(0, chain.index).trimEnd()) ? 0 : 1;
  const foldsTail = FoldableAfter.test(text.slice(chain.index + chain[0].length).trimStart());
  const tail = Math.max(head, foldsTail ? literals.length : literals.length - 1);
  return [
    ...literals.slice(0, head).map(contentOf),
    ...(tail > head ? [literals.slice(head, tail).map(contentOf).join('')] : []),
    ...literals.slice(tail).map(contentOf),
  ]
    .map(content => `'${content}'`)
    .join('+');
};

const commentPartsOf = (body: string): CommentParts => {
  const start = body.search(ExampleTag);
  if (start === -1) {
    return { example: '', prose: body };
  }
  return {
    example: body.slice(start).replace(CommentEnd, ''),
    prose: body.slice(0, start).trimEnd(),
  };
};

/**
 * Reduces a comment to the form two layouts of it share.
 *
 * A JSDoc block is wrapped like Markdown, so its gutters are dropped and its prose is compared as
 * Markdown. Each tag line stays a block of its own, because merging two would change what the tags
 * parse as.
 *
 * The text from an `@example` tag on is compared verbatim, because an example is code, where
 * joining or re-spacing lines changes the example.
 */
const commentLayoutOf = (comment: string): string => {
  const { example, prose } = commentPartsOf(comment.replaceAll(CommentGutter, ''));
  const layout = markdownLayoutOf(prose.replaceAll(TagLine, '\n\n'));
  return layout === undefined ? `/*${comment}*/` : `/*${layout}${example}*/`;
};

/**
 * Reduces a line comment to its layout, keeping whether it sits on a line of its own.
 *
 * A line comment runs to the end of its line, so code folded onto that line becomes comment text.
 */
const lineCommentLayoutOf = (text: string, comment: RegExpExecArray): string => {
  const lead = OwnLineBefore.test(text.slice(0, comment.index)) ? '\n' : '';
  return `${lead}${codeLayoutOf(comment[0])}\n`;
};

const segmentLayoutOf = (text: string, segment: RegExpExecArray): string => {
  if (segment[0].startsWith('`')) {
    return segment[0];
  }
  if (segment[0].startsWith('/*')) {
    return commentLayoutOf(segment[0]);
  }
  if (segment[0].startsWith('//')) {
    return lineCommentLayoutOf(text, segment);
  }
  return chainLayoutOf(text, segment);
};

const withoutLayout = (text: string): string => {
  let result = '';
  let from = 0;
  for (const segment of text.matchAll(Segment)) {
    result += codeLayoutOf(text.slice(from, segment.index));
    result += segmentLayoutOf(text, segment);
    from = segment.index + segment[0].length;
  }
  return result + codeLayoutOf(text.slice(from));
};

export const isLayoutFree = (path: string, { after, before }: ScriptTexts): boolean =>
  isLayoutFreePath(path) &&
  !AutomaticSemicolonHazard.test(codeTextOf(before)) &&
  !AutomaticSemicolonHazard.test(codeTextOf(after)) &&
  !(isJsxPath(path) && (JsxText.test(before) || JsxText.test(after))) &&
  withoutLayout(before) === withoutLayout(after) &&
  (!isScriptPath(path) || isParsedAlike(path, { after, before }));
