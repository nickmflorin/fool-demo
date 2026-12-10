import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { PullRequestStreamSurvey, StreamMemberRole } from '@tooling/monorepo/model';

import type { StreamReport, StreamsEnvironment } from './types.mts';

import { parseStreamsArguments } from './arguments.mts';
import { renderStreamsJson, renderStreamsTable } from './report.mts';

/**
 * Runs the streams command, printing the report of every stream the arguments select that holds
 * work for the operation, and returns the exit status.
 *
 * Each stream's report carries one outcome for the stream, and the name of the session that owns
 * each pull request.
 *
 * Where the arguments name pull request numbers, the base and draft filters judge only the named
 * pull requests.
 */
export const main = (
  argv: readonly string[],
  root: string,
  { client, git, home, now, readLiveSessions, repository }: StreamsEnvironment,
): number => {
  const { data, error } = parseStreamsArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const filters = { base: data.base, drafts: data.drafts };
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
    authors: data.authors,
    filters: data.numbers.length === 0 ? filters : {},
    liveSessionIds: data.live,
    projectsDirectory: data.projects,
    selfSessionId: data.session,
  });
  if (surveyError !== undefined) {
    stdout.error(surveyError.message);
    return 1;
  }
  const matching = new Set(surveyed.listing.select({ ...filters, numbers: data.numbers }).numbers);
  const excluded = new Set(data.exclude);
  const selected =
    data.numbers.length === 0
      ? surveyed.stacks.streams
      : surveyed.stacks.streams.filter(stream =>
          stream.numbers.some(number => matching.has(number)),
        );
  const reported = new Set(selected.flatMap(stream => stream.numbers));
  const unreported = data.numbers.filter(
    number => !excluded.has(number) && !(matching.has(number) && reported.has(number)),
  );
  if (unreported.length > 0) {
    const listed = new Set(surveyed.listing.numbers);
    const notOpen = unreported.filter(number => !listed.has(number));
    const filteredOut = unreported.filter(number => listed.has(number));
    if (notOpen.length > 0) {
      stdout.error(`no open pull request has the number ${notOpen.join(', ')}`);
    }
    if (filteredOut.length > 0) {
      stdout.error(`the filters leave out the open pull request ${filteredOut.join(', ')}`);
    }
    return 1;
  }
  const streams = selected.flatMap((stream): StreamReport[] => {
    const kept = stream
      .membersFor({ named: matching, operation: data.operation })
      .filter(({ pullRequest }) => !excluded.has(pullRequest.number));
    if (!kept.some(member => member.role === StreamMemberRole.Work)) {
      return [];
    }
    const holders = surveyed.holdersOf(kept);
    return [
      {
        base: stream.base,
        bottom: stream.bottom,
        outcome: holders.outcome,
        pullRequests: holders.members.map(({ member: { pullRequest, role }, outcome }) => ({
          author: pullRequest.authorLogin,
          behind: git.getCommitsBehind({ base: pullRequest.baseRef, head: pullRequest.headRef }),
          branch: pullRequest.headRef,
          draft: pullRequest.isDraft,
          headSha: pullRequest.headSha,
          number: pullRequest.number,
          owner: outcome.ownerName,
          role,
          title: pullRequest.title,
          worktree: surveyed.worktreeByBranch.get(pullRequest.headRef) ?? null,
        })),
      },
    ];
  });
  stdout.write(data.json ? renderStreamsJson(streams) : renderStreamsTable(streams));
  return 0;
};
