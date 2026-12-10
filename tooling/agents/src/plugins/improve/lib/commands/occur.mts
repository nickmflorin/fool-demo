import type { HelpRow } from '../cli/types.mts';

import {
  defineCommand,
  jsonOption,
  noExtraPositionals,
  open,
  requiredOption,
  save,
  sessionOption,
  stringOption,
  succeed,
  usableObservation,
} from '../cli/command.mts';
import {
  foldDetails,
  formatTimestamp,
  historyEntry,
  recordOccurrence,
  sightingInWindow,
  sightingWindowOf,
} from '../ledger/ledger.mts';
import { unrecordedSightingMessage } from '../session/session.mts';

export const help: HelpRow[] = [
  {
    prints:
      'The entry index and whether it collapsed, or `not recorded: <id> was seen in this ' +
      'session ...` when the same session saw it inside the sighting window',
    section: 'Observations',
    usage: 'occur --id <slug> --session <id> [--details <json>] [--pr <n>]',
    writes:
      "Appends a history entry, or increments the last entry's `count` " +
      'and `lastSeen` when its `details` are equal after ' +
      'canonicalization (sorted keys); `updated`. A repeat from the same session inside ' +
      '`sightingWindowMinutes` of its latest sighting is not recorded: its `--details` are ' +
      'merged into that sighting (`updated` only when they change it), `count` and `lastSeen` ' +
      'stay, and the data carries `recorded: false` and `folded`',
  },
];

export const run = defineCommand({
  options: ['id', 'session', 'details', 'pr'],
  run: (args, io) => {
    noExtraPositionals(args, 0);
    const { git, ledger, root } = open(io);
    const entry = usableObservation(ledger, requiredOption(args, 'id'));
    const session = sessionOption(args);
    const details = jsonOption(args, 'details', 'object') ?? {};
    const now = io.now();
    const document = structuredClone(entry.document);
    const minutes = sightingWindowOf(ledger);
    const recent = sightingInWindow(document, { minutes, now, session });
    if (recent !== null) {
      const folded = foldDetails(recent, details);
      if (folded) {
        document.updated = formatTimestamp(now);
        save(root, { document, file: entry.file, kind: 'observation' });
      }
      return succeed(
        unrecordedSightingMessage({
          folded,
          id: document.id,
          minutes,
          now,
          stamp: recent.lastSeen,
        }),
        {
          collapsed: false,
          count: recent.count,
          folded,
          id: document.id,
          index: document.history.indexOf(recent),
          recorded: false,
        },
      );
    }
    const sighting = historyEntry({
      branch: git.currentBranchIn(io.cwd),
      details,
      mainCommit: git.mainCommit(),
      now,
      pr: stringOption(args, 'pr'),
      session,
    });
    const { collapsed, index } = recordOccurrence(document, sighting);
    document.updated = formatTimestamp(now);
    save(root, { document, file: entry.file, kind: 'observation' });
    const count = document.history.at(index)?.count;
    return succeed(
      collapsed
        ? `collapsed into history[${index}] (count ${count})`
        : `appended history[${index}]`,
      { collapsed, count, id: document.id, index, recorded: true },
    );
  },
});
