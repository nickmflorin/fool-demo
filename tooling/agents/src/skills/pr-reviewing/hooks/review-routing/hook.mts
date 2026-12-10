import {
  PullNumberPattern,
  PullUrlPattern,
  resolvePullRequest,
} from '@tooling/github/pull-requests/references';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial, field, settingOr, stringField } from '@tooling/lib/claude-hooks';
import { HookMode } from '@tooling/monorepo/config/hooks';
import type { CapturingBuiltInReviewSkill } from '@tooling/monorepo/config/pull-requests/review-procedure-events';
import {
  BuiltInReviewValuedOptions,
  CapturingBuiltInReviewSkills,
} from '@tooling/monorepo/config/pull-requests/review-procedure-events';
import { SkillId } from '@tooling/monorepo/config/skills';

import { isReviewInProgress, reviewProcedureLogOf } from '../../review-procedure-log.mts';

const AllowedReviewSkills = [
  'code-review',
  SkillId.PrPeerReviewing,
  SkillId.PrReviewing,
  SkillId.PrSelfReviewing,
  'security-review',
  'pr-addressing',
];

/**
 * Defines the pattern that finds a pull request in a skill name: `pr`, `prs` or `pull-request` as a
 * whole hyphenated word.
 *
 * A bare substring match would find `pr` inside `spring` or `improve`.
 */
const PullRequestPattern = /(^|[-_.])(prs?|pull[-_.]?requests?)($|[-_.])/;

/**
 * Defines the pattern that finds a review action in a skill name: `review`, `audit`, `critique` or
 * `inspect`, with its common endings, as a whole hyphenated word.
 *
 * Whole words keep `deploy-preview` out, since `preview` merely contains the letters.
 */
const ReviewActionPattern =
  /(^|[-_.])(review|audit|critique|inspect)(s|ed|er|ers|ing|ion)?($|[-_.])/;

const ArgumentSeparator = /\s+/;

const ValuedOptions = new Set(BuiltInReviewValuedOptions);

interface RoutingSettings {
  /**
   * The `REVIEW_ROUTING_ALLOW` value, a comma-separated list of extra skill names never routed, or
   * undefined where the variable is unset.
   */
  readonly allow: string | undefined;
  /**
   * Whether the routed call is refused rather than let through with the reason as context.
   */
  readonly isBlocking: boolean;
  readonly promptId: null | string;
  readonly root: string;
  readonly sessionId: string | undefined;
}

/**
 * Defines the environment settings that decide which review skills the hook captures.
 */
export interface ReviewRoutingOptions {
  /**
   * The `REVIEW_ROUTING_ALLOW` value, or undefined where the variable is unset.
   */
  readonly allow: string | undefined;
}

const normalizedNameOf = (reference: string): string => {
  const command = reference.trim().replace(/^\//, '').replace(/\s.*$/s, '');
  const scopeEnd = command.lastIndexOf(':');
  const isPathScoped = scopeEnd !== -1 && command.slice(0, scopeEnd).includes('/');
  return (isPathScoped ? command.slice(scopeEnd + 1) : command).toLowerCase();
};

const allowedNamesFor = (allow: string | undefined): ReadonlySet<string> =>
  new Set<string>([
    ...AllowedReviewSkills,
    ...settingOr(allow, '').split(',').map(normalizedNameOf),
  ]);

/**
 * Returns whether a skill or command name is a review skill outside every allow list.
 *
 * A plugin prefix is part of the name, so an allow-list entry covers only the plugin it names. A
 * directory prefix is not: a session in a worktree sees a repository skill under the worktree's
 * path, so that prefix, a leading slash, the arguments after the name and case are all ignored.
 *
 * @param {string} reference The skill name as invoked, with its `plugin:` prefix where it has one.
 * @param {Pick<ReviewRoutingOptions, 'allow'>} options
 *   The environment's allow list, whose names are never routed.
 *
 * @returns {boolean} Whether the name is a review skill and is on no allow list.
 */
export const isThirdPartyReviewSkill = (
  reference: string,
  { allow }: Pick<ReviewRoutingOptions, 'allow'>,
): boolean => {
  const name = normalizedNameOf(reference);
  const base = name.slice(name.lastIndexOf(':') + 1);
  const isReview =
    base === 'review' || (PullRequestPattern.test(base) && ReviewActionPattern.test(base));
  return isReview && !allowedNamesFor(allow).has(name);
};

const isCapturingBuiltInReviewSkill = (name: string): name is CapturingBuiltInReviewSkill =>
  Object.hasOwn(CapturingBuiltInReviewSkills, name);

interface Invocation {
  readonly args: string;
  readonly prefix: '' | '/';
  readonly reference: string;
}

interface PullRequestOfOptions {
  readonly args: string;
  readonly root: string;
}

const isOptionValueAt = (words: readonly string[], index: number): boolean =>
  index > 0 &&
  ValuedOptions.has(words.at(index - 1) as (typeof BuiltInReviewValuedOptions)[number]);

const pullRequestOf = ({ args, root }: PullRequestOfOptions): null | number => {
  const words = args.split(ArgumentSeparator);
  const selector = words.find(
    (word, index) =>
      !isOptionValueAt(words, index) && (PullNumberPattern.test(word) || PullUrlPattern.test(word)),
  );
  return selector === undefined
    ? null
    : (resolvePullRequest({ repo: null, selector }, root)?.pull ?? null);
};

interface CaptureRequest {
  readonly isInReview: boolean;
  readonly isRoutable: boolean;
  readonly pullRequest: null | number;
  readonly skill: string;
}

interface BuiltInCaptureOptions {
  readonly args: string;
  readonly settings: RoutingSettings;
}

const builtInCaptureRequestOf = (
  skill: CapturingBuiltInReviewSkill,
  { args, settings: { root, sessionId } }: BuiltInCaptureOptions,
): CaptureRequest | null => {
  const isInReview = isReviewInProgress(sessionId);
  if (isInReview && !CapturingBuiltInReviewSkills[skill].opensInReview) {
    return null;
  }
  const pullRequest = pullRequestOf({ args, root });
  if (!isInReview && pullRequest === null) {
    return null;
  }
  return { isInReview, isRoutable: false, pullRequest, skill };
};

const captureRequestOf = (
  { args, reference }: Invocation,
  settings: RoutingSettings,
): CaptureRequest | null => {
  const skill = normalizedNameOf(reference);
  if (isCapturingBuiltInReviewSkill(skill)) {
    return builtInCaptureRequestOf(skill, { args, settings });
  }
  if (!isThirdPartyReviewSkill(reference, { allow: settings.allow })) {
    return null;
  }
  return {
    isInReview: isReviewInProgress(settings.sessionId),
    isRoutable: true,
    pullRequest: pullRequestOf({ args, root: settings.root }),
    skill,
  };
};

interface CaptureOpening {
  readonly pullRequest: null | number;
  readonly skill: string;
}

const openCapture = (
  opening: CaptureOpening,
  { promptId, sessionId }: RoutingSettings,
): boolean => {
  if (sessionId === undefined) {
    return false;
  }
  reviewProcedureLogOf(sessionId).recordCaptureOpen({ ...opening, promptId });
  return true;
};

interface CapturedTextOptions extends CaptureOpening {
  readonly isInReview: boolean;
  readonly prefix: Invocation['prefix'];
}

const capturedTextFor = ({
  isInReview,
  prefix,
  pullRequest,
  skill,
}: CapturedTextOptions): string => {
  const command = `${prefix}pr-reviewing ${pullRequest ?? '<pr>'} --code-review=captured`;
  const composing = isInReview
    ? 'They join the correctness part of the review in progress, which its compose step merges.'
    : `Run \`${command}\` to compose them with the rules and lens reviews.`;
  return (
    `review-routing: \`${prefix}${skill}\` runs with a capture open. The review-write gate ` +
    'captures its posts, and refuses them under its default `deny` mode, and its findings are ' +
    `the correctness part of one composed review. ${composing}`
  );
};

const uncapturedTextFor = (skill: string, prefix: Invocation['prefix']): string =>
  `review-routing: no capture could be opened for \`${prefix}${skill}\`, because the call names ` +
  'no session whose review procedure log could record it, so its findings will not join a ' +
  `composed review. This repository reviews pull requests through \`${prefix}pr-reviewing\`; ` +
  'run it instead.';

const blockedTextFor = (skill: string, prefix: Invocation['prefix']): string =>
  `review-routing: \`${prefix}${skill}\` cannot run here, because the call names no session ` +
  "whose review procedure log could open a capture for it, and a review skill's findings reach " +
  'GitHub only as the correctness part of one composed review. Run ' +
  `\`${prefix}pr-reviewing\` instead.`;

interface RoutingVerdict {
  readonly blocks: boolean;
  readonly text: string;
}

const verdictOf = (invocation: Invocation, settings: RoutingSettings): null | RoutingVerdict => {
  const request = captureRequestOf(invocation, settings);
  if (request === null) {
    return null;
  }
  if (openCapture({ pullRequest: request.pullRequest, skill: request.skill }, settings)) {
    return {
      blocks: false,
      text: capturedTextFor({
        isInReview: request.isInReview,
        prefix: invocation.prefix,
        pullRequest: request.pullRequest,
        skill: request.skill,
      }),
    };
  }
  if (!request.isRoutable) {
    return null;
  }
  return settings.isBlocking
    ? { blocks: true, text: blockedTextFor(request.skill, invocation.prefix) }
    : { blocks: false, text: uncapturedTextFor(request.skill, invocation.prefix) };
};

const skillCallOutcome = (payload: unknown, settings: RoutingSettings): HookOutcome => {
  if (stringField(payload, 'tool_name') !== 'Skill') {
    return null;
  }
  const input = field(payload, 'tool_input');
  const skill = stringField(input, 'skill');
  if (skill === undefined) {
    return null;
  }
  const verdict = verdictOf(
    { args: stringField(input, 'args') ?? '', prefix: '', reference: skill },
    settings,
  );
  if (verdict === null) {
    return null;
  }
  return verdict.blocks ? denial(verdict.text) : advice(verdict.text);
};

const expansionOutcome = (payload: unknown, settings: RoutingSettings): HookOutcome => {
  const command = stringField(payload, 'command_name');
  if (command === undefined) {
    return null;
  }
  const verdict = verdictOf(
    { args: stringField(payload, 'command_args') ?? '', prefix: '/', reference: command },
    settings,
  );
  if (verdict === null) {
    return null;
  }
  return verdict.blocks
    ? { decision: 'block', reason: verdict.text }
    : { additionalContext: verdict.text, hookEventName: 'UserPromptExpansion' };
};

export const hook: Hook = (payload, { checkoutRoot, mode }) => {
  const setting = settingOr(mode, HookMode.Deny);
  if (setting === HookMode.Off) {
    return null;
  }
  const settings = {
    allow: process.env.REVIEW_ROUTING_ALLOW,
    isBlocking: setting === HookMode.Deny,
    promptId: stringField(payload, 'prompt_id') ?? null,
    root: checkoutRoot,
    sessionId: stringField(payload, 'session_id'),
  };
  const event = stringField(payload, 'hook_event_name');
  if (event === 'PreToolUse') {
    return skillCallOutcome(payload, settings);
  }
  if (event === 'UserPromptExpansion') {
    return expansionOutcome(payload, settings);
  }
  return null;
};
