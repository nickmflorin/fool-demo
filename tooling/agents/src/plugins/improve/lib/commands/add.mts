import {
  defineCommand,
  jsonOption,
  noExtraPositionals,
  open,
  refuse,
  repeatedOption,
  requiredOption,
  save,
  sessionOption,
  stringOption,
  succeed,
  usableArea,
} from '../cli/command.mts';
import { findObservation, historyEntry, newObservation } from '../ledger/ledger.mts';
import { observationPath } from '../ledger/paths.mts';
import { isSlug } from '../schema/predicates.mts';

export const help = [
  {
    prints: 'The id and path',
    section: 'Observations',
    usage:
      'add --focus <id> --id <slug> --title <text> --description <text> --session <id> [--notes ' +
      '<text>] [--details <json>] [--options <json>] [--pr <n>] [--related <id>]...',
    writes:
      "A new observation with one history entry; fills `branch` (the current checkout's), " +
      '`mainCommit` (`origin/main`, falling back to `main`) and the timestamps. Refuses an ' +
      'existing id anywhere in the ledger (use `occur`), a slug that fails the pattern, and a ' +
      '`--related` id naming no observation',
  },
];

export const run = defineCommand({
  options: [
    'focus',
    'id',
    'title',
    'description',
    'session',
    'notes',
    'details',
    'options',
    'pr',
    'related',
  ],
  run: (args, io) => {
    noExtraPositionals(args, 0);
    const { git, ledger, root } = open(io);
    const area = usableArea(ledger, requiredOption(args, 'focus'));
    const id = requiredOption(args, 'id');
    if (!isSlug(id)) {
      refuse(`${id} is not a slug: ^[a-z0-9]+(-[a-z0-9]+)*$, 3 to 60 characters`);
    }
    const existing = findObservation(ledger, id);
    if (existing) {
      refuse(
        `the observation ${id} already exists in ${existing.context.dir}; use occur to record a ` +
          `sighting`,
      );
    }
    const title = requiredOption(args, 'title');
    const description = requiredOption(args, 'description');
    const session = sessionOption(args);
    const notes = stringOption(args, 'notes');
    const details = jsonOption(args, 'details', 'object') ?? {};
    const options = jsonOption(args, 'options', 'array') ?? [];
    const related = repeatedOption(args, 'related');
    for (const slug of related) {
      if (!findObservation(ledger, slug)) {
        refuse(`--related ${slug} names no observation`);
      }
    }
    const now = io.now();
    const sighting = historyEntry({
      branch: git.currentBranchIn(io.cwd),
      details,
      mainCommit: git.mainCommit(),
      now,
      pr: stringOption(args, 'pr'),
      session,
    });
    const file = observationPath(root, area.id, id);
    save(root, {
      document: {
        ...newObservation({
          description,
          focus: area.id,
          id,
          notes,
          now,
          related: [...new Set(related)],
          sighting,
          title,
        }),
        options,
      },
      file,
      kind: 'observation',
    });
    return succeed(`added ${id} at ${file}`, { id, path: file });
  },
});
