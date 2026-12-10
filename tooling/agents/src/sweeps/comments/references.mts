import type { StripText } from './types.mts';

export interface StrippedReferences {
  readonly count: number;
  readonly strips: readonly StripText[];
  readonly text: string;
}

interface StripRule {
  readonly checksGoverningWord: boolean;
  readonly pattern: RegExp;
}

const IssueNumber = '#[1-9]\\d{0,4}';

/**
 * Defines the private-use character a backtick span is overwritten with before references are
 * matched, so a reference inside code is never stripped.
 */
const MaskCharacter = '';
const BacktickSpanPattern = /(`+)[\s\S]*?\1/g;
const LetterPattern = /[\p{L}]/u;
const GoverningWordPattern =
  /\b(?:in|from|by|per|after|since|see|via|with|of|to|for|on|at|until|before|under|and|or)\s*$/i;

const StripRules: readonly StripRule[] = [
  {
    checksGoverningWord: true,
    pattern: new RegExp(
      `\\s*\\((?:see\\s+)?(?:(?:PR|pull ` +
        `request|pull|issue)\\s+)?${IssueNumber}(?:,\\s*(?:and\\s+)?${IssueNumber})*\\)(?![(\\w])`,
      'gi',
    ),
  },
  {
    checksGoverningWord: true,
    pattern: new RegExp(`\\s*\\[${IssueNumber}\\](?![(\\[])`, 'g'),
  },
  {
    checksGoverningWord: false,
    pattern: new RegExp(`\\s*(?:—|--)\\s*see\\s+${IssueNumber}(?=[.;)]|$)`, 'gi'),
  },
  {
    checksGoverningWord: false,
    pattern: new RegExp(`[,;]\\s*see\\s+${IssueNumber}(?=\\.)`, 'gi'),
  },
  { checksGoverningWord: true, pattern: /\s*\(Phase\s+\d+(?:\.\d+)*\)/gi },
];

/**
 * Removes bare issue, pull request and phase references from a text, leaving any inside a code span
 * and any the text's meaning depends on. Nothing is removed where `enabled` is false.
 */
export const stripRefs = (text: string, enabled: boolean): StrippedReferences => {
  if (!enabled) {
    return { count: 0, strips: [], text };
  }
  let out = text;
  let masked = text.replace(BacktickSpanPattern, span => MaskCharacter.repeat(span.length));
  let count = 0;
  for (const rule of StripRules) {
    const cuts: [number, number][] = [];
    for (const match of masked.matchAll(rule.pattern)) {
      if (rule.checksGoverningWord && GoverningWordPattern.test(masked.slice(0, match.index))) {
        continue;
      }
      cuts.push([match.index, match[0].length]);
    }
    for (const [at, length] of cuts.toReversed()) {
      out = out.slice(0, at) + out.slice(at + length);
      masked = masked.slice(0, at) + masked.slice(at + length);
      count++;
    }
  }
  if (count === 0) {
    return { count: 0, strips: [], text };
  }
  out = out.trim();
  if (!LetterPattern.test(out)) {
    return { count: 0, strips: [], text };
  }
  return { count, strips: [{ after: out, before: text }], text: out };
};
