import type { HelpRow } from '../cli/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  positional,
  save,
  succeed,
  usableObservation,
} from '../cli/command.mts';
import { appendNote, deriveStatus, formatTimestamp } from '../ledger/ledger.mts';

export const help: HelpRow[] = [
  {
    prints: 'The derived status',
    section: 'Observations',
    usage: 'reopen <id>',
    writes:
      'Removes `resolution` and a `disposition` of kind `suppress`; appends a note line saying ' +
      'so. Changes nothing when neither is present',
  },
];

export const run = defineCommand({
  run: (args, io) => {
    noExtraPositionals(args, 1);
    const { ledger, root } = open(io);
    const entry = usableObservation(ledger, positional(args, 0, 'an observation id'));
    const now = io.now();
    const document = structuredClone(entry.document);
    const removed: string[] = [];
    if (document.resolution) {
      removed.push(`the ${document.resolution.kind} resolution`);
      delete document.resolution;
    }
    if (document.disposition?.kind === 'suppress') {
      removed.push('the suppress disposition');
      delete document.disposition;
    }
    if (removed.length > 0) {
      appendNote(document, {
        body: null,
        line: `Reopened: removed ${removed.join(' and ')}.`,
        now,
      });
      document.updated = formatTimestamp(now);
      save(root, { document, file: entry.file, kind: 'observation' });
    }
    const status = deriveStatus(document, now);
    return succeed(status, { id: document.id, removed, status });
  },
});
