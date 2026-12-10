import { z } from 'zod';
import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { InvalidFileError } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';

import type { FileKey, FileRecord } from '../../ledger.mts';

/**
 * Defines one file a file-scoped check covers, and the key its result is recorded under.
 */
export interface FileEntry {
  readonly key: FileKey;
  readonly path: string;
}

/**
 * Defines each file's verdict in the report the lint delta writes, which the ledger records.
 */
const VerdictsSchema = z.record(
  z.string(),
  z.object({
    blockingRules: z.array(z.string()),
    typeAwareMessages: z.number().int().nonnegative(),
    typeAwareRules: z.array(z.string()),
  }),
);

/**
 * Defines each file's verdict in the report the lint delta writes, by repository-relative path.
 */
export type Verdicts = z.infer<typeof VerdictsSchema>;

/**
 * Defines the part of a file's record a run decides, beside the key the plan computed.
 */
export type FileOutcome = Pick<
  FileRecord,
  'blockingRules' | 'status' | 'typeAwareMessages' | 'typeAwareRules'
>;

/**
 * Reads the verdicts a lint-delta run wrote, or none where it wrote no report or one that does not
 * match the schema, which it warns about.
 */
export const readVerdicts = (report: string): Verdicts => {
  const verdicts = readJsonFile(report, { schema: VerdictsSchema });
  if (verdicts.error instanceof InvalidFileError) {
    stdout.warn(`${report} does not match the verdict schema: ${messageOf(verdicts.error.cause)}`);
    return {};
  }
  if (verdicts.error !== undefined) {
    throw verdicts.error;
  }
  return verdicts.data ?? {};
};

/**
 * Reads the outcome of one lint-delta file from its verdict.
 *
 * A file the report does not name failed, because the run ended before it could say otherwise.
 */
export const lintOutcomeOf = (verdict: undefined | Verdicts[string]): FileOutcome =>
  verdict === undefined
    ? { blockingRules: [], status: 'fail', typeAwareMessages: 0, typeAwareRules: [] }
    : { ...verdict, status: verdict.blockingRules.length === 0 ? 'pass' : 'fail' };

/**
 * Attributes a Prettier or CSpell run's failure to the files its log names.
 *
 * Both tools print each offending file by its repository-relative path, so a file the log does not
 * name passed. A failed run whose log names none of them failed for a reason no file owns, and
 * every file is held failed rather than passed on the strength of a run that did not finish.
 *
 * CSpell opens a finding's line with `<path>:` and Prettier ends one with ` <path>`, so a path is
 * matched only there, where one path cannot sit inside a longer one.
 */
export const failedByLog = (
  entries: readonly FileEntry[],
  exitCode: number,
  log: string,
): ReadonlySet<string> => {
  if (exitCode === 0) {
    return new Set();
  }
  const lines = log.split('\n');
  const named = entries.filter(entry =>
    lines.some(line => line.startsWith(`${entry.path}:`) || line.endsWith(` ${entry.path}`)),
  );
  return new Set((named.length > 0 ? named : entries).map(entry => entry.path));
};

/**
 * Answers whether a failing lint file may be fixed without a type program: every blocking finding
 * came from a rule that needs none, and no finding of any kind came from one that does.
 *
 * A fixer rewrites layout and order without moving a type, so a file the type-aware rules had
 * nothing to say about before the fix has nothing after it, and building the program to confirm
 * that is the cost the fast path exists to skip.
 */
export const isProgramFreeFix = (record: FileRecord | null): boolean =>
  record !== null && record.typeAwareRules.length === 0 && record.typeAwareMessages === 0;
