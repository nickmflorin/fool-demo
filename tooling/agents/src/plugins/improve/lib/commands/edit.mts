import {
  defineCommand,
  jsonOption,
  noExtraPositionals,
  open,
  positional,
  refuse,
  save,
  stringOption,
  succeed,
  usableObservation,
} from '../cli/command.mts';
import { appendNote, formatTimestamp } from '../ledger/ledger.mts';

export const help = [
  {
    prints: 'The path',
    section: 'Observations',
    usage:
      'edit <id> [--title <text>] [--description <text>] [--notes <text>] [--append-notes ' +
      '<text>] [--options <json>]',
    writes:
      'The named fields (`--notes` replaces, `--append-notes` appends under a dated line); ' +
      '`updated`',
  },
];

/**
 * Defines the `edit` command, which changes the named fields of one observation.
 */
export const run = defineCommand({
  options: ['title', 'description', 'notes', 'append-notes', 'options'],
  run: (args, io) => {
    noExtraPositionals(args, 1);
    const { ledger, root } = open(io);
    const entry = usableObservation(ledger, positional(args, 0, 'an observation id'));
    const now = io.now();
    const title = stringOption(args, 'title');
    const description = stringOption(args, 'description');
    const replacedNotes = stringOption(args, 'notes');
    const appendedNotes = stringOption(args, 'append-notes');
    const options = jsonOption(args, 'options', 'array');
    if (
      title === undefined &&
      description === undefined &&
      replacedNotes === undefined &&
      appendedNotes === undefined &&
      options === undefined
    ) {
      refuse(
        'nothing to change: pass --title, --description, --notes, --append-notes or --options',
      );
    }
    const edited = {
      ...entry.document,
      description: description ?? entry.document.description,
      options: options ?? entry.document.options,
      title: title ?? entry.document.title,
      ...(replacedNotes === undefined ? {} : { notes: replacedNotes }),
      updated: formatTimestamp(now),
    };
    if (appendedNotes !== undefined) {
      appendNote(edited, { body: null, line: appendedNotes, now });
    }
    save(root, { document: edited, file: entry.file, kind: 'observation' });
    return succeed(entry.file, { id: edited.id, path: entry.file });
  },
});
