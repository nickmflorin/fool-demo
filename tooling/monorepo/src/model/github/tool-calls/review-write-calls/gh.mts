import { basename } from 'node:path';

import type {
  ReviewWriteClass,
  ReviewWriteGhCommentFlag,
} from '../../../../config/pull-requests/review-write-classes.mts';
import type { BodySource, GitHubApiRun } from '../bodies.mts';
import type { ReviewWriteCallData } from '../review-write-call.mts';
import type { PullRequestSelection } from './shared.mts';

import {
  ReviewWriteGap,
  ReviewWriteGhCommentFlags,
  ReviewWriteGhSubcommand,
  ReviewWriteGhSubcommands,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { bodyTextFrom } from '../bodies.mts';
import { isGhPullRequestCommand } from '../pull-request-calls.mts';

import {
  groupOf,
  integerOf,
  isUnresolvedVariable,
  NoTarget,
  PendingReviewTarget,
  segmentOf,
} from './shared.mts';

interface GhOption {
  readonly long: string;
  readonly short: string;
}

interface GhBody {
  readonly body: null | string;
  readonly gaps: readonly ReviewWriteGap[];
}

interface GhCallWords {
  readonly flags: readonly string[];
  readonly source: BodySource;
}

const PullRequestUrl =
  /github\.com\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/pull\/(?<number>\d+)(?:[/?#]|$)/;

const GhReviewEvents: ReadonlyMap<string, string> = new Map([
  ['--approve', 'APPROVE'],
  ['--comment', 'COMMENT'],
  ['--request-changes', 'REQUEST_CHANGES'],
  ['-a', 'APPROVE'],
  ['-c', 'COMMENT'],
  ['-r', 'REQUEST_CHANGES'],
]);

const GhBodyOption = { long: '--body', short: '-b' } as const satisfies GhOption;

const GhBodyFileOption = { long: '--body-file', short: '-F' } as const satisfies GhOption;

const GhRepoOption = { long: '--repo', short: '-R' } as const satisfies GhOption;

const isGhOptionWord = (word: string, { long, short }: GhOption): boolean =>
  word === long || word === short;

const ghAssignedValueOf = (word: string, { long }: GhOption): null | string =>
  word.startsWith(`${long}=`) ? word.slice(long.length + 1) : null;

const ghOptionValueOf = (flags: readonly string[], option: GhOption): null | string => {
  const index = flags.findIndex(word => isGhOptionWord(word, option));
  if (index !== -1) {
    return flags.at(index + 1) ?? null;
  }
  return flags.flatMap(word => ghAssignedValueOf(word, option) ?? []).at(0) ?? null;
};

const hasGhOption = (flags: readonly string[], option: GhOption): boolean =>
  flags.some(word => isGhOptionWord(word, option) || ghAssignedValueOf(word, option) !== null);

const ghBodyFileTextOf = (path: null | string, source: BodySource): null | string =>
  path === null ? null : bodyTextFrom(path, source);

const ghBodyOf = (flags: readonly string[], source: BodySource): GhBody => {
  if (!hasGhOption(flags, GhBodyFileOption)) {
    return { body: ghOptionValueOf(flags, GhBodyOption), gaps: [] };
  }
  const body = ghBodyFileTextOf(ghOptionValueOf(flags, GhBodyFileOption), source);
  return { body, gaps: body === null ? [ReviewWriteGap.Body] : [] };
};

const GhValueOptions = [GhBodyOption, GhBodyFileOption, GhRepoOption] as const;

const takesGhValue = (word: string): boolean =>
  GhValueOptions.some(option => isGhOptionWord(word, option));

const isGhOptionValueAt = (flags: readonly string[], index: number): boolean => {
  const previous = index === 0 ? undefined : flags.at(index - 1);
  return previous !== undefined && takesGhValue(previous) && !isGhOptionValueAt(flags, index - 1);
};

const ghOptionWordsOf = (flags: readonly string[]): string[] =>
  flags.filter((_word, index) => !isGhOptionValueAt(flags, index));

const ghSelectorOf = (flags: readonly string[]): string =>
  ghOptionWordsOf(flags).find(word => !word.startsWith('-')) ?? '';

const ghSelectionOf = (flags: readonly string[]): PullRequestSelection => {
  const selector = ghSelectorOf(flags);
  const url = PullRequestUrl.exec(selector);
  const repoFlag = ghOptionValueOf(flags, GhRepoOption);
  const repoParts = (repoFlag ?? '').split('/');
  const pullRequest = integerOf(selector) ?? integerOf(groupOf(url, 'number'));
  return {
    gaps: [
      ...(pullRequest === null ? [ReviewWriteGap.PullRequest] : []),
      ...(isUnresolvedVariable(repoFlag) ? [ReviewWriteGap.Repository] : []),
    ],
    numberMayBeIssue: false,
    owner: segmentOf(repoFlag === null ? groupOf(url, 'owner') : repoParts.at(-2)),
    pullRequest,
    pullRequestNodeId: null,
    repo: segmentOf(repoFlag === null ? groupOf(url, 'repo') : repoParts.at(-1)),
  };
};

const ghCallOf = (
  { flags, source }: GhCallWords,
  call: Omit<ReviewWriteCallData, 'body' | keyof PullRequestSelection>,
): ReviewWriteCallData => {
  const selection = ghSelectionOf(flags);
  const { body, gaps } = ghBodyOf(flags, source);
  return { ...selection, ...call, body, gaps: [...selection.gaps, ...gaps] };
};

const ghReviewCallOf = (words: GhCallWords): ReviewWriteCallData => {
  const [event = null] = ghOptionWordsOf(words.flags).flatMap(
    flag => GhReviewEvents.get(flag) ?? [],
  );
  return ghCallOf(words, {
    event,
    target: PendingReviewTarget,
    writeClass: ReviewWriteGhSubcommands[ReviewWriteGhSubcommand.Review],
  });
};

const isGhCommentFlag = (word: string): word is ReviewWriteGhCommentFlag =>
  Object.hasOwn(ReviewWriteGhCommentFlags, word);

const ghCommentClassOf = (flags: readonly string[]): ReviewWriteClass => {
  const commentFlag = ghOptionWordsOf(flags).find(isGhCommentFlag);
  return commentFlag === undefined
    ? ReviewWriteGhSubcommands[ReviewWriteGhSubcommand.Comment]
    : ReviewWriteGhCommentFlags[commentFlag];
};

const ghCommentCallOf = (words: GhCallWords): ReviewWriteCallData =>
  ghCallOf(words, {
    event: null,
    target: NoTarget,
    writeClass: ghCommentClassOf(words.flags),
  });

const GhPullRequestSubcommands: Readonly<
  Record<ReviewWriteGhSubcommand, (words: GhCallWords) => ReviewWriteCallData>
> = Object.freeze({
  [ReviewWriteGhSubcommand.Comment]: ghCommentCallOf,
  [ReviewWriteGhSubcommand.Review]: ghReviewCallOf,
});

const GhPullRequestSubcommandWords = new Set(Object.keys(GhPullRequestSubcommands));

const isGhPullRequestSubcommand = (word: string): word is ReviewWriteGhSubcommand =>
  Object.hasOwn(GhPullRequestSubcommands, word);

const isGhIssueComment = ([command, subject, action]: readonly string[]): boolean =>
  basename(command) === 'gh' && subject === 'issue' && action === 'comment';

/**
 * Reads the review writes of one `gh pr` command, or of one `gh issue comment` command.
 */
export class GhRunReader {
  readonly #run: GitHubApiRun;

  private constructor(run: GitHubApiRun) {
    this.#run = run;
  }

  public get calls(): ReviewWriteCallData[] {
    const subcommand = this.#run.words.at(2) ?? '';
    const words = { flags: this.#run.words.slice(3), source: this.#run };
    if (isGhIssueComment(this.#run.words)) {
      return [{ ...ghCommentCallOf(words), numberMayBeIssue: true }];
    }
    return isGhPullRequestCommand(this.#run.words, GhPullRequestSubcommandWords) &&
      isGhPullRequestSubcommand(subcommand)
      ? [GhPullRequestSubcommands[subcommand](words)]
      : [];
  }

  public static of(run: GitHubApiRun): GhRunReader {
    return new GhRunReader(run);
  }
}
