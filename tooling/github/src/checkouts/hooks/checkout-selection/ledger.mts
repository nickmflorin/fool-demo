import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { z } from 'zod';
import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { sessionSegment } from '@tooling/lib/claude-hooks';

import type { Checkout } from '../../checkout.mts';

const BranchRecordsSchema = z.record(z.string(), z.string());

type BranchRecords = Partial<z.infer<typeof BranchRecordsSchema>>;

type LedgerAction = 'parse' | 'read' | 'validate' | 'write';

/**
 * Defines where a session's branch ledger is kept: the directory, and the session it belongs to.
 */
export interface BranchLedgerOptions {
  readonly directory: string;
  readonly session: string;
}

const reportLedgerFailure = (action: LedgerAction, error: unknown): void => {
  stdout.warn(
    `The checkout-selection hook could not ${action} its branch records: ${messageOf(error)}`,
  );
};

/**
 * Builds a one-line report of a validation failure from its first issue.
 *
 * A zod error's own message is pretty-printed multi-line JSON, so reporting it would spread one
 * failure across many lines.
 */
const firstIssueOf = (error: z.ZodError): string =>
  error.issues
    .slice(0, 1)
    .map(issue =>
      issue.path.length === 0
        ? issue.message
        : `${issue.path.map(String).join('.')}: ${issue.message}`,
    )
    .join('');

/**
 * Removes a temporary file left by a failed write, without throwing.
 *
 * The call `rmSync` with `force` ignores only a missing file and still throws `ENOTDIR` where the
 * ledger's directory is a file, and the write failure that led here is the one to report either
 * way.
 */
const discardTemporaryFile = (temporaryPath: string): void => {
  try {
    rmSync(temporaryPath, { force: true });
  } catch {}
};

const parsedJsonOf = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch (error) {
    reportLedgerFailure('parse', error);
    return {};
  }
};

const readRecords = (path: string): BranchRecords => {
  if (!existsSync(path)) {
    return {};
  }
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    reportLedgerFailure('read', error);
    return {};
  }
  const parsed = BranchRecordsSchema.safeParse(parsedJsonOf(text));
  if (!parsed.success) {
    reportLedgerFailure('validate', new Error(firstIssueOf(parsed.error)));
    return {};
  }
  return parsed.data;
};

const recordedBranchOf = (records: BranchRecords, root: string): string | undefined =>
  Object.hasOwn(records, root) ? records[root] : undefined;

/**
 * Writes the records to a temporary file and renames it over the ledger.
 *
 * A concurrent reader would otherwise see a half-written ledger and treat it as empty, which
 * silently resets a baseline.
 */
const writeRecords = (path: string, records: BranchRecords): void => {
  const temporaryPath = `${path}.${process.pid}.${randomUUID()}.tmp`;
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(temporaryPath, JSON.stringify(records));
    renameSync(temporaryPath, path);
  } catch (error) {
    discardTemporaryFile(temporaryPath);
    reportLedgerFailure('write', error);
  }
};

/**
 * Records the branch a session first saw each checkout on, the baseline a later commit or push is
 * compared against.
 *
 * The first commit or push made after a checkout's branch moved is denied once under `deny` and
 * advised under `warn`, and the baseline moves to the checkout's current branch either way, so each
 * drift is raised once.
 *
 * A read, parse, validate or write failure is reported on stderr and the ledger treated as empty,
 * so no call on it throws.
 */
export class BranchLedger {
  readonly #path: string;

  private constructor(path: string) {
    this.#path = path;
  }

  /**
   * Opens one session's ledger in a directory.
   */
  public static at({ directory, session }: BranchLedgerOptions): BranchLedger {
    return new BranchLedger(join(directory, `${sessionSegment(session)}.json`));
  }

  /**
   * Resolves the branch the session first saw a checkout on, recording the checkout's current
   * branch as that baseline on first sight, or returns null where the checkout is on a detached
   * HEAD.
   */
  public baselineFor(checkout: Checkout): null | string {
    if (checkout.branch === null) {
      return null;
    }
    const records = readRecords(this.#path);
    const recorded = recordedBranchOf(records, checkout.root);
    if (recorded !== undefined) {
      return recorded;
    }
    writeRecords(this.#path, { ...records, [checkout.root]: checkout.branch });
    return checkout.branch;
  }

  /**
   * Drops the baseline recorded for a checkout, so the next sighting records a new one.
   */
  public forget(checkout: Checkout): void {
    const records = readRecords(this.#path);
    if (recordedBranchOf(records, checkout.root) === undefined) {
      return;
    }
    writeRecords(
      this.#path,
      Object.fromEntries(Object.entries(records).filter(([root]) => root !== checkout.root)),
    );
  }

  /**
   * Moves the baseline recorded for a checkout to the branch it is on now, so a commit or push
   * repeated after a drift was raised goes ahead, and leaves the ledger as it is on a detached
   * HEAD.
   */
  public rebase(checkout: Checkout): void {
    if (checkout.branch === null) {
      return;
    }
    writeRecords(this.#path, {
      ...readRecords(this.#path),
      [checkout.root]: checkout.branch,
    });
  }
}
