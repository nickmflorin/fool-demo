import type { PullRequestStatus } from './status.mts';
import type { WatchEndOptions } from './types.mts';

import { WatchEndWord } from './constants.mts';

export class WatchedPullRequests {
  private readonly statuses: readonly PullRequestStatus[];

  private constructor(statuses: readonly PullRequestStatus[]) {
    this.statuses = statuses;
  }

  public static of(statuses: readonly PullRequestStatus[]): WatchedPullRequests {
    return new WatchedPullRequests(statuses);
  }

  public endLine({ expected, until }: WatchEndOptions): null | string {
    if (
      this.statuses.length < expected ||
      !this.statuses.every(status => status.hasReached(until))
    ) {
      return null;
    }
    const verdicts = this.statuses.map(status => `#${status.number}=${status.verdict}`).join(', ');
    return `all watched pull requests ${WatchEndWord[until]}: ${verdicts}`;
  }
}
