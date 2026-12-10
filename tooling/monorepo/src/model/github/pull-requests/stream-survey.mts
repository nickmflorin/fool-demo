import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type {
  PullRequestAuthorSelection,
  PullRequestStreamSurveyError,
  PullRequestStreamSurveyOptions,
  PullRequestStreamSurveyRunOptions,
} from './types.mts';

import { LiveSessions } from '../../claude/index.mts';

import { PullRequestAuthorKind, PullRequestStreamDefaultTarget } from './constants.mts';
import { OpenPullRequestsError, OriginFetchError } from './errors.mts';
import { OpenPullRequests } from './open-pull-requests.mts';
import { PullRequestStacks } from './stacks.mts';
import { SurveyedPullRequestStreams } from './surveyed-streams.mts';

/**
 * Coordinates a survey of the streams of open pull requests, from the listing of the pull requests
 * to the sessions that may hold each stream.
 */
export class PullRequestStreamSurvey {
  readonly #options: PullRequestStreamSurveyOptions;

  private constructor(options: PullRequestStreamSurveyOptions) {
    this.#options = options;
  }

  #listingOf(authors: PullRequestAuthorSelection): Result<OpenPullRequests, OpenPullRequestsError> {
    switch (authors.kind) {
      case PullRequestAuthorKind.Any:
        return OpenPullRequests.readAll({ client: this.#options.client });
      case PullRequestAuthorKind.Named:
        return authors.login === ''
          ? { error: new OpenPullRequestsError({ detail: 'the author login is empty' }) }
          : OpenPullRequests.read({ author: authors.login, client: this.#options.client });
      case PullRequestAuthorKind.SignedIn:
        return this.#signedInListing();
    }
  }

  #signedInListing(): Result<OpenPullRequests, OpenPullRequestsError> {
    const login = this.#options.client.getSignedInLogin();
    if (login === null || login === '') {
      return {
        error: new OpenPullRequestsError({ detail: 'could not read the signed-in user with gh' }),
      };
    }
    return OpenPullRequests.read({ author: login, client: this.#options.client });
  }

  /**
   * Prepares a survey over the checkout, the clients and the clock the options name, reading
   * nothing until {@link PullRequestStreamSurvey.run} is called.
   */
  public static of(options: PullRequestStreamSurveyOptions): PullRequestStreamSurvey {
    return new PullRequestStreamSurvey(options);
  }

  /**
   * Surveys the streams of the open pull requests the options select, and fails where the live
   * sessions cannot be read, the fetch from origin fails, the listing cannot be read or the stacks
   * form a cycle.
   *
   * An unreadable list of live sessions ends the run, because the Claude Code CLI can change the
   * output of `claude agents --json` in any release, and a list that could not be read must never
   * pass for one in which no session holds a stream.
   */
  public run({
    authors,
    filters,
    liveSessionIds,
    projectsDirectory,
    selfSessionId,
  }: PullRequestStreamSurveyRunOptions): Result<
    SurveyedPullRequestStreams,
    PullRequestStreamSurveyError
  > {
    const live =
      liveSessionIds.length === 0
        ? this.#options.readLiveSessions(this.#options.home)
        : { data: LiveSessions.of(liveSessionIds.map(id => ({ name: id, sessionId: id }))) };
    if (live.error !== undefined) {
      return { error: live.error };
    }
    if (live.data.skippedEntriesNotice !== null) {
      this.#options.warn(live.data.skippedEntriesNotice);
    }
    if (!this.#options.git.fetchOrigin()) {
      return { error: new OriginFetchError({}) };
    }
    const listing = this.#listingOf(authors);
    if (listing.error !== undefined) {
      return { error: listing.error };
    }
    const stacks = PullRequestStacks.of(listing.data.select(filters), {
      targets: [PullRequestStreamDefaultTarget, ...this.#options.git.getIntegrationBranches()],
    });
    if (stacks.error !== undefined) {
      return { error: stacks.error };
    }
    return {
      data: SurveyedPullRequestStreams.of({
        checkoutRoot: this.#options.checkoutRoot,
        git: this.#options.git,
        listing: listing.data,
        live: live.data,
        now: this.#options.now,
        projectsDirectory: projectsDirectory ?? join(this.#options.home, '.claude', 'projects'),
        repository: this.#options.repository,
        selfSessionId,
        stacks: stacks.data,
      }),
    };
  }
}
