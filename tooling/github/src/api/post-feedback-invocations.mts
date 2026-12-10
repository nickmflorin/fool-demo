import type { ShellRun } from '@tooling/lib/shell';
import { commandNameOf, ShellCommand } from '@tooling/lib/shell';
import { PostFeedbackValueFlag } from '@tooling/monorepo/config/pull-requests/post-feedback-route';
import type { NumberedPullRequest } from '@tooling/monorepo/model/github/tool-calls';

import {
  CheckoutRepositorySegments,
  HelpFlags,
  PostFeedbackRepositoryValue,
  PostFeedbackRoutePrefixes,
  PostFeedbackValueFlagNames,
} from './constants.mts';
import { flagArgumentsOf } from './gh-pull-request-invocations.mts';
import { NamedPullRequestSchema } from './schemas.mts';

interface PostFeedbackTargetsOptions {
  readonly cwd: string;
}

const targetsOfRun = ({ truncated, words }: ShellRun): readonly NumberedPullRequest[] => {
  if (truncated || !words.slice(0, 1).some(word => commandNameOf(word) === 'yarn')) {
    return [];
  }
  const prefix = PostFeedbackRoutePrefixes.find(candidate =>
    candidate.every((word, index) => words.at(index + 1) === word),
  );
  if (prefix === undefined) {
    return [];
  }
  const { flags } = flagArgumentsOf(words.slice(prefix.length + 1), PostFeedbackValueFlagNames);
  if (HelpFlags.some(flag => flags.has(flag))) {
    return [];
  }
  const repository = flags.get(PostFeedbackValueFlag.Repository);
  const target = NamedPullRequestSchema.safeParse({
    ...(repository === undefined
      ? CheckoutRepositorySegments
      : PostFeedbackRepositoryValue.exec(repository ?? '')?.groups),
    number: flags.get(PostFeedbackValueFlag.PullRequest),
  });
  return target.success ? [target.data] : [];
};

/**
 * Reads the pull requests the `pr-feedback` script's calls in a shell command post to, one target
 * per call that names a pull request, with the `{owner}` and `{repo}` placeholders standing where
 * a call names no repository.
 */
export const postFeedbackTargetsIn = (
  command: string,
  { cwd }: PostFeedbackTargetsOptions,
): readonly NumberedPullRequest[] =>
  ShellCommand.parse(command).runs({ cwd }).flatMap(targetsOfRun);
