import { Paths } from '@tooling/monorepo/config/paths';
import { ReviewClaimSkipReason } from '@tooling/monorepo/config/pull-requests/review-procedure-events';
import { PublishedBadges } from '@tooling/monorepo/config/pull-requests/reviewing';
import { RuleId } from '@tooling/monorepo/config/rules';

import { ProcedurePaths } from './paths.mts';

/**
 * Defines one phrase a check requires the review procedure to keep, and what its absence costs.
 */
export interface RequiredPhrase {
  readonly needle: string;
  /**
   * The behavior the phrase protects, quoted in the error its absence raises.
   */
  readonly why: string;
}

/**
 * Defines the instructions the corpus-load protocol cannot lose. Each is a phrase whose absence
 * means the procedure has drifted back toward the single-call form that silently under-loads.
 */
const CorpusProtocol: readonly RequiredPhrase[] = [
  { needle: '--write', why: 'the call that writes each chunk to a file the reviewer reads whole' },
  { needle: 'rule heading', why: 'the completeness count the reviewer must verify' },
];

const ProcedureFiles = ProcedurePaths.join(', ');

/**
 * Rejects a review procedure that no longer tells the reviewer to load the corpus in verified
 * chunks.
 *
 * A single `yarn rules:bundle` call on a code PR produces ~250 KB, which the harness persists to a
 * file and replaces with a preview, so the reviewer proceeds having read almost none of the corpus,
 * and nothing about the transcript looks wrong, so a review that loses `workflow/code-review` that
 * way is a review with no rule governing how it publishes. The phrases this checks keep the
 * chunked form in place, so their absence is an error rather than a style note.
 *
 * @param {string} procedure
 *   The combined text of the router, the reviewer agent and the two mode skills.
 *
 * @returns {string[]} One error per missing instruction.
 */
export const validateCorpusProtocol = (procedure: string): string[] =>
  CorpusProtocol.filter(({ needle }) => !procedure.includes(needle)).map(
    ({ needle, why }) =>
      `${ProcedureFiles}: the corpus load no longer mentions \`${needle}\` — ${why}. Without it ` +
      `the corpus load reverts to a single call, which exceeds the inline cap and is silently ` +
      `truncated`,
  );

/**
 * Defines the phrases that keep the slice reader and the coverage check in the review procedure.
 *
 * A single reviewer can stop part way through a large corpus, leaving the rules it never reached
 * unapplied with nothing in its transcript looking wrong.
 */
const CoverageProtocol: readonly RequiredPhrase[] = [
  {
    needle: 'pr-rule-reviewer',
    why: 'the reader of each slice of a rules corpus too large for one reviewer',
  },
  {
    needle: 'rules:coverage',
    why: 'the check that every reader read its chunks whole before a report merges',
  },
  {
    needle: 'Three outcomes end the review through the stop of',
    why: 'the stop that ends an unrecoverable review with a notice and a handoff',
  },
  {
    needle: 'A session that picked up the handoff of a stopped review enters at',
    why: 'the entry that lets a fresh session finish a stopped review from its handoff',
  },
];

/**
 * Rejects a review procedure that no longer names the slice reader or the coverage check.
 *
 * @param {string} procedure
 *   The combined text of the router, the reviewer agent and the two mode skills.
 *
 * @returns {string[]} One error per missing phrase.
 */
export const validateCoverageProtocol = (procedure: string): string[] =>
  CoverageProtocol.filter(({ needle }) => !procedure.includes(needle)).map(
    ({ needle, why }) =>
      `${ProcedureFiles}: the review procedure no longer mentions \`${needle}\`: ${why}. ` +
      'Without it a slice of the corpus can go unread, and its rules unapplied, with nothing ' +
      'holding the review',
  );

/**
 * Defines the interlocks that make the invocation-time options safe. Each is a phrase whose absence
 * turns an option from a convenience into a way to publish something nobody checked.
 */
const OptionInterlocks: readonly RequiredPhrase[] = [
  { needle: 'blocking finding', why: 'the approve-contradicts-the-review interlock' },
  {
    needle: 'by name',
    why: 'the rule that nothing is submitted unless the user named the action',
  },
  { needle: 'Step 3.6', why: 'the audit of comments already left' },
  { needle: '422', why: 'the refusal GitHub returns for approving your own PR, raised up front' },
  {
    needle: '/reviewing',
    why: 'the claim that puts the reviewer chip on an open PR before the read starts',
  },
  {
    needle: 'review-claim:skip',
    why: 'the command that records a skipped claim, without which the review-procedure hook holds',
  },
  ...Object.values(ReviewClaimSkipReason).map(reason => ({
    needle: `\`${reason}\``,
    why: 'a reason the claim-skip command accepts, which the procedure maps a skipped claim to',
  })),
  {
    needle: 'workflow/code-review.md',
    why: 'the rule holding every standard a step applies',
  },
];

/**
 * Defines the writing standards the rule cannot lose. Each is a phrase whose absence means a review
 * is no longer told to do something an author relies on.
 */
const WritingStandards: readonly RequiredPhrase[] = [
  {
    needle: 'Every finding shows the code',
    why: 'the requirement that a finding shows the snippet that is wrong and the one replacing it',
  },
  {
    needle: 'throat-clearing',
    why: 'the ban on openers that announce a point instead of making it',
  },
  {
    needle: '| Considered',
    why: 'the closing table, which is the only place a lens that found nothing is reported',
  },
  {
    needle: 'A Lens Is Applied by Filling a Table',
    why: 'the requirement that a lens builds its table before its mark reads as applied',
  },
  {
    needle: 'An Addition Is Questioned Before Its Wiring',
    why: 'the question of whether an addition should exist, asked before its defects are repaired',
  },
  {
    needle: 'A Review Posts Every Finding It Formed',
    why:
      'the rule that a finding the pass formed posts unless the developer confirms leaving ' +
      'it out',
  },
];

/**
 * Rejects a review procedure whose posting interlock is gone.
 *
 * @param {string} procedure
 *   The combined text of the router, the reviewer agent and the two mode skills.
 *
 * @returns {string[]} One error per missing interlock.
 */
export const validatePublishingContract = (procedure: string): string[] =>
  OptionInterlocks.filter(({ needle }) => !procedure.includes(needle)).map(
    ({ needle, why }) =>
      `${ProcedureFiles}: no longer mention "${needle}" — ${why}. Without it an invocation ` +
      `option can publish or submit something no one checked`,
  );

/**
 * Rejects a rule that no longer names every badge a review publishes, or that has lost a writing
 * standard.
 *
 * @param {string} rule The contents of the code-review rule.
 *
 * @returns {string[]} One error per missing badge or standard.
 */
export const validateWritingContract = (rule: string): string[] => [
  ...PublishedBadges.filter(({ badge }) => !rule.includes(badge)).map(
    ({ badge, meaning }) =>
      `${Paths['rule-library'][RuleId.CodeReview].path}: the badge ${badge} for ${meaning} is ` +
      `missing — every published comment carries its badge, and the vocabulary is closed`,
  ),
  ...WritingStandards.filter(({ needle }) => !rule.includes(needle)).map(
    ({ needle, why }) =>
      `${Paths['rule-library'][RuleId.CodeReview].path}: no longer mentions "${needle}" — ` +
      `${why}. Every review path is written to this rule, so losing it changes what each one ` +
      `publishes`,
  ),
];
