import type { CiFailure, RunEvent } from '../events.ts';

import { isCiCheck } from './ci-check.ts';

interface Moment {
  index: number;
  pr: number;
  reason: string;
}

/**
 * Returns a failure as a viewer reads it, and nothing for a step that only reports that others
 * failed.
 */
const failureNames = (failure: CiFailure): string[] => {
  switch (failure.kind) {
    case 'error':
      return [];
    case 'forced':
      return [failure.message];
    case 'format':
    case 'lint':
    case 'spelling':
    case 'type':
      return [`${failure.kind} in ${failure.file}`];
    case 'test':
      return [failure.name];
  }
};

/**
 * Returns the first review an author posted on their own pull request, or the first of any kind
 * where no author did.
 */
const reviewMoment = (events: readonly RunEvent[]): Moment | undefined => {
  const authors = new Map(
    events.flatMap(event =>
      event.kind === 'pr.state' ? [[event.pullRequest, event.author] as const] : [],
    ),
  );
  const reviews = events.flatMap((event, index) =>
    event.kind === 'review.posted'
      ? [
          {
            index,
            isOwn: authors.get(event.pullRequest) === event.reviewer,
            pr: event.pullRequest,
            reason: `review posted on #${event.pullRequest}`,
          },
        ]
      : [],
  );
  return reviews.find(({ isOwn }) => isOwn) ?? reviews.at(0);
};

/**
 * Returns the first CI run that failed. A live run reads CI off GitHub, which says that the checks
 * of a pull request failed and not why.
 */
const failureMoment = (events: readonly RunEvent[]): Moment | undefined =>
  [
    // The engine tells a failure both ways, and only its run has the reasons.
    ...events.flatMap((event, index) =>
      event.kind === 'ci.run' && event.state === 'failed'
        ? [{ index, pr: event.pullRequest, runId: event.runId }]
        : [],
    ),
    ...events.flatMap((event, index) =>
      event.kind === 'check.run' &&
      isCiCheck(event) &&
      event.state === 'failed' &&
      event.pullRequest !== null
        ? [{ index, pr: event.pullRequest, runId: null }]
        : [],
    ),
  ]
    .slice(0, 1)
    .map(({ index, pr, runId }) => {
      const names = new Set(
        events.flatMap(event =>
          event.kind === 'ci.step' && event.runId === runId
            ? event.failures.flatMap(failureNames)
            : [],
        ),
      );
      const cause = names.size === 0 ? '' : `: ${[...names].join(', ')}`;
      return { index, pr, reason: `CI failed on #${pr}${cause}` };
    })
    .at(0);

/**
 * Returns the first pull request ready to merge after `from`, or the first at all where none is.
 */
const mergeMoment = (events: readonly RunEvent[], from: number): Moment | undefined => {
  const ready = events.flatMap((event, index) =>
    event.kind === 'pr.state' &&
    event.review === 'approved' &&
    event.checks === 'passing' &&
    event.conflict === '' &&
    event.unresolvedThreads === 0 &&
    !event.isDraft &&
    !event.merged
      ? [
          {
            index,
            pr: event.pullRequest,
            reason: `#${event.pullRequest} is approved and green: merge it`,
          },
        ]
      : [],
  );
  return ready.find(({ index }) => index > from) ?? ready.at(0);
};

/**
 * Returns a recorded log with a pause after each moment a film holds on: the first self-review, the
 * first failed CI run, and the first pull request ready to merge, after that failure where one
 * follows it. A log that marks its own pauses is returned as it is.
 *
 * Real agents carry on while a screen is paused, so a live run's log marks none.
 */
export const withPausePoints = (events: readonly RunEvent[]): readonly RunEvent[] => {
  if (events.some(({ kind }) => kind === 'run.paused')) {
    return events;
  }
  const failure = failureMoment(events);
  const moments = [reviewMoment(events), failure, mergeMoment(events, failure?.index ?? -1)];
  return events.flatMap((event, at): RunEvent[] => {
    const moment = moments.find(candidate => candidate?.index === at);
    return moment === undefined
      ? [event]
      : [
          event,
          {
            at: event.at,
            kind: 'run.paused',
            pr: moment.pr,
            reason: moment.reason,
            seq: event.seq,
            source: 'scenario',
          },
        ];
  });
};
