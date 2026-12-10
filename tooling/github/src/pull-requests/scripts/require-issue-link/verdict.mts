/**
 * Defines the label that exempts a pull request.
 *
 * The escape hatch is a label rather than a word in the body because a label is queryable: every
 * pull request that bypassed the gate can be listed later, which is what policy review reads.
 */
export const ExemptLabel = 'no-issue';

/**
 * Defines the conventional-commit types whose work can reach the balance sheet.
 *
 * The set is kept in step with the capitalization policy's table. The types `fix` and `test` are in
 * it because debugging and testing before the in-service date are capitalizable, and that date
 * rather than this gate is what later strips them.
 */
export const CapitalizableTypes: ReadonlySet<string> = new Set(['feat', 'fix', 'perf', 'test']);

const TitleType = /^\s*([a-z]+)(?:\([^)]*\))?!?:/;

const Policy = 'docs/business/finance/software-capitalization.md';

/**
 * Describes a milestone as GitHub's GraphQL API returns it.
 */
export interface Milestone {
  readonly number: number;
  readonly title: string;
}

/**
 * Describes an issue the pull request closes, as GitHub's `closingIssuesReferences` names it.
 */
export interface ClosingIssue {
  /**
   * The milestone the issue is assigned to, or null when it has none.
   */
  readonly milestone: Milestone | null;
  readonly number: number;
}

export interface PullRequestLinks {
  /**
   * The issues GitHub itself considers closed by the pull request, which a bare issue number in the
   * body does not create.
   */
  readonly closingIssues?: readonly ClosingIssue[];
  readonly labels?: readonly string[];
  readonly title?: null | string;
}

/**
 * Defines the gate's decision, with a code the spec pins behavior on without matching prose.
 */
export type Verdict =
  | {
      readonly code: 'exempt-label' | 'exempt-type' | 'ok';
      readonly message: string;
      readonly ok: true;
    }
  | {
      readonly code: 'no-issue' | 'no-milestone' | 'no-type';
      readonly message: string;
      readonly ok: false;
    };

/**
 * Parses the conventional-commit type out of a title, or null when it carries none.
 */
export const commitType = (title: null | string | undefined): null | string =>
  TitleType.exec(title ?? '')?.at(1) ?? null;

/**
 * Decides one pull request.
 *
 * The label is read before the type, so it rescues an untyped title as well. An untyped title fails
 * rather than passing as not capitalizable, because the type is an input to a financial
 * classification and exempting its absence would make the gate opt-out by omission.
 */
export const evaluate = ({
  closingIssues = [],
  labels = [],
  title = '',
}: PullRequestLinks = {}): Verdict => {
  if (labels.includes(ExemptLabel)) {
    return {
      code: 'exempt-label',
      message:
        `Exempt: labelled \`${ExemptLabel}\`. This bypass is queryable, and periodic review of ` +
        'what used it is part of the policy.',
      ok: true,
    };
  }

  const type = commitType(title);
  if (type === null) {
    return {
      code: 'no-type',
      message:
        "This pull request's title carries no conventional-commit type, so its work cannot be " +
        'classified as capitalizable or not.\nRetitle it as `type(scope): summary` -- for ' +
        `example \`feat(api): add the thing\`.\nSee ${Policy}.`,
      ok: false,
    };
  }

  if (!CapitalizableTypes.has(type)) {
    return {
      code: 'exempt-type',
      message:
        `Exempt: \`${type}\` work is expensed whatever project it belongs to, so a link would ` +
        'change no number.',
      ok: true,
    };
  }

  if (closingIssues.length === 0) {
    return {
      code: 'no-issue',
      message:
        `\`${type}\` work can be capitalized, so it has to reach a project -- and this pull ` +
        'request closes no issue.\nAdd a closing keyword to the description: `Closes #<issue>`. ' +
        `A bare \`#<issue>\` mention does not create the link this reads.\nIf the work genuinely ` +
        `belongs to no issue, apply the \`${ExemptLabel}\` label.\nSee ${Policy}.`,
      ok: false,
    };
  }

  const milestoned = closingIssues.flatMap(issue =>
    issue.milestone === null ? [] : [`#${issue.number} -> ${issue.milestone.title}`],
  );
  if (milestoned.length === 0) {
    const listed = closingIssues.map(issue => `#${issue.number}`).join(', ');
    return {
      code: 'no-milestone',
      message:
        `This pull request closes ${listed}, but no closing issue carries a milestone -- and the ` +
        'milestone is the capitalizable project.\nAssign the issue to the milestone the work ' +
        `belongs to.\nIf it belongs to no project, apply the \`${ExemptLabel}\` label.\nSee ` +
        `${Policy}.`,
      ok: false,
    };
  }
  return { code: 'ok', message: `Attributable: ${milestoned.join(', ')}.`, ok: true };
};
