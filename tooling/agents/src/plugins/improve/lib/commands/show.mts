import type { HelpRow } from '../cli/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  positional,
  usableObservation,
  withSkipped,
} from '../cli/command.mts';
import { deriveStatus } from '../ledger/ledger.mts';

export const help: HelpRow[] = [
  {
    prints: 'The whole file, unchanged; under `--json`, also its derived status',
    section: 'Observations',
    usage: 'show <id>',
    writes: 'Nothing',
  },
];

export const run = defineCommand({
  run: (args, io) => {
    noExtraPositionals(args, 1);
    const { ledger } = open(io);
    const entry = usableObservation(ledger, positional(args, 0, 'an observation id'));
    return withSkipped(ledger, entry.text.replace(/\n$/, ''), {
      observation: entry.document,
      path: entry.file,
      status: deriveStatus(entry.document, io.now()),
    });
  },
});
