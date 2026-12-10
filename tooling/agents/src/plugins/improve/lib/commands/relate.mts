import type { HelpRow } from '../cli/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  positional,
  refuse,
  save,
  succeed,
  usableObservation,
} from '../cli/command.mts';
import { formatTimestamp } from '../ledger/ledger.mts';

export const help: HelpRow[] = [
  {
    prints: 'The pair',
    section: 'Observations',
    usage: 'relate <a> <b>',
    writes: "Adds each to the other's `related`; `updated` on each it changed",
  },
];

export const run = defineCommand({
  run: (args, io) => {
    noExtraPositionals(args, 2);
    const { ledger, root } = open(io);
    const first = usableObservation(ledger, positional(args, 0, 'the first observation id'));
    const second = usableObservation(ledger, positional(args, 1, 'the second observation id'));
    if (first === second) {
      refuse('an observation cannot be related to itself');
    }
    const stamp = formatTimestamp(io.now());
    for (const [entry, other] of [
      [first, second],
      [second, first],
    ] as const) {
      if (entry.document.related.includes(other.document.id)) {
        continue;
      }
      save(root, {
        document: {
          ...entry.document,
          related: [...entry.document.related, other.document.id],
          updated: stamp,
        },
        file: entry.file,
        kind: 'observation',
      });
    }
    return succeed(`related ${first.document.id} and ${second.document.id}`, {
      pair: [first.document.id, second.document.id],
    });
  },
});
