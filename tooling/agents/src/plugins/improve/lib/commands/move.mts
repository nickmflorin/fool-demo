import type { HelpRow } from '../cli/types.mts';
import type { Candidate } from '../schema/types.mts';

import {
  defineCommand,
  moveDocument,
  noExtraPositionals,
  open,
  positional,
  refuse,
  requiredOption,
  save,
  succeed,
  usableArea,
  usableObservation,
} from '../cli/command.mts';
import { formatTimestamp } from '../ledger/ledger.mts';
import { observationPath } from '../ledger/paths.mts';

export const help: HelpRow[] = [
  {
    prints: 'The new path',
    section: 'Observations',
    usage: 'move <id> --focus <id>',
    writes:
      'Moves the file, rewrites `focus`; `updated`; and repoints the `focus` ' +
      'of every session candidate naming the observation',
  },
];

export const run = defineCommand({
  options: ['focus'],
  run: (args, io) => {
    noExtraPositionals(args, 1);
    const { ledger, root } = open(io);
    const entry = usableObservation(ledger, positional(args, 0, 'an observation id'));
    const area = usableArea(ledger, requiredOption(args, 'focus'));
    if (entry.context.dir === area.id) {
      refuse(`${entry.document.id} is already in ${area.id}`);
    }
    const target = observationPath(root, area.id, entry.document.id);
    moveDocument(root, {
      document: {
        ...entry.document,
        focus: area.id,
        updated: formatTimestamp(io.now()),
      },
      from: entry.file,
      kind: 'observation',
      to: target,
    });

    const namesMoved = (candidate: Candidate): boolean =>
      candidate.match === entry.document.id || candidate.observation === entry.document.id;

    const repointed: string[] = [];
    for (const session of ledger.sessions) {
      if (session.usable && session.document.candidates.some(namesMoved)) {
        const candidates = session.document.candidates.map(candidate =>
          namesMoved(candidate) ? { ...candidate, focus: area.id } : candidate,
        );
        save(root, {
          document: { ...session.document, candidates },
          file: session.file,
          kind: 'session',
        });
        repointed.push(`session ${session.document.session}`);
      }
    }
    return succeed(target, { id: entry.document.id, path: target, repointed });
  },
});
