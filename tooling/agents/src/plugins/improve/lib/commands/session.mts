import type { Args, CommandResult, HelpRow, OpenedLedger, SuccessResult } from '../cli/types.mts';
import type { SettingName, Settings } from '../schema/types.mts';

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
  withSkipped,
} from '../cli/command.mts';
import { isOneOf } from '../guards.mts';
import { isUsable } from '../ledger/ledger.mts';
import { DefaultSettings, SettingValues } from '../schema/constants.mts';
import {
  endSession,
  newSession,
  readSession,
  resumeSession,
  unhandledCandidates,
} from '../session/session.mts';

const MillisecondsPerHour = 3_600_000;

export const help: HelpRow[] = [
  {
    prints: 'The path',
    section: 'Sessions and Sync',
    usage: 'session start --session <id> --cwd <path> [--raise <v>] [--log <v>] [--focus <v>]',
    writes:
      "Creates or updates the session file's `settings` and `cwd`, keeping its candidates and " +
      '`started`; an unset setting takes its default. Refuses a corrupted session file',
  },
  {
    prints: '`deleted`, `kept: <n> unhandled`, or `no session file`',
    section: 'Sessions and Sync',
    usage: 'session end --session <id>',
    writes:
      'Deletes the file when nothing is unhandled, and otherwise sets its `ended` to now; ' +
      'refuses a corrupted file and keeps it untouched',
  },
  {
    prints: 'Every session file with its unhandled count and age',
    section: 'Sessions and Sync',
    usage: 'session list',
    writes: 'Nothing',
  },
];

const settingOption = <T extends string>(
  args: Args,
  key: SettingName,
  allowed: readonly T[],
): T => {
  const value = stringOption(args, key) ?? DefaultSettings[key];
  if (!isOneOf(allowed, value)) {
    refuse(`--${key} must be one of ${allowed.join(', ')}`);
  }
  return value;
};

const start = (args: Args, { root }: OpenedLedger, now: Date): SuccessResult => {
  const sessionId = sessionOption(args);
  const cwd = requiredOption(args, 'cwd');
  const settings: Settings = {
    focus: settingOption(args, 'focus', SettingValues.focus),
    log: settingOption(args, 'log', SettingValues.log),
    raise: settingOption(args, 'raise', SettingValues.raise),
  };
  const { entry, file } = readSession(root, sessionId);
  if (entry !== null && !entry.usable) {
    refuse(`${entry.rel} is corrupted; run improve doctor`);
  }
  save(root, {
    document:
      entry === null
        ? newSession({ cwd, now, sessionId, settings })
        : resumeSession(entry.document, { cwd, settings }),
    file,
    kind: 'session',
  });
  return succeed(file, { path: file, session: sessionId, settings });
};

const end = (args: Args, { root }: OpenedLedger, now: Date): SuccessResult => {
  const ended = endSession(root, sessionOption(args), now);
  if (ended.state === 'corrupted') {
    refuse(`${ended.entry.rel} is corrupted and was kept; run improve doctor`);
  }
  const message = {
    deleted: 'deleted',
    kept: `kept: ${ended.unhandled} unhandled`,
    missing: 'no session file',
  }[ended.state];
  return succeed(message, { path: ended.file, state: ended.state, unhandled: ended.unhandled });
};

const list = (_args: Args, { ledger }: OpenedLedger, now: Date): CommandResult => {
  const sessions = ledger.sessions.filter(isUsable).map(entry => ({
    ageHours: Math.floor(
      (now.getTime() - Date.parse(entry.document.started)) / MillisecondsPerHour,
    ),
    candidates: entry.document.candidates.length,
    session: entry.document.session,
    unhandled: unhandledCandidates(entry.document).length,
  }));
  const lines = sessions.map(
    item =>
      `${item.session}  ${item.unhandled} unhandled of ${item.candidates}  ${item.ageHours}h old`,
  );
  return withSkipped(ledger, lines.length > 0 ? lines.join('\n') : 'no session files', {
    sessions,
  });
};

const Subcommands = { end, list, start };

const isSubcommand = (value: string): value is keyof typeof Subcommands =>
  Object.hasOwn(Subcommands, value);

export const run = defineCommand({
  options: ['session', 'cwd', 'raise', 'log', 'focus'],
  run: (args, io) => {
    const action = positional(args, 0, 'a subcommand (start, end, list)');
    if (!isSubcommand(action)) {
      refuse(`unknown session subcommand ${action}`);
    }
    noExtraPositionals(args, 1);
    return Subcommands[action](args, open(io), io.now());
  },
});
