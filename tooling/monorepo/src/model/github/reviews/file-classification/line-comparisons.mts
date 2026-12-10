import { FenceLineKind, fenceLineKindsOf } from '@tooling/lib/markdown';

import type { ChangedFileText, MarkdownRoleOptions, StrictLines } from './types/index.mts';
import type { DiffBlockTexts } from '../../unified-diff.mts';

import { ruleMatcher } from '../../../rules/matcher.mts';

import {
  BlockComparison,
  IndentedCodeLinePattern,
  MarkdownLineRole,
  MarkdownSourcePaths,
  NoStrictLines,
  ScriptSourcePaths,
  WrappedCodeSpanPattern,
} from './constants.mts';
import { scriptStrictLinesOf } from './script-strict-lines.mts';

const isScriptSourcePath = ruleMatcher(ScriptSourcePaths);

const isMarkdownSourcePath = ruleMatcher(MarkdownSourcePaths);

/**
 * Resolves how each block of a changed file is compared for a formatting-only change, from the
 * file's head text.
 */
export class LineComparisons {
  readonly #lines: null | StrictLines;

  private constructor(lines: null | StrictLines) {
    this.#lines = lines;
  }

  static #markdownLinesOf(text: string): StrictLines {
    const kinds = fenceLineKindsOf(text);
    const code = new Set<number>();
    let previous: MarkdownLineRole = MarkdownLineRole.Blank;
    const prose = text.split('\n').map((line, index) => {
      previous = LineComparisons.#markdownRoleOf(line, { kind: kinds.at(index), previous });
      switch (previous) {
        case MarkdownLineRole.Blank:
        case MarkdownLineRole.Prose:
          return line;
        case MarkdownLineRole.Code:
          code.add(index + 1);
          return '';
      }
    });
    return {
      exact: new Set([...code, ...LineComparisons.#wrappedCodeSpanLinesOf(prose.join('\n'))]),
      trimmed: new Set(),
    };
  }

  static #markdownRoleOf(line: string, { kind, previous }: MarkdownRoleOptions): MarkdownLineRole {
    switch (kind) {
      case FenceLineKind.Closing:
      case FenceLineKind.Inside:
      case FenceLineKind.Opening:
        return MarkdownLineRole.Code;
      case FenceLineKind.None:
      case undefined:
        return LineComparisons.#unfencedRoleOf(line, previous);
    }
  }

  static #unfencedRoleOf(line: string, previous: MarkdownLineRole): MarkdownLineRole {
    if (line.trim() === '') {
      return MarkdownLineRole.Blank;
    }
    switch (previous) {
      case MarkdownLineRole.Blank:
      case MarkdownLineRole.Code:
        return IndentedCodeLinePattern.test(line) ? MarkdownLineRole.Code : MarkdownLineRole.Prose;
      case MarkdownLineRole.Prose:
        return MarkdownLineRole.Prose;
    }
  }

  static #wrappedCodeSpanLinesOf(prose: string): number[] {
    return [...prose.matchAll(WrappedCodeSpanPattern)].flatMap(({ 0: span, index }) => {
      if (!span.includes('\n')) {
        return [];
      }
      const first = prose.slice(0, index).split('\n').length;
      return Array.from({ length: span.split('\n').length }, (_, offset) => first + offset);
    });
  }

  public static of({ path, text }: ChangedFileText): LineComparisons {
    if (isScriptSourcePath(path)) {
      return new LineComparisons(text === null ? null : scriptStrictLinesOf({ path, text }));
    }
    if (isMarkdownSourcePath(path)) {
      return new LineComparisons(text === null ? null : LineComparisons.#markdownLinesOf(text));
    }
    return new LineComparisons(NoStrictLines);
  }

  public static readsHeadText(path: string): boolean {
    return isScriptSourcePath(path) || isMarkdownSourcePath(path);
  }

  public comparisonOf(added: DiffBlockTexts['added']): BlockComparison | null {
    const lines = this.#lines;
    if (lines === null) {
      return null;
    }
    if (added.some(({ line }) => lines.exact.has(line))) {
      return BlockComparison.Exact;
    }
    return added.some(({ line }) => lines.trimmed.has(line))
      ? BlockComparison.Trimmed
      : BlockComparison.Collapsed;
  }
}
