import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import {
  PullRequestAuthorKind,
  PullRequestStreamSurvey,
  StreamSessionsReport,
} from '@tooling/monorepo/model';

import type { StreamSessionsEnvironment } from './types.mts';

import { parseStreamSessionsArguments } from './arguments.mts';

/**
 * Reports, for each of the author's stacked open pull requests, how far it is behind its base and
 * the sessions found working on its stream, whether or not that stream is behind.
 *
 * Where the agents list held entries that were not sessions, the run writes one line to stderr
 * saying so, because a skipped entry may be a holder, and a table that reads `none` is then not to
 * be trusted blindly.
 *
 * @returns {number} `0` on success, `2` for invalid arguments, and `1` for any other failure.
 */
export const main = (
  argv: readonly string[],
  root: string,
  { client, git, home, now, readLiveSessions, repository }: StreamSessionsEnvironment,
): number => {
  const { data, error } = parseStreamSessionsArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const { data: surveyed, error: surveyError } = PullRequestStreamSurvey.of({
    checkoutRoot: root,
    client,
    git,
    home,
    now,
    readLiveSessions,
    repository,
    warn: line => stdout.error(line),
  }).run({
    authors:
      data.author === undefined
        ? { kind: PullRequestAuthorKind.SignedIn }
        : { kind: PullRequestAuthorKind.Named, login: data.author },
    filters: {
      base: data.base,
      drafts: data.drafts,
      exclude: data.exclude,
      numbers: data.numbers,
    },
    liveSessionIds: data.live,
    projectsDirectory: data.projects,
    selfSessionId: data.session,
  });
  if (surveyError !== undefined) {
    stdout.error(surveyError.message);
    return 1;
  }
  const rows = surveyed.stacks.statusesOf({
    behindOf: member => git.getCommitsBehind({ base: member.baseRef, head: member.headRef }),
    outcomeOf: stream => surveyed.holderOf(stream),
    worktreeByBranch: surveyed.worktreeByBranch,
  });
  const report = StreamSessionsReport.of(rows);
  stdout.write(data.json ? report.json : report.table);
  return 0;
};
