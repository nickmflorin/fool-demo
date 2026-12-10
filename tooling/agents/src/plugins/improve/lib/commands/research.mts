import type { Args, HelpRow, OpenedLedger } from '../cli/types.mts';
import type { Ledger, UsableEntry } from '../ledger/types.mts';
import type { Observation } from '../schema/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  positional,
  refuse,
  requiredOption,
  save,
  sessionOption,
  stringOption,
  succeed,
  usableObservation,
} from '../cli/command.mts';
import { appendNote, deriveStatus, formatTimestamp } from '../ledger/ledger.mts';

export const help: HelpRow[] = [
  {
    prints: 'The derived status',
    section: 'Observations',
    usage: 'research start <id> --session <id> [--agent <text>]',
    writes:
      'Sets `research.state: researching`, `started`, and `agent` (free text saying how the ' +
      'background agent can be found, or null); clears `completed` and `raised`. Refuses an ' +
      'observation whose disposition is not `research`',
  },
  {
    prints: 'The derived status',
    section: 'Observations',
    usage: 'research findings <id> --text <text>',
    writes:
      'Appends the text to `notes` under a dated line, sets `research.state: findings-ready`, ' +
      '`completed` and `raised: false`; refuses an observation not in `researching`',
  },
  {
    prints: 'The id',
    section: 'Observations',
    usage: 'research raised <id>',
    writes: '`research.raised: true`; refuses an observation not in `findings`',
  },
];

const researchEntry = (ledger: Ledger, args: Args): UsableEntry<'observation'> => {
  const entry = usableObservation(ledger, positional(args, 1, 'an observation id'));
  if (entry.document.disposition?.kind !== 'research') {
    refuse(
      `${entry.document.id} has no research disposition; record one with handle --kind research`,
    );
  }
  return entry;
};

const start = (args: Args, { ledger, root }: OpenedLedger, now: Date): Observation => {
  const entry = researchEntry(ledger, args);
  sessionOption(args);
  const agent = stringOption(args, 'agent');
  const stamp = formatTimestamp(now);
  const document = structuredClone(entry.document);
  document.research = {
    agent: agent ?? null,
    completed: null,
    raised: false,
    started: stamp,
    state: 'researching',
  };
  document.updated = stamp;
  save(root, { document, file: entry.file, kind: 'observation' });
  return document;
};

const findings = (args: Args, { ledger, root }: OpenedLedger, now: Date): Observation => {
  const entry = researchEntry(ledger, args);
  const text = requiredOption(args, 'text');
  if (
    entry.document.research === undefined ||
    deriveStatus(entry.document, now) !== 'researching'
  ) {
    refuse(`${entry.document.id} is not researching`);
  }
  const stamp = formatTimestamp(now);
  const document = structuredClone(entry.document);
  appendNote(document, { body: text, line: 'Research findings:', now });
  document.research = {
    ...entry.document.research,
    completed: stamp,
    raised: false,
    state: 'findings-ready',
  };
  document.updated = stamp;
  save(root, { document, file: entry.file, kind: 'observation' });
  return document;
};

const raised = (args: Args, { ledger, root }: OpenedLedger, now: Date): Observation => {
  const entry = researchEntry(ledger, args);
  if (entry.document.research === undefined || deriveStatus(entry.document, now) !== 'findings') {
    refuse(`${entry.document.id} has no findings ready to raise`);
  }
  const document = structuredClone(entry.document);
  document.research = { ...entry.document.research, raised: true };
  save(root, { document, file: entry.file, kind: 'observation' });
  return document;
};

const Subcommands = {
  findings: { apply: findings, options: ['text'] },
  raised: { apply: raised, options: [] },
  start: { apply: start, options: ['session', 'agent'] },
};

const isSubcommand = (value: string): value is keyof typeof Subcommands =>
  Object.hasOwn(Subcommands, value);

export const run = defineCommand({
  options: ['session', 'agent', 'text'],
  run: (args, io) => {
    const action = positional(args, 0, 'a subcommand (start, findings, raised)');
    if (!isSubcommand(action)) {
      refuse(`unknown research subcommand ${action}`);
    }
    noExtraPositionals(args, 2);
    const allowed: readonly string[] = Subcommands[action].options;
    const stray = Object.keys(args.options).filter(key => key !== 'json' && !allowed.includes(key));
    if (stray.length > 0) {
      refuse(`research ${action} does not take ${stray.map(key => `--${key}`).join(', ')}`);
    }
    const now = io.now();
    const document = Subcommands[action].apply(args, open(io), now);
    const status = deriveStatus(document, now);
    return succeed(action === 'raised' ? document.id : status, {
      id: document.id,
      research: document.research,
      status,
    });
  },
});
