import { nonNegativeIntegerOf } from '@tooling/lib/integers';

import type { Ledger } from '../ledger/types.mts';
import type { ActionName, Config } from '../schema/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  positional,
  refuse,
  save,
  succeed,
} from '../cli/command.mts';
import { configPath } from '../ledger/paths.mts';
import { ActionNames } from '../schema/constants.mts';

export const help = [
  {
    prints: 'The value at a dotted key such as `actions.plan`, or the whole config',
    section: 'Ledger',
    usage: 'config get [key]',
    writes: 'Nothing',
  },
  {
    prints: 'The value',
    section: 'Ledger',
    usage: 'config set <key> <value>',
    writes:
      '`config.yaml`; accepts only `actions.<name>`, `tracker` and `sightingWindowMinutes`, ' +
      'validates the value, and takes `null` to unset an action or the tracker; ' +
      '`sightingWindowMinutes` takes a whole number of minutes, and 0 turns the window off',
  },
];

const SettableKeys = [
  ...ActionNames.map(name => `actions.${name}`),
  'tracker',
  'sightingWindowMinutes',
];

const settableTarget = (key: string): 'sightingWindowMinutes' | 'tracker' | ActionName | null =>
  key === 'tracker' || key === 'sightingWindowMinutes'
    ? key
    : (ActionNames.find(name => `actions.${name}` === key) ?? null);

const sightingWindowValue = (raw: string): number => {
  if (raw === 'null') {
    refuse('sightingWindowMinutes cannot be unset; set 0 to turn the window off');
  }
  const minutes = nonNegativeIntegerOf(raw);
  if (minutes === null) {
    refuse(
      'sightingWindowMinutes takes a whole number of minutes (0 turns the window off), ' +
        `not "${raw}"`,
    );
  }
  return minutes;
};

const usableConfig = (ledger: Ledger): Config => {
  if (ledger.config === null) {
    refuse('the ledger has no config.yaml; run improve doctor');
  }
  if (!ledger.config.usable) {
    refuse(`config.yaml is corrupted; run improve doctor`);
  }
  return ledger.config.document;
};

const render = (value: unknown): string =>
  typeof value === 'string' ? value : JSON.stringify(value);

const childAt = (node: unknown, part: string): unknown =>
  node !== null && typeof node === 'object' && Object.hasOwn(node, part)
    ? Reflect.get(node, part)
    : undefined;

export const run = defineCommand({
  run: (args, io) => {
    const action = positional(args, 0, 'a subcommand (get or set)');
    const { ledger, root } = open(io);
    const document = usableConfig(ledger);
    if (action === 'get') {
      noExtraPositionals(args, 2);
      const key = args.positionals.at(1);
      if (key === undefined) {
        return succeed(JSON.stringify(document, null, 2), { key: null, value: document });
      }
      const value = key.split('.').reduce<unknown>(childAt, document);
      if (value === undefined) {
        refuse(`no config key ${key}`);
      }
      return succeed(render(value), { key, value });
    }
    if (action === 'set') {
      noExtraPositionals(args, 3);
      const key = positional(args, 1, 'a key');
      const raw = positional(args, 2, 'a value');
      const target = settableTarget(key);
      if (target === null) {
        refuse(`config set accepts only ${SettableKeys.join(', ')}`);
      }
      const updated = structuredClone(document);
      if (target === 'sightingWindowMinutes') {
        const minutes = sightingWindowValue(raw);
        updated.sightingWindowMinutes = minutes;
        save(root, { document: updated, file: configPath(root), kind: 'config' });
        return succeed(render(minutes), { key, value: minutes });
      }
      const value = raw === 'null' ? null : raw;
      if (target === 'tracker') {
        updated.tracker = value;
      } else {
        updated.actions[target] = value;
      }
      save(root, { document: updated, file: configPath(root), kind: 'config' });
      return succeed(render(value), { key, value });
    }
    return refuse(`unknown config subcommand ${action}; use get or set`);
  },
});
