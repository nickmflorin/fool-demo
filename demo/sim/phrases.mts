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
  /\breview\s+(?:my\s+colleague\s+)?([a-z]+)['’]s\s+(?:draft\s+)?(?:prs?|pull\s+requests?)\b/i;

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
 * Reads a typed prompt for the requests the engine can simulate. A request about a pull request
 * that names no number is asked of `fallback`, the developer's only open one where there is one.
 */
export const readPrompt = (text: string, fallback: null | number): Reading => {
  const actions: SayAction[] = [];
  const colleague = ReviewOf.exec(text);
  if (colleague !== null) {
    actions.push({ author: colleague[1], kind: 'review-when-opened' });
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
    const prs = named.length === 0 && fallback !== null ? [fallback] : named;
    if (prs.length === 0 && actions.length === 0) {
      return { kind: 'unread', why: 'Which pull request? Give me its number.' };
    }
    actions.push(...prs.map(pr => ({ kind: asked[0], pr })));
  }
  return actions.length === 0 ? { kind: 'unread', why: CannotRead } : { actions, kind: 'read' };
};
