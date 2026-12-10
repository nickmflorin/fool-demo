import { AgentEffort, AgentEfforts, AgentModels } from '../agents.mts';

import { FeedbackSeverities } from './feedback/rating.mts';

/**
 * Defines the modes a review runs in: a peer review, or a self-review.
 */
export const ReviewMode = Object.freeze({ Peer: 'peer', Self: 'self' } as const);

export type ReviewMode = (typeof ReviewMode)[keyof typeof ReviewMode];

/**
 * Defines every {@link ReviewMode}, in a list.
 */
export const ReviewModes = Object.values(ReviewMode);

/**
 * Defines how a review is posted: not at all, as a pending review, or submitted.
 */
export const ReviewPost = Object.freeze({
  None: 'none',
  Pending: 'pending',
  Submit: 'submit',
} as const);

export type ReviewPost = (typeof ReviewPost)[keyof typeof ReviewPost];

/**
 * Defines every {@link ReviewPost}, in a list.
 */
export const ReviewPosts = Object.values(ReviewPost);

/**
 * Defines the review events the `--event` flag names.
 *
 * A comment review is kept for the self-review of the author's own pull request, because GitHub
 * refuses an approval or a request for changes from a pull request's own author.
 */
export const ReviewEventFlag = Object.freeze({
  Approve: 'approve',
  Comment: 'comment',
  RequestChanges: 'request-changes',
} as const);

export type ReviewEventFlag = (typeof ReviewEventFlag)[keyof typeof ReviewEventFlag];

/**
 * Defines every {@link ReviewEventFlag}, in a list.
 */
export const ReviewEventFlags = Object.values(ReviewEventFlag);

/**
 * Defines the event GitHub's API takes for each {@link ReviewEventFlag}.
 */
export const ReviewWireEvents = {
  [ReviewEventFlag.Approve]: 'APPROVE',
  [ReviewEventFlag.Comment]: 'COMMENT',
  [ReviewEventFlag.RequestChanges]: 'REQUEST_CHANGES',
} as const satisfies Record<ReviewEventFlag, string>;

/**
 * Defines a review event as GitHub's API takes it.
 */
export type ReviewWireEvent = (typeof ReviewWireEvents)[ReviewEventFlag];

/**
 * Defines how a review runs its lenses: inline, in agents, or not at all.
 */
export const ReviewLensMode = Object.freeze({
  Agents: 'agents',
  Inline: 'inline',
  Off: 'off',
} as const);

export type ReviewLensMode = (typeof ReviewLensMode)[keyof typeof ReviewLensMode];

/**
 * Defines every {@link ReviewLensMode}, in a list.
 */
export const ReviewLensModes = Object.values(ReviewLensMode);

/**
 * Defines where the code review a review runs comes from.
 */
export const CodeReviewSource = Object.freeze({
  Captured: 'captured',
  Level: 'level',
  Off: 'off',
  Skill: 'skill',
} as const);

export type CodeReviewSource = (typeof CodeReviewSource)[keyof typeof CodeReviewSource];

/**
 * Defines the code review sources the `--code-review` flag names by keyword, rather than by an
 * effort level or a skill name.
 */
export const CodeReviewKeywords = Object.freeze([
  CodeReviewSource.Off,
  CodeReviewSource.Captured,
] as const);

/**
 * Defines one code review source the `--code-review` flag names by keyword.
 */
export type CodeReviewKeyword = (typeof CodeReviewKeywords)[number];

/**
 * Narrows a `--code-review` value to a {@link CodeReviewKeyword}.
 */
export const isCodeReviewKeyword = (value: string): value is CodeReviewKeyword =>
  CodeReviewKeywords.includes(value as CodeReviewKeyword);

/**
 * Defines the parts of a review that `--only` can narrow it to.
 */
export const ReviewOnlyPart = Object.freeze({
  Defects: 'defects',
  Lenses: 'lenses',
  Rules: 'rules',
} as const);

export type ReviewOnlyPart = (typeof ReviewOnlyPart)[keyof typeof ReviewOnlyPart];

/**
 * Defines every {@link ReviewOnlyPart}, in a list.
 */
export const ReviewOnlyParts = Object.values(ReviewOnlyPart);

/**
 * Defines the settings an `--only` part fixes, each absent where the part leaves it to the caller.
 */
export interface ReviewOnlyExpansion {
  readonly codeReview?: typeof CodeReviewSource.Off;
  readonly lenses?: ReviewLensMode;
  /**
   * The mark that the part needs the lenses on, whatever mode runs them.
   */
  readonly lensesRequired?: true;
  readonly ruleChunks?: false;
}

/**
 * Defines the settings each `--only` part fixes.
 */
export const ReviewOnlyExpansions = {
  [ReviewOnlyPart.Defects]: {
    lenses: ReviewLensMode.Off,
    ruleChunks: false,
  },
  [ReviewOnlyPart.Lenses]: {
    codeReview: CodeReviewSource.Off,
    lensesRequired: true,
    ruleChunks: false,
  },
  [ReviewOnlyPart.Rules]: { codeReview: CodeReviewSource.Off, lenses: ReviewLensMode.Off },
} as const satisfies Record<ReviewOnlyPart, ReviewOnlyExpansion>;

/**
 * Defines the facts about a pull request that steer a review's rule selection where the caller
 * named no part, preset, include or exclude.
 */
export const ReviewSteering = Object.freeze({
  BotAuthor: 'bot-author',
  NoExecutableCode: 'no-executable-code',
} as const);

export type ReviewSteering = (typeof ReviewSteering)[keyof typeof ReviewSteering];

export const ReviewSteeringPresets: Readonly<Record<ReviewSteering, readonly string[]>> = {
  [ReviewSteering.BotAuthor]: [],
  [ReviewSteering.NoExecutableCode]: [],
};

/**
 * Defines whether a review claims its pull request by default, for each mode and post.
 *
 * Only a submitted peer review claims by default, so that a run that never posts leaves no
 * reviewer chip on the pull request. A pending review adds no chip.
 */
export const ReviewClaimDefaults = {
  [ReviewMode.Peer]: {
    [ReviewPost.None]: false,
    [ReviewPost.Pending]: false,
    [ReviewPost.Submit]: true,
  },
  [ReviewMode.Self]: {
    [ReviewPost.None]: false,
    [ReviewPost.Pending]: false,
    [ReviewPost.Submit]: false,
  },
} as const satisfies Record<ReviewMode, Record<ReviewPost, boolean>>;

/**
 * Defines the code review level and the lens mode a review takes where nothing else
 * sets them.
 */
export const ReviewSettingDefaults = Object.freeze({
  codeReviewLevel: AgentEffort.High,
  lenses: ReviewLensMode.Inline,
} as const);

/**
 * Defines the value of the `--refute` flag that turns refutation on.
 */
export const RefuteAllValue = 'all';

/**
 * Defines the kinds of file a review counts as holding no executable code.
 */
export const NonExecutableFileKind = Object.freeze({
  Docs: 'docs',
  Generated: 'generated',
  Lockfile: 'lockfile',
  Rules: 'rules',
} as const);

export type NonExecutableFileKind =
  (typeof NonExecutableFileKind)[keyof typeof NonExecutableFileKind];

/**
 * Defines the path patterns that place a file in each kind with no executable code.
 */
export const NonExecutableFilePatterns = {
  [NonExecutableFileKind.Docs]: [/\.mdx?$/u, /^docs\//u],
  [NonExecutableFileKind.Generated]: [/^\.github\/instructions\//u, /(?:^|\/)generated\//u],
  [NonExecutableFileKind.Lockfile]: [
    /(?:^|\/)yarn\.lock$/u,
    /(?:^|\/)Cargo\.lock$/u,
    /(?:^|\/)uv\.lock$/u,
    /(?:^|\/)poetry\.lock$/u,
  ],
  [NonExecutableFileKind.Rules]: [/^\.rule-library\//u, /^\.claude\/rules\//u],
} as const satisfies Record<NonExecutableFileKind, readonly RegExp[]>;

/**
 * Defines how many times a review argument may be given.
 */
export const ReviewArgumentArity = Object.freeze({
  One: 'one',
  Optional: 'optional',
  Repeatable: 'repeatable',
} as const);

export type ReviewArgumentArity = (typeof ReviewArgumentArity)[keyof typeof ReviewArgumentArity];

/**
 * Defines where a review argument's value comes from where the caller does not give it.
 */
export const ReviewArgumentDefaultKind = Object.freeze({
  Derived: 'derived',
  None: 'none',
  Required: 'required',
  Value: 'value',
} as const);

/**
 * Defines a review argument's default, with the value where the default is a fixed one.
 */
export type ReviewArgumentDefault =
  | { readonly kind: typeof ReviewArgumentDefaultKind.Value; readonly value: string }
  | {
      readonly kind:
        | typeof ReviewArgumentDefaultKind.Derived
        | typeof ReviewArgumentDefaultKind.None
        | typeof ReviewArgumentDefaultKind.Required;
      readonly value?: never;
    };

/**
 * Defines one argument a review invocation takes.
 */
export interface ReviewArgumentSpec {
  readonly arity: ReviewArgumentArity;
  readonly default: ReviewArgumentDefault;
  readonly flags: readonly string[];
  readonly freeform: null | string;
  readonly key: string;
  readonly modes: readonly ReviewMode[];
  readonly values: readonly string[];
}

const Derived = { kind: ReviewArgumentDefaultKind.Derived } as const;
const NoDefault = { kind: ReviewArgumentDefaultKind.None } as const;
const Off = { kind: ReviewArgumentDefaultKind.Value, value: 'off' } as const;

/**
 * Defines every argument a review invocation takes.
 */
export const ReviewArguments = Object.freeze([
  {
    arity: ReviewArgumentArity.One,
    default: { kind: ReviewArgumentDefaultKind.Required },
    flags: ['<target>'],
    freeform: 'pull request',
    key: 'target',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Derived,
    flags: ['--self', '--peer'],
    freeform: null,
    key: 'mode',
    modes: ReviewModes,
    values: ReviewModes,
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Derived,
    flags: ['--post'],
    freeform: null,
    key: 'post',
    modes: ReviewModes,
    values: ReviewPosts,
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Derived,
    flags: ['--event'],
    freeform: null,
    key: 'event',
    modes: ReviewModes,
    values: ReviewEventFlags,
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Derived,
    flags: ['--claim', '--no-claim'],
    freeform: null,
    key: 'claim',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Repeatable,
    default: NoDefault,
    flags: ['--look-at'],
    freeform: 'reference or concept',
    key: 'lookAt',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: NoDefault,
    flags: ['--include'],
    freeform: 'classification codes',
    key: 'include',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Derived,
    flags: ['--exclude'],
    freeform: 'classification codes',
    key: 'exclude',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: NoDefault,
    flags: ['--preset'],
    freeform: 'preset names',
    key: 'preset',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Off,
    flags: ['--refute', '--no-refute'],
    freeform: null,
    key: 'refute',
    modes: ReviewModes,
    values: [RefuteAllValue],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: NoDefault,
    flags: ['--floor'],
    freeform: null,
    key: 'floor',
    modes: ReviewModes,
    values: FeedbackSeverities.toReversed(),
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: { kind: ReviewArgumentDefaultKind.Value, value: ReviewSettingDefaults.lenses },
    flags: ['--lenses'],
    freeform: null,
    key: 'lenses',
    modes: ReviewModes,
    values: ReviewLensModes,
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: {
      kind: ReviewArgumentDefaultKind.Value,
      value: ReviewSettingDefaults.codeReviewLevel,
    },
    flags: ['--code-review'],
    freeform: 'skill name',
    key: 'codeReview',
    modes: ReviewModes,
    values: [...AgentEfforts, ...CodeReviewKeywords],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: NoDefault,
    flags: ['--only'],
    freeform: null,
    key: 'only',
    modes: ReviewModes,
    values: ReviewOnlyParts,
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Derived,
    flags: ['--model'],
    freeform: null,
    key: 'model',
    modes: ReviewModes,
    values: AgentModels,
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Derived,
    flags: ['--effort'],
    freeform: null,
    key: 'effort',
    modes: ReviewModes,
    values: AgentEfforts,
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Off,
    flags: ['--full'],
    freeform: null,
    key: 'full',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Off,
    flags: ['--re-review'],
    freeform: null,
    key: 'reReview',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Off,
    flags: ['--despite-conflicts'],
    freeform: null,
    key: 'despiteConflicts',
    modes: ReviewModes,
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Off,
    flags: ['--no-address'],
    freeform: null,
    key: 'noAddress',
    modes: [ReviewMode.Self],
    values: [],
  },
  {
    arity: ReviewArgumentArity.Optional,
    default: Derived,
    flags: ['--verify', '--no-verify'],
    freeform: null,
    key: 'verify',
    modes: [ReviewMode.Self],
    values: [],
  },
] as const satisfies readonly ReviewArgumentSpec[]);

/**
 * Defines one entry of {@link ReviewArguments}.
 */
export type ReviewArgument = (typeof ReviewArguments)[number];

/**
 * Defines the key that names a review argument.
 */
export type ReviewArgumentKey = ReviewArgument['key'];
