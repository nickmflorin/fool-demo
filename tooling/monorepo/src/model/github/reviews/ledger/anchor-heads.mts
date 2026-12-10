import type { StoredAnchorHeads, StoredEvent, StoredItem, StoredRound } from './schemas.mts';

import { HistoryKind, ItemOrigin } from './enums.mts';

interface RecoveredHead {
  readonly headSha: string | undefined;
  readonly isProven: boolean;
}

const isAddingOf =
  (key: string) =>
  ({ items, kind }: StoredEvent): boolean =>
    kind === HistoryKind.ItemsAdded && items?.includes(key) === true;

interface AddingRound {
  readonly addingIndex: number;
  readonly round: StoredRound;
}

const hadHeadMovedBeforeAdding = (history: readonly StoredEvent[], addingIndex: number): boolean =>
  history.slice(0, addingIndex).some(({ kind }) => kind === HistoryKind.HeadMoved);

const addingRoundOf = (rounds: readonly StoredRound[], key: string): AddingRound | undefined =>
  rounds
    .map(round => ({ addingIndex: round.history.findIndex(isAddingOf(key)), round }))
    .find(({ addingIndex }) => addingIndex !== -1);

const wasRebasedWhileHolding = (rounds: readonly StoredRound[], item: StoredItem): boolean =>
  rounds.some(
    ({ history, id }) =>
      (id === item.round || history.some(({ items }) => items?.includes(item.key) === true)) &&
      history.some(({ kind }) => kind === HistoryKind.Rebased),
  );

const recoveredHeadOf = (rounds: readonly StoredRound[], item: StoredItem): RecoveredHead => {
  const adding = addingRoundOf(rounds, item.key);
  const round = adding?.round ?? rounds.find(({ id }) => id === item.round);
  return {
    headSha: round?.reviewedHeadSha,
    isProven:
      item.origin !== ItemOrigin.Human &&
      !wasRebasedWhileHolding(rounds, item) &&
      (adding === undefined || !hadHeadMovedBeforeAdding(adding.round.history, adding.addingIndex)),
  };
};

const withAnchorHead = (rounds: readonly StoredRound[], item: StoredItem): StoredItem => {
  if (item.anchor === null || item.anchor.headSha !== undefined) {
    return item;
  }
  const { headSha, isProven } = recoveredHeadOf(rounds, item);
  return {
    ...item,
    anchor: { ...item.anchor, headSha, outdated: isProven ? item.anchor.outdated : true },
  };
};

/**
 * Gives each pending anchor that a ledger stored below the current schema version without its head
 * the commit it was taken at, and marks the anchor outdated where the ledger cannot prove that
 * commit.
 */
export const withAnchorHeads = (stored: StoredAnchorHeads): StoredAnchorHeads => ({
  ...stored,
  pending: stored.pending.map(item => withAnchorHead(stored.rounds, item)),
});
