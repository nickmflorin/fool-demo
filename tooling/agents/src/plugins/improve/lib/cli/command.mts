import fs from 'node:fs';

import type {
  Args,
  CommandData,
  CommandDefinition,
  CommandErrorOptions,
  CommandResult,
  CommandRun,
  JsonShape,
  ObservationSummary,
  OpenedLedger,
  SuccessResult,
} from './types.mts';
import type {
  Ledger,
  LoadedEntry,
  MovedDocument,
  SavedDocument,
  UsableArea,
  UsableEntry,
} from '../ledger/types.mts';
import type { Finding } from '../schema/types.mts';

import { isPlainObject } from '../guards.mts';
import {
  deriveStatus,
  findArea,
  findObservation,
  isUsableArea,
  openLedger,
  saveDocument,
  skippedFiles,
  skippedNotice,
} from '../ledger/ledger.mts';
import { LedgerLockError, withLedgerLock } from '../ledger/lock.mts';
import { ledgerExists, locateLedger } from '../ledger/paths.mts';
import { isSessionId } from '../schema/predicates.mts';

export class CommandError extends Error {
  declare data: CommandData | null;
  declare exitCode: number | undefined;

  constructor(message: string, { data = null, exitCode }: CommandErrorOptions = {}) {
    super(message);
    this.name = 'CommandError';
    this.exitCode = exitCode;
    this.data = data;
  }
}

const describeErrors = (findings: readonly Finding[]): string =>
  findings
    .flatMap(finding =>
      finding.severity === 'error' ? [`${finding.field || '(file)'}: ${finding.message}`] : [],
    )
    .join('; ');

export const refuse: (message: string, options?: CommandErrorOptions) => never = (
  message,
  options,
) => {
  throw new CommandError(message, options);
};

export const succeed = (message: string, data: CommandData = {}): SuccessResult => ({
  data,
  message,
  ok: true,
});

const lockRootOf = (cwd: string): null | string => {
  const located = locateLedger(cwd);
  return located.ok && ledgerExists(located.root) ? located.root : null;
};

export const defineCommand = ({ lock, options = [], run }: CommandDefinition): CommandRun => {
  const allowed = new Set(['json', ...options]);
  return async (args, io) => {
    try {
      const unknown = Object.keys(args.options).filter(key => !allowed.has(key));
      if (unknown.length > 0) {
        const plural = unknown.length === 1 ? '' : 's';
        refuse(`unknown option${plural}: ${unknown.map(key => `--${key}`).join(', ')}`);
      }
      const lockRoot = lockRootOf(io.cwd);
      return await (lockRoot === null
        ? run(args, io)
        : withLedgerLock(lockRoot, () => run(args, io), lock));
    } catch (error) {
      if (error instanceof LedgerLockError) {
        return { data: { lock: error.lock }, message: error.message, ok: false };
      }
      if (!(error instanceof CommandError)) {
        throw error;
      }
      return {
        data: error.data,
        message: error.message,
        ok: false,
        ...(error.exitCode ? { exitCode: error.exitCode } : {}),
      };
    }
  };
};

export const stringOption = (args: Args, key: string): string | undefined => {
  const value = args.get(key);
  if (value === true) {
    refuse(`--${key} needs a value`);
  }
  return value;
};

export const requiredOption = (args: Args, key: string): string => {
  const value = stringOption(args, key);
  if (value === undefined || value === '') {
    refuse(`--${key} is required`);
  }
  return value;
};

export const repeatedOption = (args: Args, key: string): string[] => {
  const values = args.all(key);
  if (values.some(value => value === true)) {
    refuse(`--${key} needs a value`);
  }
  return values.filter((value): value is string => value !== true);
};

export const positional = (args: Args, index: number, label: string): string => {
  const value = args.positionals.at(index);
  if (value === undefined || value === '') {
    refuse(`${label} is required`);
  }
  return value;
};

export const noExtraPositionals = (args: Args, count: number): void => {
  if (args.positionals.length > count) {
    refuse(`unexpected argument: ${args.positionals.slice(count).join(' ')}`);
  }
};

export const sessionOption = (args: Args): string => {
  const value = requiredOption(args, 'session');
  if (!isSessionId(value)) {
    refuse(`--session ${value} is not a session id`);
  }
  return value;
};

export function jsonOption(args: Args, key: string, shape: 'array'): undefined | unknown[];
export function jsonOption(
  args: Args,
  key: string,
  shape: 'object',
): Record<string, unknown> | undefined;
export function jsonOption(args: Args, key: string, shape?: JsonShape): unknown;
export function jsonOption(args: Args, key: string, shape?: JsonShape): unknown {
  const raw = stringOption(args, key);
  if (raw === undefined) {
    return undefined;
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    refuse(`--${key} must be JSON`);
  }
  if (shape === 'object' && !isPlainObject(value)) {
    refuse(`--${key} must be a JSON object`);
  }
  if (shape === 'array' && !Array.isArray(value)) {
    refuse(`--${key} must be a JSON array`);
  }
  return value;
}

export const open = (io: { readonly cwd: string }): OpenedLedger => {
  const opened = openLedger(io.cwd);
  if (!opened.ok) {
    refuse(opened.result.message, { data: opened.result.data, exitCode: opened.result.exitCode });
  }
  return opened;
};

const corruptedMessage = (entry: LoadedEntry): string =>
  `${entry.rel} is corrupted (${describeErrors(entry.findings)}); run improve doctor`;

export const usableObservation = (ledger: Ledger, id: string): UsableEntry<'observation'> => {
  const entry = findObservation(ledger, id);
  if (entry === null) {
    refuse(`no observation ${id}`);
  }
  if (!entry.usable) {
    refuse(corruptedMessage(entry));
  }
  return entry;
};

export const usableArea = (ledger: Ledger, id: string): UsableArea => {
  const area = findArea(ledger, id);
  if (area === null || area.entry === null) {
    refuse(`no focus area ${id}`);
  }
  if (isUsableArea(area)) {
    return area;
  }
  return refuse(corruptedMessage(area.entry));
};

export const save = (root: string, { document, file, kind }: SavedDocument): void => {
  const saved = saveDocument(root, kind, file, document);
  if (!saved.ok) {
    refuse(`refused, the result would be invalid: ${describeErrors(saved.findings)}`);
  }
};

export const moveDocument = (root: string, { document, from, kind, to }: MovedDocument): void => {
  save(root, { document, file: to, kind });
  if (from !== to) {
    fs.rmSync(from);
  }
};

export const summarizeObservation = (
  entry: UsableEntry<'observation'>,
  now: Date,
): ObservationSummary => {
  const { document } = entry;
  const lastSeen = document.history.reduce<null | string>(
    (latest, item) =>
      latest === null || Date.parse(item.lastSeen) > Date.parse(latest) ? item.lastSeen : latest,
    null,
  );
  return {
    focus: document.focus,
    id: document.id,
    lastSeen,
    sightings: document.history.reduce((total, item) => total + item.count, 0),
    status: deriveStatus(document, now),
    title: document.title,
    tracking: document.tracking.map(item => `${item.kind}:${item.ref}`),
    updated: document.updated,
  };
};

export const briefLine = (summary: ObservationSummary): string =>
  `${summary.id}  ${summary.title}  [${summary.status}]`;

export const byUpdatedDescending = (
  left: { readonly id: string; readonly updated: string },
  right: { readonly id: string; readonly updated: string },
): number =>
  Date.parse(right.updated) - Date.parse(left.updated) || left.id.localeCompare(right.id);

export const withSkipped = (
  ledger: Ledger,
  message: string,
  data: CommandData = {},
): CommandResult => {
  const skipped = skippedFiles(ledger);
  return { ...succeed(message, { ...data, skipped }), notice: skippedNotice(skipped) };
};
