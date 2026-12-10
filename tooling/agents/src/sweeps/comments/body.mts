import type { LineKind } from './text.mts';
import type { Absent, BodyMode, StripText } from './types.mts';

import { stripRefs } from './references.mts';
import {
  fill,
  hasAlignment,
  indentOf,
  isBlank,
  isDangerous,
  lineKind,
  ListPattern,
  tokenize,
  width,
} from './text.mts';

export interface TagHead {
  readonly desc: string;
  readonly head: string;
  readonly tag: string;
}

/**
 * Defines one parsed unit of a comment body: a blank line, a verbatim run kept as written, a
 * paragraph or a JSDoc tag.
 */
export type Block =
  | (Absent<'cont' | 'continuation' | 'first' | 'head' | 'lines' | 'reason' | 'text'> & {
      readonly type: 'blank';
    })
  | (Absent<'cont' | 'continuation' | 'first' | 'head' | 'text'> & {
      readonly lines: string[];
      readonly reason: string;
      readonly type: 'verbatim';
    })
  | (Absent<'cont' | 'first' | 'reason' | 'text'> & {
      readonly continuation: string[];
      readonly head: TagHead;
      readonly lines: string[];
      readonly type: 'tag';
    })
  | (Absent<'continuation' | 'head' | 'reason'> & {
      readonly cont: string;
      readonly first: string;
      readonly lines: string[];
      readonly text: string;
      readonly type: 'para';
    });

export interface RenderedBody {
  readonly expected: string[];
  readonly lines: string[];
  readonly notes: string[];
  readonly stripped: number;
  readonly strips: StripText[];
}

interface RenderInput {
  readonly avail: number;
  readonly blocks: readonly Block[];
  readonly forceWrap?: boolean;
  readonly refsAuto?: boolean;
  readonly strip: boolean;
  readonly wrap?: boolean;
}

interface BalancedInput {
  readonly close: string;
  readonly open: string;
  readonly start: number;
  readonly text: string;
}

interface TitleInput {
  readonly following: string;
  readonly previous: string;
}

const HeadDescTags: ReadonlySet<string> = new Set([
  'param',
  'arg',
  'argument',
  'property',
  'prop',
  'template',
  'typeParam',
  'returns',
  'return',
  'throws',
  'exception',
  'deprecated',
  'see',
  'yields',
  'remarks',
]);
const NamedTags: ReadonlySet<string> = new Set([
  'param',
  'arg',
  'argument',
  'property',
  'prop',
  'template',
  'typeParam',
]);
const StructuralKinds: ReadonlySet<LineKind> = new Set([
  'list',
  'fence',
  'table',
  'heading',
  'quote',
  'diagram',
  'align',
  'tab',
]);

const TagNamePattern = /^@([A-Za-z]+)/;
const TagNameEndPattern = /[^A-Za-z]/;
const FenceOpenPattern = /^\s*(`{3,}|~{3,})/;
const FenceLinePattern = /^\s*(```|~~~)/;
const PathLabelPattern = /^[\w.@~-]*\/[\w./@~-]*\.\w+$/;
const LabelPattern =
  /^(?:Correct|Disallowed|Allowed|Incorrect|Wrong|Right|Good|Bad|Avoid|Prefer|Before|After|Instead)\b[^:]{0,60}:/;
const SentenceEndPattern = /[.:]$/;
const TitleEndPattern = /[.,;:!?)\]}"'`—–-]$/;
const UpperStartPattern = /^\p{Lu}/u;
const WordSeparatorPattern = /\s+/;
const TitleMaxWidth = 50;
const TagDescriptionIndent = 2;

const closingIndexOf = ({ close, open, start, text }: BalancedInput): number => {
  let depth = 0;
  for (let cursor = start; cursor < text.length; cursor++) {
    if (text[cursor] === open) {
      depth++;
    } else if (text[cursor] === close) {
      depth--;
      if (depth === 0) {
        return cursor;
      }
    }
  }
  return -1;
};

/**
 * Splits a JSDoc tag line into its tag, head and description, or returns null when the line is not
 * a tag the reflow rewraps or its braces and brackets do not balance.
 */
export const parseTagHead = (line: string): null | TagHead => {
  const match = TagNamePattern.exec(line);
  if (match === null || !HeadDescTags.has(match[1])) {
    return null;
  }
  const tag = match[1];
  let cursor = match[0].length;
  const { length } = line;
  if (cursor < length && line[cursor] !== ' ') {
    return null;
  }

  const skipSpaces = (): void => {
    while (cursor < length && line[cursor] === ' ') {
      cursor++;
    }
  };

  skipSpaces();
  if (line[cursor] === '{' && line[cursor + 1] !== '@') {
    const end = closingIndexOf({ close: '}', open: '{', start: cursor, text: line });
    if (end < 0) {
      return null;
    }
    cursor = end + 1;
    skipSpaces();
  }
  if (NamedTags.has(tag) && cursor < length) {
    if (line[cursor] === '[') {
      const end = closingIndexOf({ close: ']', open: '[', start: cursor, text: line });
      if (end < 0) {
        return null;
      }
      cursor = end + 1;
    } else {
      while (cursor < length && line[cursor] !== ' ') {
        cursor++;
      }
    }
    skipSpaces();
  }
  return { desc: line.slice(cursor).trim(), head: line.slice(0, cursor).trimEnd(), tag };
};

const isTitleLine = ({ following, previous }: TitleInput): boolean =>
  width(previous.trim()) < TitleMaxWidth &&
  !TitleEndPattern.test(previous.trim()) &&
  UpperStartPattern.test(following.trim());

/**
 * Splits comment body lines into blocks, keeping fences, tables, aligned text and other structure
 * as verbatim runs.
 */
export const parseBody = (lines: readonly string[], mode: BodyMode): Block[] => {
  const blocks: Block[] = [];
  const count = lines.length;
  let index = 0;

  const pushVerbatim = (from: number, to: number, reason: string): void => {
    blocks.push({ lines: lines.slice(from, to), reason, type: 'verbatim' });
  };

  while (index < count) {
    const line = lines[index];
    const kind = lineKind(line, mode);
    if (kind === 'blank') {
      blocks.push({ type: 'blank' });
      index++;
      continue;
    }
    const fenceMatch = kind === 'fence' ? FenceOpenPattern.exec(line) : null;
    if (fenceMatch !== null) {
      const fenceMark = fenceMatch[1];
      const closePattern = new RegExp(`^\\s*\\${fenceMark[0]}{${fenceMark.length},}\\s*$`);
      let next = index + 1;
      while (next < count && !closePattern.test(lines[next])) {
        next++;
      }
      next = Math.min(next + 1, count);
      pushVerbatim(index, next, 'fence');
      index = next;
      continue;
    }
    if (kind === 'tag') {
      const [name] = line.slice(1).split(TagNameEndPattern);
      let next = index + 1;
      if (name === 'example') {
        while (next < count && lineKind(lines[next], mode) !== 'tag') {
          next++;
        }
        pushVerbatim(index, next, 'example');
        index = next;
        continue;
      }
      while (next < count && !isBlank(lines[next]) && lineKind(lines[next], mode) !== 'tag') {
        next++;
      }
      const continuation = lines.slice(index + 1, next);
      const head = parseTagHead(line);
      if (head === null) {
        pushVerbatim(index, next, `tag @${name} kept`);
      } else if (hasAlignment(line)) {
        pushVerbatim(index, next, 'aligned tag');
      } else if (
        continuation.some(
          continued =>
            StructuralKinds.has(lineKind(continued.trimStart(), mode)) ||
            FenceLinePattern.test(continued),
        )
      ) {
        pushVerbatim(index, next, 'tag with structure');
      } else {
        blocks.push({ continuation, head, lines: lines.slice(index, next), type: 'tag' });
      }
      index = next;
      continue;
    }
    const listMatch = kind === 'list' ? ListPattern.exec(line) : null;
    if (listMatch !== null) {
      const column = listMatch[1].length + listMatch[2].length + listMatch[3].length;
      let next = index + 1;
      while (
        next < count &&
        !isBlank(lines[next]) &&
        indentOf(lines[next]) === column &&
        lineKind(lines[next], mode) === 'prose'
      ) {
        next++;
      }
      blocks.push({
        cont: ' '.repeat(column),
        first: listMatch[1] + listMatch[2] + listMatch[3],
        lines: lines.slice(index, next),
        text: [listMatch[4], ...lines.slice(index + 1, next).map(item => item.trim())].join(' '),
        type: 'para',
      });
      index = next;
      continue;
    }
    if (kind !== 'prose') {
      pushVerbatim(index, index + 1, kind);
      index++;
      continue;
    }
    const indent = indentOf(line);
    if (indent > 0) {
      pushVerbatim(index, index + 1, 'indented');
      index++;
      continue;
    }
    if (mode.fence && PathLabelPattern.test(line.trim())) {
      pushVerbatim(index, index + 1, 'path label');
      index++;
      continue;
    }
    const isLabel = mode.fence && LabelPattern.test(line.trim());
    let titleBreak = false;
    let next = index + 1;
    while (
      next < count &&
      !(isLabel && SentenceEndPattern.test(lines[next - 1].trim())) &&
      !isBlank(lines[next]) &&
      indentOf(lines[next]) === indent &&
      lineKind(lines[next], mode) === 'prose' &&
      !(
        mode.fence &&
        (PathLabelPattern.test(lines[next].trim()) || LabelPattern.test(lines[next].trim()))
      )
    ) {
      if (isTitleLine({ following: lines[next], previous: lines[next - 1] })) {
        titleBreak = true;
        break;
      }
      next++;
    }
    const end = titleBreak ? next - 1 : next;
    if (end > index) {
      blocks.push({
        cont: ' '.repeat(indent),
        first: ' '.repeat(indent),
        lines: lines.slice(index, end),
        text: lines
          .slice(index, end)
          .map(item => item.trim())
          .join(' '),
        type: 'para',
      });
    }
    if (titleBreak) {
      pushVerbatim(next - 1, next, 'title line');
    }
    index = next;
  }
  return blocks;
};

const wordsOf = (text: string): string[] => text.split(WordSeparatorPattern).filter(Boolean);

/**
 * Renders blocks back to lines, refilling paragraphs and tag descriptions to the available width
 * and keeping any block it cannot refill safely as written.
 *
 * Refilling runs unless `wrap` is false and `forceWrap` is not set, and reference stripping runs
 * unless `refsAuto` is false.
 */
export const renderBody = ({
  avail,
  blocks,
  forceWrap = false,
  refsAuto = true,
  strip: stripRequested,
  wrap: wrapRequested = true,
}: RenderInput): RenderedBody => {
  const wrap = wrapRequested || forceWrap;
  const strip = stripRequested && refsAuto;
  const out: string[] = [];
  const expected: string[] = [];
  const notes: string[] = [];
  const strips: StripText[] = [];
  let stripped = 0;

  const keepLines = (kept: readonly string[]): void => {
    out.push(...kept);
    for (const line of kept) {
      expected.push(...wordsOf(line));
    }
  };

  for (const block of blocks) {
    if (block.type === 'blank') {
      out.push('');
    } else if (block.type === 'verbatim') {
      keepLines(block.lines);
      if (block.reason !== 'example' && !block.reason.startsWith('tag @')) {
        notes.push(block.reason);
      }
    } else if (block.type === 'para') {
      const refs = stripRefs(block.text, strip);
      if (!wrap && refs.count === 0) {
        keepLines(block.lines);
        continue;
      }
      const filled = fill(tokenize(refs.text), {
        first: avail - width(block.first),
        rest: avail - width(block.cont),
      });
      if (filled === null) {
        keepLines(block.lines);
        notes.push('unavoidable structural line start');
        continue;
      }
      stripped += refs.count;
      strips.push(...refs.strips);
      for (const [position, filledLine] of filled.entries()) {
        out.push((position === 0 ? block.first : block.cont) + filledLine);
      }
      expected.push(...wordsOf(block.first), ...wordsOf(refs.text));
    } else {
      const { continuation, head } = block;
      const below = head.desc === '' && continuation.length > 0;
      const raw = [head.desc, ...continuation.map(item => item.trim())].filter(Boolean).join(' ');
      if (raw === '') {
        keepLines(block.lines);
        continue;
      }
      const refs = stripRefs(raw, strip);
      if (!wrap && refs.count === 0) {
        keepLines(block.lines);
        continue;
      }
      const tokens = tokenize(refs.text);
      let rendered: null | string[] = null;
      if (!below) {
        const single = `${head.head} ${tokens.join(' ')}`;
        if (width(single) <= avail || tokens.length === 1) {
          rendered = [single];
        }
      }
      if (rendered === null) {
        const [firstToken] = tokens;
        const filled = isDangerous(firstToken)
          ? null
          : fill(tokens, {
              first: avail - TagDescriptionIndent,
              rest: avail - TagDescriptionIndent,
            });
        if (filled !== null) {
          rendered = [head.head, ...filled.map(item => `  ${item}`)];
        }
      }
      if (rendered === null) {
        keepLines(block.lines);
        notes.push('tag description opens on a structural token');
        continue;
      }
      stripped += refs.count;
      strips.push(...refs.strips);
      out.push(...rendered);
      expected.push(...wordsOf(head.head), ...wordsOf(refs.text));
    }
  }
  return { expected, lines: out, notes, stripped, strips };
};

/**
 * Judges whether the lines carry exactly the expected words in the same order, whatever their
 * breaks.
 */
export const sameWords = ({
  expected,
  lines,
}: {
  readonly expected: readonly string[];
  readonly lines: readonly string[];
}): boolean => {
  const got = lines.flatMap(wordsOf);
  return (
    got.length === expected.length && got.every((word, position) => word === expected[position])
  );
};
