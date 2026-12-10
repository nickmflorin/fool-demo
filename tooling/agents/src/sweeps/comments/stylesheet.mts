import { CommentDirectives, MaxLineWidth } from '@tooling/monorepo/config/sweeps';
import { scanStylesheet } from '@tooling/monorepo/source';

import type { FormResult } from './forms.mts';
import type { AnalyzeOptions, TextPair, TransformOptions, TransformResult } from './types.mts';

import { caseEntryOf } from './case.mts';
import { durableEntryOf } from './durable.mts';
import { reflowBare, reflowStarred } from './forms.mts';
import { isHistory, isTodo, refKinds } from './queues.mts';
import { width } from './text.mts';

interface CssComment {
  readonly end: number;
  readonly endLine: number;
  readonly lead: string;
  readonly line: number;
  readonly lines: string[];
  readonly standalone: boolean;
  readonly start: number;
  readonly text: string;
  readonly trail: string;
}

type CssScan =
  | { readonly comments: CssComment[]; readonly error?: never }
  | { readonly comments?: never; readonly error: string };

const CssScanPath = 'sweep.css';
// cspell:ignore licen
const LicensePattern = /copyright|licen[cs]e|spdx/i;
const NonSpacePattern = /[^\s]/;
const StarredOpenPattern = /^\/\*\s*\n/;

const commentAt = (text: string, start: number, end: number): CssComment => {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const lineEnd = text.indexOf('\n', end);
  const commentText = text.slice(start, end);
  const lead = text.slice(lineStart, start);
  const trail = text.slice(end, lineEnd < 0 ? text.length : lineEnd);
  const line = text.slice(0, start).split('\n').length - 1;
  return {
    end,
    endLine: line + commentText.split('\n').length - 1,
    lead,
    line,
    lines: text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd).split('\n'),
    standalone: lead.trim() === '' && trail.trim() === '',
    start,
    text: commentText,
    trail,
  };
};

const scanCss = (text: string): CssScan => {
  const scanned = scanStylesheet(text, { path: CssScanPath });
  return scanned === null
    ? { error: 'unterminated comment' }
    : { comments: scanned.comments.map(({ end, start }) => commentAt(text, start, end)) };
};

export const transformStylesheet = (
  text: string,
  {
    fence = false,
    firstLine = 0,
    maxWidth = MaxLineWidth,
    onSkip,
    refsAuto,
    wrap,
  }: TransformOptions,
): TransformResult => {
  const scanned = scanCss(text);
  if (scanned.error !== undefined) {
    return { error: scanned.error, type: 'error' };
  }
  const edits: { readonly end: number; readonly out: string; readonly start: number }[] = [];
  let reflowed = 0;
  const firstCode = text.search(NonSpacePattern);
  for (const [index, comment] of scanned.comments.entries()) {
    const overflows = comment.lines.some(line => width(line) > maxWidth);

    const skip = (reason: string, partial?: true): void => {
      onSkip?.({
        form: 'css',
        line: firstLine + comment.line + 1,
        reason,
        ...(partial === undefined ? {} : { partial }),
      });
    };

    if (index === 0 && comment.start === firstCode && LicensePattern.test(comment.text)) {
      if (overflows) {
        skip('license header overflows');
      }
      continue;
    }
    if (CommentDirectives.stylesheet.test(comment.text)) {
      if (overflows) {
        skip('directive overflows');
      }
      continue;
    }
    if (!comment.standalone) {
      if (overflows) {
        skip('trailing comment overflows');
      }
      continue;
    }
    if (comment.lead.includes('\t')) {
      if (overflows) {
        skip('tab indentation');
      }
      continue;
    }
    let result: FormResult;
    if (comment.text.startsWith('/**') && comment.text !== '/**/') {
      result = reflowStarred({
        expand: false,
        fence,
        ind: comment.lead,
        lang: 'css',
        maxWidth,
        opener: '/**',
        refsAuto,
        strip: false,
        tags: true,
        text: comment.text,
        wrap,
      });
    } else if (
      StarredOpenPattern.test(comment.text) &&
      comment.text.split('\n')[1]?.startsWith(`${comment.lead} *`)
    ) {
      result = reflowStarred({
        expand: false,
        fence,
        ind: comment.lead,
        lang: 'css',
        maxWidth,
        opener: '/*',
        refsAuto,
        strip: false,
        tags: false,
        text: comment.text,
        wrap,
      });
    } else {
      result = reflowBare({
        col: comment.lead.length,
        fence,
        lang: 'css',
        maxWidth,
        refsAuto,
        strip: false,
        text: comment.text,
        wrap,
      });
    }
    if (result.status === 'skip') {
      skip(result.reason);
    } else if (result.notes.length > 0) {
      skip(`verbatim inside: ${[...new Set(result.notes)].join(', ')}`, true);
    }
    if (result.status === 'changed') {
      edits.push({ end: comment.end, out: result.out, start: comment.start });
      reflowed++;
    }
  }
  let out = text;
  for (const edit of edits.toSorted((left, right) => right.start - left.start)) {
    out = out.slice(0, edit.start) + edit.out + out.slice(edit.end);
  }
  return { out, reflowed, stripped: 0, type: 'done' };
};

const withoutComments = (text: string, comments: readonly CssComment[]): string[] => {
  const pieces: string[] = [];
  let position = 0;
  for (const comment of comments) {
    pieces.push(text.slice(position, comment.start));
    position = comment.end;
  }
  pieces.push(text.slice(position));
  return pieces;
};

export const proveStylesheet = ({ after, before }: TextPair): null | string => {
  const scannedBefore = scanCss(before);
  const scannedAfter = scanCss(after);
  if (scannedAfter.error !== undefined) {
    return `output: ${scannedAfter.error}`;
  }
  if (scannedBefore.comments === undefined) {
    throw new TypeError(`The input stylesheet cannot be scanned: ${scannedBefore.error}`);
  }
  if (scannedBefore.comments.length !== scannedAfter.comments.length) {
    return 'comment count differs';
  }
  const piecesBefore = withoutComments(before, scannedBefore.comments);
  const piecesAfter = withoutComments(after, scannedAfter.comments);
  for (const [position, piece] of piecesBefore.entries()) {
    if (piece !== piecesAfter[position]) {
      return `code outside comments differs at piece ${position}`;
    }
  }
  return null;
};

export const analyzeStylesheet = (
  text: string,
  { emit, firstLine = 0, inMarkdown = false, path }: AnalyzeOptions,
): void => {
  const { comments } = scanCss(text);
  for (const comment of comments ?? []) {
    const startLine = firstLine + comment.line + 1;
    const endLine = firstLine + comment.endLine + 1;
    const kinds = refKinds(comment.text, true);
    const firstKind = kinds.at(0);
    if (firstKind !== undefined) {
      emit('refs', { endLine, kind: firstKind, kinds, path, startLine, text: comment.text });
    }
    if (isTodo(comment.text)) {
      emit('todos', { endLine, path, startLine, text: comment.text });
    }
    if (isHistory(comment.text)) {
      emit('history', { endLine, path, startLine, text: comment.text });
    }
    if (!inMarkdown) {
      const proseEntry = { endLine, path, startLine, text: comment.text };
      const caseEntry = caseEntryOf(proseEntry);
      if (caseEntry !== null) {
        emit('case', caseEntry);
      }
      const durableEntry = durableEntryOf(proseEntry);
      if (durableEntry !== null) {
        emit('durable', durableEntry);
      }
    }
    if (comment.lines.some(line => width(line) > MaxLineWidth)) {
      emit('skipped', {
        form: 'css',
        line: startLine,
        path,
        reason: 'still overflows after reflow',
      });
    }
  }
};
