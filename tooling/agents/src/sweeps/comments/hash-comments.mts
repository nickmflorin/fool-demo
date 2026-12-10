// cspell:ignore smol
import { parse as parseToml } from 'smol-toml';
import { Lexer } from 'yaml';
import { MaxLineWidth } from '@tooling/monorepo/config/sweeps';

import type {
  AnalyzeOptions,
  HashLang,
  TextPair,
  TransformOptions,
  TransformResult,
} from './types.mts';

import { yamlDocumentsOf } from '../proofs/index.mts';

import { caseEntryOf } from './case.mts';
import { durableEntryOf } from './durable.mts';
import { reflowRun } from './forms.mts';
import { lineOf, lineStartsOf } from './line-index.mts';
import { isDirective, isHistory, isTodo, refKinds } from './queues.mts';
import { width } from './text.mts';

type LineClass = 'code' | 'comment' | 'frozen';

interface HashNote {
  readonly line: number;
  readonly reason: string;
}

type HashClassification =
  | { readonly error: string; readonly kinds?: never; readonly notes?: never }
  | { readonly error?: never; readonly kinds: LineClass[]; readonly notes: HashNote[] };

interface PendingScalar {
  readonly header: number;
  readonly run: boolean;
}

const ControlTokens: ReadonlySet<string> = new Set(['\x02', '\x18', '\x1f']);
const HeredocPattern = /<<-?\s*['"]?[A-Za-z_]\w*/;
const BlockScalarHeaderPattern = /^[|>][-+0-9]*$/;
const RecentTokenLimit = 8;
const WhitespacePattern = /\s/;
const MultilineDelimiters: readonly string[] = ['"""', "'''"];

const isCommentLine = (line: string): boolean => line.trimStart().startsWith('#');

const leadOf = (line: string): string => line.slice(0, line.length - line.trimStart().length);

const classifyYaml = (text: string): HashClassification => {
  const lines = text.split('\n');
  const kinds = lines.map((): LineClass => 'code');
  const notes: HashNote[] = [];
  const starts = lineStartsOf(text);
  let offset = 0;
  const recent: string[] = [];
  let pending: null | PendingScalar = null;
  for (const token of new Lexer().lex(text)) {
    if (ControlTokens.has(token)) {
      continue;
    }
    const at = offset;
    offset += token.length;
    if (token.startsWith('#')) {
      const lineIndex = lineOf(starts, at);
      if (text.slice(starts[lineIndex], at).trim() === '') {
        kinds[lineIndex] = 'comment';
      }
      continue;
    }
    if (BlockScalarHeaderPattern.test(token)) {
      const previous = recent.filter(item => item.trim() !== '');
      pending = {
        header: lineOf(starts, at),
        run: previous.at(-1) === ':' && previous.at(-2) === 'run',
      };
    } else if (
      pending !== null &&
      token.includes('\n') &&
      token !== '\n' &&
      token.trim() !== '' &&
      lineOf(starts, at) > pending.header
    ) {
      const firstIndex = lineOf(starts, at);
      const lastIndex = lineOf(starts, at + token.length - 1);
      const hashLines = lines
        .slice(firstIndex, lastIndex + 1)
        .flatMap((line, position) => (isCommentLine(line) ? [firstIndex + position] : []));
      if (hashLines.length > 0) {
        const hasHeredoc = HeredocPattern.test(token);
        if (!pending.run) {
          notes.push({ line: firstIndex + 1, reason: 'yaml block-scalar # lines outside run: |' });
        } else if (hasHeredoc) {
          notes.push({ line: firstIndex + 1, reason: 'run: | body with a heredoc' });
        } else {
          for (const lineIndex of hashLines) {
            kinds[lineIndex] = 'comment';
          }
        }
        if (!pending.run || hasHeredoc) {
          for (const lineIndex of hashLines) {
            kinds[lineIndex] = 'frozen';
          }
        }
      }
      pending = null;
    } else if (pending !== null && token.trim() !== '' && !token.includes('\n')) {
      pending = null;
    }
    recent.push(token);
    if (recent.length > RecentTokenLimit) {
      recent.shift();
    }
  }
  return offset === text.length
    ? { kinds, notes }
    : { error: 'yaml lexer offsets do not cover the text' };
};

const classifyToml = (text: string): HashClassification => {
  const lines = text.split('\n');
  const kinds = lines.map((): LineClass => 'code');
  let inMultiline: null | string = null;
  for (const [index, line] of lines.entries()) {
    if (inMultiline !== null) {
      if (line.includes(inMultiline)) {
        inMultiline = null;
      }
      kinds[index] = 'frozen';
      continue;
    }
    if (isCommentLine(line)) {
      kinds[index] = 'comment';
      continue;
    }
    for (const delimiter of MultilineDelimiters) {
      if ((line.split(delimiter).length - 1) % 2 === 1) {
        inMultiline = delimiter;
      }
    }
  }
  return { kinds, notes: [] };
};

const quoteAfter = (line: string, open: null | string): null | string => {
  let quote = open;
  for (let index = 0; index < line.length; index++) {
    const character = line.charAt(index);
    if (quote === null) {
      if (character === '\\') {
        index++;
      } else if (character === '"' || character === "'") {
        quote = character;
      } else if (
        character === '#' &&
        (index === 0 || WhitespacePattern.test(line.charAt(index - 1)))
      ) {
        break;
      }
    } else if (character === quote) {
      quote = null;
    } else if (quote === '"' && character === '\\') {
      index++;
    }
  }
  return quote;
};

const shellKindsOf = (lines: readonly string[]): LineClass[] => {
  let quote: null | string = null;
  return lines.map((line): LineClass => {
    if (quote === null && isCommentLine(line)) {
      return 'comment';
    }
    quote = quoteAfter(line, quote);
    return 'code';
  });
};

const classify = (text: string, lang: HashLang): HashClassification => {
  switch (lang) {
    case 'ignore':
      return {
        kinds: text
          .split('\n')
          .map((line): LineClass => (line.startsWith('#') ? 'comment' : 'code')),
        notes: [],
      };
    case 'shell':
      if (HeredocPattern.test(text)) {
        return {
          kinds: text
            .split('\n')
            .map((line): LineClass => (isCommentLine(line) ? 'frozen' : 'code')),
          notes: [{ line: 1, reason: 'shell with a heredoc' }],
        };
      }
      return { kinds: shellKindsOf(text.split('\n')), notes: [] };
    case 'toml':
      return classifyToml(text);
    case 'yaml':
      return classifyYaml(text);
  }
};

export const transformHash = (
  text: string,
  lang: HashLang,
  {
    fence = false,
    firstLine = 0,
    maxWidth = MaxLineWidth,
    onSkip,
    onStrip,
    refsAuto,
    wrap,
  }: TransformOptions,
): TransformResult => {
  const classification = classify(text, lang);
  if (classification.error !== undefined) {
    return { error: classification.error, type: 'error' };
  }
  const { kinds } = classification;
  for (const note of classification.notes) {
    onSkip?.({ form: '#', line: firstLine + note.line, reason: note.reason });
  }
  const lines = text.split('\n');
  const out: string[] = [];
  let reflowed = 0;
  let stripCount = 0;
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const body = line.trimStart();
    if (kinds[index] !== 'comment' || isDirective(body) || (index === 0 && body.startsWith('#!'))) {
      if (kinds[index] === 'comment' && width(line) > maxWidth) {
        onSkip?.({ form: '#', line: firstLine + index + 1, reason: 'directive overflows' });
      }
      out.push(line);
      index++;
      continue;
    }
    const lead = leadOf(line);
    let next = index + 1;
    while (
      next < lines.length &&
      kinds[next] === 'comment' &&
      leadOf(lines[next]) === lead &&
      !isDirective(lines[next].trimStart())
    ) {
      next++;
    }
    const run = lines.slice(index, next);
    const overflows = run.some(item => width(item) > maxWidth);
    if (lead.includes('\t')) {
      if (overflows) {
        onSkip?.({ form: '#', line: firstLine + index + 1, reason: 'tab indentation' });
      }
      out.push(...run);
      index = next;
      continue;
    }
    const result = reflowRun({
      fence,
      ind: lead,
      lang,
      lines: run.map(item => item.slice(lead.length)),
      marker: '#',
      maxWidth,
      refsAuto,
      strip: true,
      wrap,
    });
    if (result.status === 'skip') {
      if (!result.quiet || overflows) {
        onSkip?.({ form: '#', line: firstLine + index + 1, reason: result.reason });
      }
    } else if (result.notes.length > 0) {
      onSkip?.({
        form: '#',
        line: firstLine + index + 1,
        partial: true,
        reason: `verbatim inside: ${[...new Set(result.notes)].join(', ')}`,
      });
    }
    if (result.status === 'changed') {
      out.push(...result.outLines.map(item => lead + item));
      reflowed++;
      stripCount += result.stripped;
      for (const stripText of result.strips) {
        onStrip?.({ line: firstLine + index + 1, ...stripText });
      }
    } else {
      out.push(...run);
    }
    index = next;
  }
  return { out: out.join('\n'), reflowed, stripped: stripCount, type: 'done' };
};

const normalize = (value: unknown): unknown => {
  if (typeof value === 'string') {
    return value.includes('\n')
      ? value
          .split('\n')
          .filter(line => !isCommentLine(line))
          .join('\n')
      : value;
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => normalize(item));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)]));
  }
  return value;
};

const yamlValueOf = (text: string): string => JSON.stringify(yamlDocumentsOf(text).map(normalize));

type ParsedValue =
  | { readonly error: string; readonly value?: never }
  | { readonly error?: never; readonly value: string };

const parsedValueOf = (text: string, lang: HashLang): ParsedValue => {
  try {
    return { value: lang === 'yaml' ? yamlValueOf(text) : JSON.stringify(parseToml(text)) };
  } catch (error) {
    return { error: String(Reflect.get(Object(error), 'message')) };
  }
};

const valueDiffers = ({ after, before }: TextPair, lang: HashLang): null | string => {
  if (lang !== 'yaml' && lang !== 'toml') {
    return null;
  }
  const parsedBefore = parsedValueOf(before, lang);
  if (parsedBefore.error !== undefined) {
    return null;
  }
  const parsedAfter = parsedValueOf(after, lang);
  if (parsedAfter.error !== undefined) {
    return `output does not parse: ${parsedAfter.error}`;
  }
  return parsedBefore.value === parsedAfter.value ? null : `${lang} value differs`;
};

export const proveHash = ({ after, before }: TextPair, lang: HashLang): null | string => {
  const classifiedBefore = classify(before, lang);
  const classifiedAfter = classify(after, lang);
  if (classifiedAfter.error !== undefined) {
    return `output: ${classifiedAfter.error}`;
  }
  if (classifiedBefore.error !== undefined) {
    throw new TypeError(`The input cannot be classified: ${classifiedBefore.error}`);
  }

  const kept = (text: string, kinds: readonly LineClass[]): string[] =>
    text.split('\n').filter((_line, index) => kinds[index] !== 'comment');

  const keptBefore = kept(before, classifiedBefore.kinds);
  const keptAfter = kept(after, classifiedAfter.kinds);
  if (keptBefore.length !== keptAfter.length) {
    return 'non-comment line count differs';
  }
  for (const [index, line] of keptBefore.entries()) {
    if (line !== keptAfter[index]) {
      return `non-comment line differs: ${line}`;
    }
  }
  return valueDiffers({ after, before }, lang);
};

export const analyzeHash = (
  text: string,
  lang: HashLang,
  { emit, firstLine = 0, inMarkdown = false, path }: AnalyzeOptions,
): void => {
  const classification = classify(text, lang);
  if (classification.error !== undefined) {
    return;
  }
  const { kinds } = classification;
  const lines = text.split('\n');
  let index = 0;
  while (index < lines.length) {
    if (kinds[index] !== 'comment') {
      index++;
      continue;
    }
    let next = index + 1;
    while (next < lines.length && kinds[next] === 'comment') {
      next++;
    }
    const body = lines.slice(index, next).join('\n');
    const entry = { endLine: firstLine + next, path, startLine: firstLine + index + 1, text: body };
    const refs = refKinds(body, false);
    const firstKind = refs.at(0);
    if (firstKind !== undefined) {
      emit('refs', { ...entry, kind: firstKind, kinds: refs });
    }
    if (isTodo(body)) {
      emit('todos', entry);
    }
    if (isHistory(body)) {
      emit('history', entry);
    }
    if (!inMarkdown) {
      const caseEntry = caseEntryOf(entry);
      if (caseEntry !== null) {
        emit('case', caseEntry);
      }
      const durableEntry = durableEntryOf(entry);
      if (durableEntry !== null) {
        emit('durable', durableEntry);
      }
    }
    if (lines.slice(index, next).some(line => width(line) > MaxLineWidth)) {
      emit('skipped', {
        form: '#',
        line: firstLine + index + 1,
        path,
        reason: 'still overflows after reflow',
      });
    }
    index = next;
  }
};
