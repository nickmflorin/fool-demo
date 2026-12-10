import type { HistoryEvent, NotOnGitHubReason } from './types/index.mts';

import { HistoryKind, NotOnGitHubKind, PostMode, RoundState } from './enums.mts';

export const IsOnGitHubOfState = {
  [RoundState.Closed]: false,
  [RoundState.Forming]: false,
  [RoundState.HeldLocal]: false,
  [RoundState.Pending]: true,
  [RoundState.Submitted]: true,
  [RoundState.Superseded]: false,
} as const satisfies Record<RoundState, boolean>;

type NotOnGitHubCheck = (history: readonly HistoryEvent[]) => NotOnGitHubReason | null;

export const NotOnGitHubChecks: readonly NotOnGitHubCheck[] = [
  history => {
    const superseded = history.findLast(event => event.kind === HistoryKind.Superseded);
    return superseded === undefined
      ? null
      : { kind: NotOnGitHubKind.Superseded, laterRound: superseded.laterRound };
  },
  history => {
    const moved = history.findLast(event => event.kind === HistoryKind.HeadMoved);
    return moved === undefined
      ? null
      : { kind: NotOnGitHubKind.HeadMoved, previousHeadSha: moved.previousHeadSha };
  },
  history => {
    const withheld = history.findLast(event => event.kind === HistoryKind.Withheld);
    return withheld === undefined
      ? null
      : { kind: NotOnGitHubKind.Withheld, reason: withheld.reason };
  },
  history => {
    const started = history.find(event => event.kind === HistoryKind.RoundStarted);
    if (started === undefined || history.some(event => event.kind === HistoryKind.Published)) {
      return null;
    }
    switch (started.post) {
      case PostMode.None:
        return { kind: NotOnGitHubKind.PostModeNone };
      case PostMode.Pending:
      case PostMode.Submit:
        return null;
    }
  },
];
