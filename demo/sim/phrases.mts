import type { Option, SayAction, WorkOption } from './types.mts';

/**
 * Describes what a typed prompt asks for: the actions read from it, or why none could be.
 */
export type Reading = { actions: SayAction[]; kind: 'read' } | { kind: 'unread'; why: string };

type IssueOption = Exclude<Option, 'refuteFindings'> | WorkOption;

/**
 * Defines the words that ask for each way of working on an issue.
 */
const OptionPhrases = {
  addressFeedback: /\b(?:address|answer|respond to)\b[^.;]*\b(?:feedback|comments?|reviews?)\b/i,
  draft: /\bdraft\b/i,
  fixCi: /\bfix\b[^.;]*\bci\b|\bget (?:it|them|ci) green\b/i,
  mergeWhenReady: /\b(?:merge|land)\b/i,
  planFirst: /\bplan\b/i,
  selfReview: /\bself[- ]?review/i,
  stack: /\bstack/i,
} as const satisfies Record<IssueOption, RegExp>;

const IssueNumbers = /\bissues?\s+#?\d+(?:\s*(?:,|and|&|then)\s*(?:issue\s+)?#?\d+\b)*/gi;
const PrNumbers = /(?:\b(?:prs?|pull requests?)\s*#?|#)(\d+)/gi;
const ReviewOf =
  /\breview\s+(?:(?:my|the)\s+)?([a-z]+)['’]s\s+(?:(?:draft|open|new)\s+)?(prs?|pull\s+requests?)\b/i;
const OnceOpened = /\b(?:when|once|as soon as|after)\b/i;

/**
 * Defines the requests about a pull request that is already open.
 */
const PrPhrases = [
  ['fix-ci', OptionPhrases.fixCi],
  ['address-feedback', OptionPhrases.addressFeedback],
  ['rebase', /\brebase\b/i],
  ['review-pr', /\breview\b/i],
  ['merge', OptionPhrases.mergeWhenReady],
] as const satisfies readonly (readonly [
  Exclude<SayAction['kind'], 'review-when-opened' | 'work-on-issues'>,
  RegExp,
])[];

const isOption = (name: string): name is IssueOption => Object.hasOwn(OptionPhrases, name);

const CannotRead =
  "I can't simulate that. I can pick up an issue (with a plan first, as a draft, self-reviewed " +
  "or stacked), review a pull request or a colleague's when it opens, fix CI, answer feedback, " +
  'rebase or merge.';

/**
 * Describes the open pull requests a prompt can mean without naming a number.
 */
export interface OpenPullRequests {
  /**
   * The numbers of those by the developer a name or "teammate" stands for.
   */
  openOf: (name: string) => number[];
  own: number[];
}

const whichOf = (numbers: readonly number[]): Reading => ({
  kind: 'unread',
  why:
    numbers.length === 0
      ? 'Which pull request? None is open that I can tell you mean.'
      : `Which pull request? Open: ${numbers.map(number => `#${String(number)}`).join(', ')}.`,
});

/**
 * Reads the request to review someone else's work: what they open later, or what is open now.
 */
const readReviewOf = (
  text: string,
  [whole, name, noun]: RegExpExecArray,
  open: OpenPullRequests,
): Reading => {
  const numbers = open.openOf(name);
  if (OnceOpened.test(text.slice(text.indexOf(whole))) || numbers.length === 0) {
    return { actions: [{ author: name, kind: 'review-when-opened' }], kind: 'read' };
  }
  return numbers.length === 1 || noun.toLowerCase().endsWith('s')
    ? { actions: numbers.map(pr => ({ kind: 'review-pr', pr })), kind: 'read' }
    : whichOf(numbers);
};

/**
 * Reads a typed prompt for the requests the engine can simulate. A request about a pull request
 * that names no number means the developer's only open one, where there is one.
 */
export const readPrompt = (text: string, open: OpenPullRequests): Reading => {
  const actions: SayAction[] = [];
  const colleague = ReviewOf.exec(text);
  if (colleague !== null) {
    const reading = readReviewOf(text, colleague, open);
    switch (reading.kind) {
      case 'read':
        actions.push(...reading.actions);
        break;
      case 'unread':
        return reading;
    }
  }
  const rest = text.replace(ReviewOf, ' ');
  const issues = [...rest.matchAll(IssueNumbers)].flatMap(match =>
    [...match[0].matchAll(/\d+/g)].map(digits => Number(digits[0])),
  );
  if (issues.length > 0) {
    const wanted = Object.entries(OptionPhrases).flatMap(([name, phrase]) =>
      phrase.test(rest) && isOption(name) ? [[name, true] as const] : [],
    );
    return {
      actions: [
        {
          issues: [...new Set(issues)],
          kind: 'work-on-issues',
          options: Object.fromEntries(wanted),
        },
        ...actions,
      ],
      kind: 'read',
    };
  }
  const asked = PrPhrases.find(([, phrase]) => phrase.test(rest));
  if (asked !== undefined) {
    const named = [...rest.matchAll(PrNumbers)].map(match => Number(match[1]));
    const prs = named.length === 0 && open.own.length === 1 ? open.own : named;
    if (prs.length === 0 && actions.length === 0) {
      return whichOf(open.own);
    }
    actions.push(...prs.map(pr => ({ kind: asked[0], pr })));
  }
  return actions.length === 0 ? { kind: 'unread', why: CannotRead } : { actions, kind: 'read' };
};
