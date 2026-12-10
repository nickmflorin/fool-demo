import fs from 'node:fs';

import type { HelpRow } from '../cli/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  positional,
  refuse,
  requiredOption,
  save,
  succeed,
  usableObservation,
} from '../cli/command.mts';
import { formatTimestamp, mergeObservations } from '../ledger/ledger.mts';

export const booleans = ['force'];

export const help: HelpRow[] = [
  {
    prints: 'The result',
    section: 'Observations',
    usage: 'merge <from> --into <to> [--force]',
    writes:
      "Appends `from`'s history (re-sorted by `at`), unions `related`, `tracking` and `options` " +
      "(by option id), appends `from`'s notes under a dated line, records `from` in " +
      "`to.mergedFrom`, deletes `from`'s file, and repoints every other `related` entry and " +
      'session candidate naming `from` to `to`; refuses when the two have a different `focus` ' +
      'unless `--force`',
  },
];

interface RepointOptions {
  readonly from: string;
  readonly self: string;
  readonly to: string;
}

const repoint = (list: readonly string[], options: RepointOptions): null | string[] => {
  if (!list.includes(options.from)) {
    return null;
  }
  return [...new Set(list.map(slug => (slug === options.from ? options.to : slug)))].filter(
    slug => slug !== options.self,
  );
};

export const run = defineCommand({
  options: ['into', 'force'],
  run: (args, io) => {
    noExtraPositionals(args, 1);
    const { ledger, root } = open(io);
    const from = usableObservation(ledger, positional(args, 0, 'the observation to merge'));
    const to = usableObservation(ledger, requiredOption(args, 'into'));
    if (from === to) {
      refuse('an observation cannot be merged into itself');
    }
    if (from.document.focus !== to.document.focus && !args.has('force')) {
      refuse(
        `${from.document.id} is in ${from.document.focus} and ${to.document.id} in ` +
          `${to.document.focus}; move one first or pass --force`,
      );
    }
    const now = io.now();
    const stamp = formatTimestamp(now);
    const fromId = from.document.id;
    const toId = to.document.id;
    const merged = mergeObservations(from.document, to.document, now);
    save(root, { document: merged, file: to.file, kind: 'observation' });
    fs.rmSync(from.file);

    const repointed: string[] = [];
    for (const entry of ledger.observations) {
      if (entry === from || entry === to || !entry.usable) {
        continue;
      }
      const related = repoint(entry.document.related, {
        from: fromId,
        self: entry.document.id,
        to: toId,
      });
      if (related === null) {
        continue;
      }
      save(root, {
        document: { ...entry.document, related, updated: stamp },
        file: entry.file,
        kind: 'observation',
      });
      repointed.push(entry.document.id);
    }
    const repointedId = (id: null | string): null | string => (id === fromId ? toId : id);
    for (const entry of ledger.sessions) {
      if (!entry.usable) {
        continue;
      }
      if (
        entry.document.candidates.some(
          candidate => candidate.match === fromId || candidate.observation === fromId,
        )
      ) {
        const candidates = entry.document.candidates.map(candidate => ({
          ...candidate,
          match: repointedId(candidate.match),
          observation: repointedId(candidate.observation),
        }));
        save(root, {
          document: { ...entry.document, candidates },
          file: entry.file,
          kind: 'session',
        });
        repointed.push(`session ${entry.document.session}`);
      }
    }
    return succeed(`merged ${fromId} into ${toId} (${merged.history.length} history entries)`, {
      history: merged.history.length,
      id: toId,
      merged: fromId,
      path: to.file,
      repointed,
    });
  },
});
