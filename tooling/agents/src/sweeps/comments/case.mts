import type { QueuedComment, QueueEntry } from './types.mts';

import { proseParagraphsOf, sentencesOf } from './prose.mts';
import { isDirective } from './queues.mts';

export type CaseReason = 'code-start' | 'double-hyphen' | 'em-dash' | 'lowercase-start';

const LowercaseStartPattern = /^\p{Ll}/u;
const CodeStartPattern = /^[`'"‘“\d]/;
const InlineCodePattern = /`[^`]*`/g;
const DoubleHyphen = ' -- ';

const EmDash = String.fromCodePoint(0x2014);

export const caseReasonsOf = (text: string): CaseReason[] => {
  if (isDirective(text.trimStart())) {
    return [];
  }
  const paragraphs = proseParagraphsOf(text).map(paragraph => paragraph.text);
  if (paragraphs.some(paragraph => paragraph.startsWith('Safe type coercion -- '))) {
    return [];
  }
  const starts = paragraphs.flatMap(sentencesOf);
  const reasons: CaseReason[] = [];
  if (starts.some(start => LowercaseStartPattern.test(start))) {
    reasons.push('lowercase-start');
  }
  if (starts.some(start => CodeStartPattern.test(start))) {
    reasons.push('code-start');
  }
  if (
    paragraphs.some(paragraph => paragraph.replace(InlineCodePattern, '').includes(DoubleHyphen))
  ) {
    reasons.push('double-hyphen');
  }
  if (paragraphs.some(paragraph => paragraph.replace(InlineCodePattern, '').includes(EmDash))) {
    reasons.push('em-dash');
  }
  return reasons;
};

export const caseEntryOf = (input: QueuedComment): null | QueueEntry => {
  const reasons = caseReasonsOf(input.text);
  const reason = reasons.at(0);
  return reason === undefined ? null : { ...input, reason, reasons };
};
