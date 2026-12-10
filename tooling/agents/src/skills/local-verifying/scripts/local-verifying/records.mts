import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { readJsonFile } from '@tooling/lib/json-file';
import { CheckFamily, LocalVerifyingCache } from '@tooling/monorepo/config/local-verifying';

import type {
  Check,
  CheckAtBase,
  CheckRecord,
  FileCheck,
  NamedSpecRun,
  SessionCheckout,
} from './types.mts';
import type { FileEntry } from './verdicts.mts';

import { digest, fileStateOf, foldFileStates, readFileRecord } from '../../ledger.mts';
import { CheckRecordSchema } from '../../schemas.mts';

import { safeName } from './strings.mts';
import { CheckState, LeftToCiPart } from './types.mts';

export interface RecordQuery {
  readonly id: string;
  readonly root: string;
}

export interface RecordWrite extends RecordQuery {
  readonly record: CheckRecord;
}

export interface DistQuery {
  readonly directory: string;
  readonly root: string;
}

export const checksDirectoryOf = (root: string): string => join(root, LocalVerifyingCache.checks);

export const logsDirectoryOf = (root: string): string => join(root, LocalVerifyingCache.logs);

const recordPath = ({ id, root }: RecordQuery): string =>
  join(checksDirectoryOf(root), `${safeName(id)}.json`);

export const logPathOf = ({ id, root }: RecordQuery): string =>
  join(logsDirectoryOf(root), `${safeName(id)}.log`);

/**
 * Reads a check's last recorded run, or null where there is none and where what is there does not
 * parse.
 *
 * A record that fails the schema reads as absent, which re-runs the check. The alternative is to
 * trust it or to throw, and either vouches for a result nobody can read or wedges the whole plan on
 * one truncated file.
 */
export const readRecord = (query: RecordQuery): CheckRecord | null =>
  readJsonFile(recordPath(query), { schema: CheckRecordSchema }).data ?? null;

export const writeRecord = ({ id, record, root }: RecordWrite): void => {
  mkdirSync(checksDirectoryOf(root), { recursive: true });
  writeFileSync(recordPath({ id, root }), `${JSON.stringify(record, null, 2)}\n`);
};

/**
 * Summarizes a library's build output by path and modification time.
 *
 * The fingerprint proves the sources are unchanged since the recorded build, but not that `dist` is
 * still that build's output: a branch switch, a seeded worktree or a manual build can replace it
 * while the sources match. A signature that moved means the output is someone else's.
 */
export const distSignature = ({ directory, root }: DistQuery): string => {
  const dist = join(root, directory, 'dist');
  if (!existsSync(dist)) {
    return 'missing';
  }
  return digest(
    readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => join(entry.parentPath, entry.name))
      .map(path => `${relative(dist, path)}:${statSync(path).mtimeMs}`)
      .sort(),
  );
};

export const isFileCheck = (check: Check): check is FileCheck =>
  check.commandFor !== undefined && check.fileFamily !== undefined && check.files !== undefined;

/**
 * Lists the files a file-scoped check covers that have no current pass, which are the ones a run of
 * it lints, formats or spell-checks.
 */
export const pendingEntriesOf = (root: string, check: Check): FileEntry[] => {
  const family = check.fileFamily;
  return family === undefined
    ? []
    : (check.files ?? []).filter(
        entry => fileStateOf(readFileRecord(root, family, entry.path), entry.key) !== 'pass',
      );
};

const isBoundElsewhere = (
  record: CheckRecord,
  namedSpecRun: NamedSpecRun,
  check: CheckAtBase,
): boolean => record.fingerprint !== check.fingerprint || namedSpecRun.base !== check.base;

const runStateOf = (root: string, check: CheckAtBase): CheckState => {
  if (check.unavailable !== undefined) {
    return CheckState.Unavailable;
  }
  const family = check.fileFamily;
  if (family !== undefined) {
    return foldFileStates(
      (check.files ?? []).map(entry =>
        fileStateOf(readFileRecord(root, family, entry.path), entry.key),
      ),
    );
  }
  const record = readRecord({ id: check.id, root });
  if (record === null) {
    return CheckState.Never;
  }
  if (record.namedSpecRun !== undefined && isBoundElsewhere(record, record.namedSpecRun, check)) {
    return CheckState.Stale;
  }
  if (record.fingerprint !== check.fingerprint) {
    return check.revalidate?.(record) === true ? record.status : CheckState.Stale;
  }
  if (
    check.family === CheckFamily.Build &&
    check.directory !== undefined &&
    record.distSignature !== distSignature({ directory: check.directory, root })
  ) {
    return CheckState.Stale;
  }
  return record.status;
};

const recordedStateOf = (root: string, check: CheckAtBase): CheckState => {
  switch (check.leftToCi?.part) {
    case LeftToCiPart.Part:
    case undefined:
      return runStateOf(root, check);
    case LeftToCiPart.Whole:
      return CheckState.LeftToCi;
  }
};

const WaiverSettlesState = {
  [CheckState.Fail]: false,
  [CheckState.LeftToCi]: false,
  [CheckState.Never]: true,
  [CheckState.Pass]: false,
  [CheckState.Stale]: true,
  [CheckState.Unavailable]: false,
  [CheckState.Waived]: false,
} as const satisfies Record<CheckState, boolean>;

/**
 * Reads where a check stands at the current tree, where a live waiver settles only a check that has
 * never run or whose record is stale.
 */
export const stateOf = (session: SessionCheckout, check: CheckAtBase): CheckState => {
  const state = recordedStateOf(session.root, check);
  if (!WaiverSettlesState[state]) {
    return state;
  }
  return session.repository.checkWaivers.liveFor(check) === null ? state : CheckState.Waived;
};

/**
 * Defines the check states that can rest on a named-spec run, whose record is read for that run.
 */
export const CarriesNamedSpecRun = {
  [CheckState.Fail]: false,
  [CheckState.LeftToCi]: false,
  [CheckState.Never]: false,
  [CheckState.Pass]: true,
  [CheckState.Stale]: false,
  [CheckState.Unavailable]: false,
  [CheckState.Waived]: false,
} as const satisfies Record<CheckState, boolean>;

const namedSpecRunAt = (
  root: string,
  check: CheckAtBase,
  state: CheckState,
): NamedSpecRun | null => {
  if (!CarriesNamedSpecRun[state]) {
    return null;
  }
  const record = readRecord({ id: check.id, root });
  return record?.namedSpecRun ?? null;
};

/**
 * Reads the named-spec run a check's current pass rests on, or null where the check has not passed
 * or passed over its full scope.
 */
export const namedSpecRunOf = (session: SessionCheckout, check: CheckAtBase): NamedSpecRun | null =>
  namedSpecRunAt(session.root, check, stateOf(session, check));

const FailedStatus = {
  fail: true,
  pass: false,
} as const satisfies Record<CheckRecord['status'], boolean>;

export const SettledForNext = {
  [CheckState.Fail]: false,
  [CheckState.LeftToCi]: true,
  [CheckState.Never]: false,
  [CheckState.Pass]: true,
  [CheckState.Stale]: false,
  [CheckState.Unavailable]: false,
  [CheckState.Waived]: true,
} as const satisfies Record<CheckState, boolean>;

const SettledForFamilies = {
  [CheckState.Fail]: false,
  [CheckState.LeftToCi]: true,
  [CheckState.Never]: false,
  [CheckState.Pass]: true,
  [CheckState.Stale]: false,
  [CheckState.Unavailable]: false,
  [CheckState.Waived]: false,
} as const satisfies Record<CheckState, boolean>;

/**
 * Answers whether a check still needs a run or a waiver, which holds unless it has passed, is
 * waived or is left to CI.
 */
export const awaitsRunOrWaiver = (session: SessionCheckout, check: CheckAtBase): boolean =>
  !SettledForNext[stateOf(session, check)];

/**
 * Lists the checks that still need a run or a waiver, leaving out a check that cannot run here.
 */
export const nextPendingOf = (
  session: SessionCheckout,
  checks: readonly CheckAtBase[],
): CheckAtBase[] => checks.filter(check => !check.unavailable && awaitsRunOrWaiver(session, check));

/**
 * Answers whether a check still needs a local run, which holds unless it has passed or is left to
 * CI.
 *
 * A waived check and a pass over named specs both still need one.
 */
export const awaitsLocalRun = (session: SessionCheckout, check: CheckAtBase): boolean => {
  const state = stateOf(session, check);
  return !SettledForFamilies[state] || namedSpecRunAt(session.root, check, state) !== null;
};

/**
 * Answers whether a check's last recorded run failed, whatever fingerprint the record was written
 * under.
 */
export const lastCheckRunFailed = (root: string, check: Check): boolean => {
  const family = check.fileFamily;
  if (family !== undefined) {
    return (check.files ?? []).some(entry => {
      const fileRecord = readFileRecord(root, family, entry.path);
      return fileRecord !== null && FailedStatus[fileRecord.status];
    });
  }
  const record = readRecord({ id: check.id, root });
  return record !== null && FailedStatus[record.status];
};
