// cspell:ignore reextract
import { CommentDirectives, MaxLineWidth } from '@tooling/monorepo/config/sweeps';

import type { RenderedBody } from './body.mts';
import type { Absent, StripText } from './types.mts';

import { parseBody, renderBody, sameWords } from './body.mts';
import { looksLikeCode } from './code-detection.mts';
import { fill, isDangerous, tokenize, width } from './text.mts';

export type FormResult =
  | (Absent<'out' | 'quiet' | 'reason' | 'strips'> & {
      readonly notes: string[];
      readonly status: 'unchanged';
      readonly stripped: number;
    })
  | (Absent<'out' | 'strips'> & {
      readonly notes: string[];
      readonly quiet?: boolean;
      readonly reason: string;
      readonly status: 'skip';
      readonly stripped: number;
    })
  | (Absent<'quiet' | 'reason'> & {
      readonly notes: string[];
      readonly out: string;
      readonly status: 'changed';
      readonly stripped: number;
      readonly strips: StripText[];
    });

export type RunResult =
  | Exclude<FormResult, { readonly status: 'changed' }>
  | (Extract<FormResult, { readonly status: 'changed' }> & { readonly outLines: string[] });

interface ExtractedBody {
  readonly body: string[];
  readonly closerAlone: boolean;
  readonly err?: never;
}

interface ExtractFailure {
  readonly body?: never;
  readonly closerAlone?: never;
  readonly err: string;
}

interface FinishInput {
  readonly expected: readonly string[];
  readonly original: string;
  readonly out: string;
  readonly reextract: (output: string) => null | string[];
  readonly rendered: RenderedBody;
}

interface StarredShape {
  readonly ind: string;
  readonly opener: string;
  readonly text: string;
}

interface StarredInput extends StarredShape {
  readonly expand: boolean;
  readonly fence?: boolean;
  readonly lang: string;
  readonly maxWidth?: number;
  readonly refsAuto?: boolean;
  readonly strip: boolean;
  readonly tags: boolean;
  readonly wrap?: boolean;
}

interface BareInput {
  readonly col: number;
  readonly directive?: boolean;
  readonly fence?: boolean;
  readonly lang: string;
  readonly maxWidth?: number;
  readonly refsAuto?: boolean;
  readonly strip: boolean;
  readonly text: string;
  readonly trail?: string;
  readonly wrap?: boolean;
}

interface RunInput {
  readonly fence?: boolean;
  readonly ind: string;
  readonly lang: string;
  readonly lines: readonly string[];
  readonly marker: string;
  readonly maxWidth?: number;
  readonly refsAuto?: boolean;
  readonly strip: boolean;
  readonly wrap?: boolean;
}

const MinAvail = 30;
const BlockCommentOpenerLength = 3;
const BannerPattern = /^[=\-*#~_+/]{4,}|[=\-*#~_+]{4,}$/;
const LoneOpenerPattern = /^\/\*\s*$/;
const WordSeparatorPattern = /\s+/;

const isBanner = (body: readonly string[]): boolean =>
  body.some(line => BannerPattern.test(line.trim()));

const unchanged = (notes: string[] = []): FormResult => ({
  notes,
  status: 'unchanged',
  stripped: 0,
});

const skipped = (reason: string): FormResult => ({
  notes: [],
  reason,
  status: 'skip',
  stripped: 0,
});

const finish = ({ expected, original, out, reextract, rendered }: FinishInput): FormResult => {
  const body = reextract(out);
  if (body === null || !sameWords({ expected, lines: body })) {
    return skipped('self-check failed');
  }
  if (out === original) {
    return unchanged(rendered.notes);
  }
  return {
    notes: rendered.notes,
    out,
    status: 'changed',
    stripped: rendered.stripped,
    strips: rendered.strips,
  };
};

const extractStarred = ({
  ind,
  opener,
  text,
}: StarredShape): ExtractFailure | { readonly body: string[]; readonly err?: never } => {
  const lines = text.split('\n');
  if (lines.length < 3) {
    return { err: 'starred block too short' };
  }
  if (lines[0].trimEnd() !== opener) {
    return { err: 'text on the opening delimiter line' };
  }
  if (lines[lines.length - 1].trimEnd() !== `${ind} */`) {
    return { err: 'text on the closing delimiter line' };
  }
  const body: string[] = [];
  for (const line of lines.slice(1, -1)) {
    if (!line.startsWith(`${ind} *`)) {
      return { err: 'line without the star gutter' };
    }
    const rest = line.slice(ind.length + 2);
    if (rest.trim() === '') {
      body.push('');
    } else if (rest.startsWith(' ')) {
      body.push(rest.slice(1).trimEnd());
    } else {
      return { err: 'gutter text without a space' };
    }
  }
  return { body };
};

const renderStarred = ({
  body,
  ind,
  opener,
}: {
  readonly body: readonly string[];
  readonly ind: string;
  readonly opener: string;
}): string =>
  [opener, ...body.map(line => (line === '' ? `${ind} *` : `${ind} * ${line}`)), `${ind} */`].join(
    '\n',
  );

/**
 * Reflows a starred block comment, expanding a single-line JSDoc block where asked, or reports the
 * comment unchanged, or skipped with a reason.
 */
export const reflowStarred = ({
  expand,
  fence = false,
  ind,
  lang,
  maxWidth = MaxLineWidth,
  opener,
  refsAuto,
  strip,
  tags,
  text,
  wrap,
}: StarredInput): FormResult => {
  let body: string[];
  let forceWrap = false;
  if (text.includes('\n')) {
    const extracted = extractStarred({ ind, opener, text });
    if (extracted.err !== undefined) {
      return skipped(extracted.err);
    }
    ({ body } = extracted);
  } else {
    if (!expand || opener !== '/**') {
      return unchanged();
    }
    const inner = text.slice(3, -2).trim();
    if (inner === '' || CommentDirectives.body.test(inner) || inner.includes('*/')) {
      return unchanged();
    }
    body = [inner];
    forceWrap = true;
  }
  if (isBanner(body)) {
    return skipped('banner');
  }
  if (looksLikeCode(body, lang)) {
    return skipped('looks like commented-out code');
  }
  const avail = maxWidth - width(`${ind} * `);
  if (avail < MinAvail) {
    return skipped('too narrow');
  }
  const rendered = renderBody({
    avail,
    blocks: parseBody(body, { fence, tags }),
    forceWrap,
    refsAuto,
    strip,
    wrap,
  });
  return finish({
    expected: rendered.expected,
    original: text,
    out: renderStarred({ body: rendered.lines, ind, opener }),
    reextract: output => extractStarred({ ind, opener, text: output }).body ?? null,
    rendered,
  });
};

const leadingWidth = (line: string): number => line.length - line.trimStart().length;

const extractBare = (text: string, col: number): ExtractedBody | ExtractFailure => {
  const lines = text.split('\n');
  const [first] = lines;
  if (!first.startsWith('/* ')) {
    return { err: 'bare block opener without text' };
  }
  if (lines.length === 1) {
    if (!first.endsWith(' */')) {
      return { err: 'single-line block without a space before */' };
    }
    return { body: [first.slice(3, -3).trimEnd()], closerAlone: false };
  }
  const continuations: string[] = [];
  let closerAlone = false;
  for (const [position, rawLine] of lines.entries()) {
    if (position === 0) {
      continue;
    }
    let line = rawLine;
    const isLast = position === lines.length - 1;
    if (isLast) {
      if (line.trim() === '*/') {
        closerAlone = true;
        break;
      }
      if (!line.endsWith(' */')) {
        return { err: 'closing */ without a space' };
      }
      line = line.slice(0, -3);
    }
    if (line.trim() === '') {
      continuations.push('');
      continue;
    }
    continuations.push(line.trimEnd());
  }
  const indents = continuations
    .filter(line => line !== '')
    .map(leadingWidth)
    .filter(indent => indent > 0);
  const strip = Math.min(col + BlockCommentOpenerLength, ...indents);
  const body = [
    first.slice(3).trimEnd(),
    ...continuations.map(line => line.slice(Math.min(strip, leadingWidth(line)))),
  ];
  if (body.at(-1) === '') {
    return { err: 'trailing blank line' };
  }
  return { body, closerAlone };
};

const renderDirective = (body: readonly string[], avail: number): null | RenderedBody => {
  const all = body.map(line => line.trim()).join(' ');
  const headLength = all.indexOf(' -- ') + 3;
  if (headLength < 3) {
    return null;
  }
  const lines = fill([all.slice(0, headLength), ...tokenize(all.slice(headLength))], {
    first: avail,
    rest: avail,
  });
  if (lines === null || width(lines[0]) > avail) {
    return null;
  }
  return {
    expected: all.split(WordSeparatorPattern).filter(Boolean),
    lines,
    notes: [],
    stripped: 0,
    strips: [],
  };
};

const closeBare = ({
  col,
  lines,
  maxWidth,
  rendered,
  trail,
}: {
  readonly col: number;
  readonly lines: readonly string[];
  readonly maxWidth: number;
  readonly rendered: RenderedBody;
  readonly trail: string;
}): string => {
  const pad = ' '.repeat(col + BlockCommentOpenerLength);
  const lastRendered = rendered.lines[rendered.lines.length - 1];
  const lastWidth =
    width(lines[lines.length - 1]) +
    (lines.length === 1 ? col : 0) +
    BlockCommentOpenerLength +
    width(trail);
  if (lastWidth <= maxWidth) {
    return `${lines.join('\n')} */`;
  }
  const tokens = tokenize(lastRendered);
  const word = tokens[tokens.length - 1];
  if (tokens.length > 1 && !isDangerous(word)) {
    const head = lines.slice(0, -1);
    const cut = lastRendered.slice(0, lastRendered.length - word.length).trimEnd();
    head.push((lines.length === 1 ? '/* ' : pad) + cut, `${pad}${word}`);
    return `${head.join('\n')} */`;
  }
  return `${lines.join('\n')}\n${' '.repeat(col)}*/`;
};

export const reflowBare = ({
  col,
  directive = false,
  fence = false,
  lang,
  maxWidth = MaxLineWidth,
  refsAuto,
  strip,
  text,
  trail = '',
  wrap = true,
}: BareInput): FormResult => {
  if (!text.includes('\n') && col + width(text) + width(trail) <= maxWidth) {
    return unchanged();
  }
  if (LoneOpenerPattern.test(text.split('\n')[0])) {
    return skipped('delimiters on their own lines');
  }
  const extracted = extractBare(text, col);
  if (extracted.err !== undefined) {
    return skipped(extracted.err);
  }
  if (isBanner(extracted.body)) {
    return skipped('banner');
  }
  if (!directive && looksLikeCode(extracted.body, lang)) {
    return skipped('looks like commented-out code');
  }
  const avail = maxWidth - (col + BlockCommentOpenerLength);
  if (avail < MinAvail) {
    return skipped('too narrow');
  }
  if (directive && !wrap) {
    return unchanged();
  }
  let rendered: null | RenderedBody;
  if (directive) {
    if (extracted.body.some(line => line === '')) {
      return skipped('directive reason with paragraphs');
    }
    rendered = renderDirective(extracted.body, avail);
    if (rendered === null) {
      return skipped('directive head does not fit');
    }
  } else {
    rendered = renderBody({
      avail,
      blocks: parseBody(extracted.body, { fence, tags: false }),
      refsAuto,
      strip,
      wrap,
    });
  }
  const pad = ' '.repeat(col + BlockCommentOpenerLength);
  const lines = rendered.lines.map((line, position) => {
    if (position === 0) {
      return `/* ${line}`;
    }
    return line === '' ? '' : pad + line;
  });
  let out: string;
  if (wrap) {
    out = closeBare({ col, lines, maxWidth, rendered, trail });
  } else {
    out = `${lines.join('\n')}${extracted.closerAlone ? `\n${' '.repeat(col)}*/` : ' */'}`;
  }
  return finish({
    expected: rendered.expected,
    original: text,
    out,
    reextract: output => extractBare(output, col).body ?? null,
    rendered,
  });
};

export const reflowRun = ({
  fence = false,
  ind,
  lang,
  lines,
  marker,
  maxWidth = MaxLineWidth,
  refsAuto,
  strip,
  wrap,
}: RunInput): RunResult => {
  const extract = (runLines: readonly string[]): null | string[] => {
    const body: string[] = [];
    for (const line of runLines) {
      if (!line.startsWith(marker)) {
        return null;
      }
      const rest = line.slice(marker.length);
      if (rest.trim() === '') {
        body.push('');
      } else if (rest.startsWith(' ')) {
        body.push(rest.slice(1).trimEnd());
      } else {
        return null;
      }
    }
    return body;
  };

  const body = extract(lines);
  if (body === null) {
    return {
      notes: [],
      quiet: true,
      reason: `text without a space after ${marker}`,
      status: 'skip',
      stripped: 0,
    };
  }
  if (isBanner(body)) {
    return { notes: [], reason: 'banner', status: 'skip', stripped: 0 };
  }
  if (looksLikeCode(body, lang)) {
    return { notes: [], reason: 'looks like commented-out code', status: 'skip', stripped: 0 };
  }
  const avail = maxWidth - width(`${ind}${marker} `);
  if (avail < MinAvail) {
    return { notes: [], reason: 'too narrow', status: 'skip', stripped: 0 };
  }
  const rendered = renderBody({
    avail,
    blocks: parseBody(body, { fence, tags: false }),
    refsAuto,
    strip,
    wrap,
  });
  const outLines = rendered.lines.map(line => (line === '' ? marker : `${marker} ${line}`));
  const result = finish({
    expected: rendered.expected,
    original: lines.join('\n'),
    out: outLines.join('\n'),
    reextract: output => extract(output.split('\n')),
    rendered,
  });
  return result.status === 'changed' ? { ...result, outLines } : result;
};
