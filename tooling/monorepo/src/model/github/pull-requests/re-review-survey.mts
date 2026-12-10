import type { Result } from '@tooling/lib/errors';

import type { ReadReReviewSurveyOptions, ReReviewSurveyError } from './types.mts';
import type { ReReviewStandingDocument, ReReviewThread } from '../reviews/re-review/index.mts';

import { Lazy } from '../../base/lazy.mts';
import { ReReviewQueue, ReReviewStanding } from '../reviews/re-review/index.mts';

import { ReReviewTableHeader } from './constants.mts';
import { ReReviewReadError } from './errors.mts';
import { OpenPullRequests } from './open-pull-requests.mts';
import { shortShaOf } from './short-sha.mts';

/**
 * Owns the re-review standing of each open pull request the signed-in viewer has reviewed, with the
 * subjects of the commits pushed since that review.
 */
export class ReReviewSurvey {
  readonly #standings: readonly ReReviewStanding[];
  readonly #queue = new Lazy((): ReReviewQueue => ReReviewQueue.of(this.#standings));

  private constructor(standings: readonly ReReviewStanding[]) {
    this.#standings = standings;
  }

  /**
   * The re-review queue's document, as indented JSON.
   */
  public get documentJson(): string {
    return JSON.stringify(this.#queue.value.document, null, 2);
  }

  /**
   * The survey as text: a table of the queued pull requests, the queue's lines and the threads the
   * author has answered.
   */
  public get report(): string {
    const { entries, lines } = this.#queue.value;
    const threads = entries.flatMap(entry => this.#answeredThreadLinesOf(entry));
    return [
      ...(entries.length === 0
        ? []
        : [[...ReReviewTableHeader, ...entries.map(entry => this.#rowOf(entry))].join('\n')]),
      ...(lines.length === 0 ? [] : [lines.join('\n')]),
      ...(threads.length === 0 ? [] : [['Answered threads:', ...threads].join('\n')]),
    ].join('\n\n');
  }

  private static cellOf(text: string): string {
    return text.replaceAll('|', '\\|').replaceAll('\n', ' ');
  }

  private static indentedOf(label: string, text: string): string[] {
    return [`  ${label}:`, ...text.split('\n').map(line => `    ${line}`)];
  }

  #answeredThreadLinesOf(entry: ReReviewStandingDocument): readonly string[] {
    return entry.threads.flatMap(thread =>
      thread.isAnswered
        ? [
            `#${String(entry.number)} ${this.#locationOf(thread)}`,
            ...ReReviewSurvey.indentedOf('asked', thread.openingText),
            ...(thread.latestAuthorReply === null
              ? ['  resolved with no reply']
              : ReReviewSurvey.indentedOf('replied', thread.latestAuthorReply)),
          ]
        : [],
    );
  }

  #commitsCellOf(entry: ReReviewStandingDocument): string {
    if (entry.isRewritten) {
      return 'rewritten';
    }
    const subjects = this.#standings
      .filter(({ number }) => number === entry.number)
      .flatMap(({ commitHeadlines }) => commitHeadlines);
    return subjects.length === 0
      ? String(entry.commitsSince)
      : `${String(entry.commitsSince)}: ${subjects.join('; ')}`;
  }

  #locationOf({ line, path }: ReReviewThread): string {
    if (path === null) {
      return 'no file';
    }
    return line === null ? path : `${path}:${String(line)}`;
  }

  #rowOf(entry: ReReviewStandingDocument): string {
    return `| ${[
      `#${String(entry.number)} ${entry.title}`,
      entry.author,
      entry.isDraft ? 'yes' : 'no',
      entry.isReviewedHead ? 'head' : shortShaOf(entry.reviewedCommit),
      this.#commitsCellOf(entry),
      `${String(entry.answeredThreads)}/${String(entry.totalThreads)}`,
    ]
      .map(cell => ReReviewSurvey.cellOf(cell))
      .join(' | ')} |`;
  }

  public static of(standings: readonly ReReviewStanding[]): ReReviewSurvey {
    return new ReReviewSurvey(standings);
  }

  /**
   * Reads the survey of the open pull requests the signed-in viewer has reviewed, an author's where
   * one is given, failing on the first pull request that cannot be read.
   */
  public static read({
    author,
    client,
    owner,
    repo,
  }: ReadReReviewSurveyOptions): Result<ReReviewSurvey, ReReviewSurveyError> {
    const viewer = client.getSignedInLogin();
    if (viewer === null) {
      return {
        error: new ReReviewReadError({
          detail: 'the signed-in GitHub login could not be read.',
          pullRequest: null,
        }),
      };
    }
    const reviewed = OpenPullRequests.readReviewedBy({ author, client, reviewer: viewer });
    if (reviewed.error !== undefined) {
      return reviewed;
    }
    const standings: ReReviewStanding[] = [];
    for (const { number, title } of reviewed.data.members) {
      const standing = ReReviewStanding.read({ github: client, number, owner, repo, title });
      if (standing.error !== undefined) {
        return {
          error: new ReReviewReadError({
            cause: standing.error,
            detail: standing.error.message,
            pullRequest: number,
          }),
        };
      }
      standings.push(standing.data);
    }
    return { data: ReReviewSurvey.of(standings) };
  }
}
