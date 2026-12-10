import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { hashObject } from '@tooling/github/git/files';
import { shellQuote } from '@tooling/lib/shell';

import type { CheckOutput } from './buffered-output.mts';
import type { CheckOutputOptions, FileCheck, Session } from './types.mts';
import type { FileEntry, FileOutcome } from './verdicts.mts';
import type { FileRecord } from '../../ledger.mts';

import {
  fileStateOf,
  fixMovesTypes,
  readFileRecord,
  recordFixerRewrite,
  writeFileRecord,
} from '../../ledger.mts';

import { prettierIgnoreFlags } from './checkout.mts';
import { runCommand } from './execute.mts';
import { isFileCheck, logPathOf, logsDirectoryOf } from './records.mts';
import { safeName } from './strings.mts';
import { isProgramFreeFix, lintOutcomeOf, readVerdicts } from './verdicts.mts';

interface FixRun {
  readonly check: FileCheck;
  readonly failing: readonly FileEntry[];
  readonly output: CheckOutput;
  readonly previous: ReadonlyMap<string, FileRecord | null>;
  readonly root: string;
}

const fixFormat = async ({ check, failing, root }: FixRun): Promise<Map<string, FileOutcome>> => {
  const exitCode = await runCommand({
    command:
      `node_modules/.bin/prettier --write ${prettierIgnoreFlags(root)} --ignore-unknown ` +
      failing.map(entry => shellQuote(entry.path)).join(' '),
    log: logPathOf({ id: `fix:${check.id}`, root }),
    root,
  });
  return new Map(
    failing.map((entry): [string, FileOutcome] => [
      entry.path,
      {
        blockingRules: [],
        status: exitCode === 0 ? 'pass' : 'fail',
        typeAwareMessages: 0,
        typeAwareRules: [],
      },
    ]),
  );
};

const fixLint = async ({
  check,
  failing,
  output,
  previous,
  root,
}: FixRun): Promise<Map<string, FileOutcome>> => {
  const outcomes = new Map<string, FileOutcome>();
  const groups = [
    {
      entries: failing.filter(entry => isProgramFreeFix(previous.get(entry.path) ?? null)),
      flags: ' --fix --program-free',
      name: 'program-free',
    },
    {
      entries: failing.filter(entry => !isProgramFreeFix(previous.get(entry.path) ?? null)),
      flags: ' --fix',
      name: 'full',
    },
  ].filter(group => group.entries.length > 0);
  for (const group of groups) {
    const report = join(logsDirectoryOf(root), `${safeName(check.id)}.fix-${group.name}.json`);
    rmSync(report, { force: true });
    output.heading(`fix ${check.id}: ${group.entries.length} file(s), ${group.name}`);
    await runCommand({
      command: check.commandFor(
        group.entries.map(entry => entry.path),
        { flags: group.flags, report },
      ),
      log: logPathOf({ id: `fix:${check.id}:${group.name}`, root }),
      root,
    });
    const verdicts = readVerdicts(report);
    for (const entry of group.entries) {
      outcomes.set(entry.path, lintOutcomeOf(verdicts[entry.path]));
    }
  }
  return outcomes;
};

const dropPlanAfterFixer = (session: Session): void => {
  session.planned.invalidate();
};

/**
 * Applies a fixer to the files one file-scoped check last failed, then records each file under the
 * key the rewrite left it with, and settles with a nonzero status where a file still fails or the
 * check has no fixer.
 */
export const fixCheck = async (
  id: string,
  session: Session,
  { output = stdout }: CheckOutputOptions = {},
): Promise<number> => {
  const { root } = session;
  const { plan } = session.planned.current();
  const check = plan.allChecks.find(candidate => candidate.id === id);
  if (check === undefined || !isFileCheck(check) || check.fileFamily === 'spelling') {
    output.error(
      `fix takes prettier:changed or a lint check in the plan; ${id} is neither — spelling has ` +
        'no fixer, so an unknown word is resolved by hand',
    );
    return 2;
  }
  const family = check.fileFamily;
  const failing = check.files.filter(
    entry => fileStateOf(readFileRecord(root, family, entry.path), entry.key) === 'fail',
  );
  if (failing.length === 0) {
    output.warn(`nothing in ${id} has a current failure to fix; run it first`);
    return 0;
  }
  mkdirSync(logsDirectoryOf(root), { recursive: true });
  const previous = new Map(
    failing.map(entry => [entry.path, readFileRecord(root, family, entry.path)]),
  );
  const run: FixRun = { check, failing, output, previous, root };
  const outcomes = family === 'format' ? await fixFormat(run) : await fixLint(run);
  for (const entry of failing) {
    if (!fixMovesTypes(previous.get(entry.path)?.blockingRules ?? [])) {
      recordFixerRewrite(root, entry.key.blob, hashObject(root, entry.path));
    }
  }
  dropPlanAfterFixer(session);
  const after = session.planned.current().plan.allChecks.find(candidate => candidate.id === id);
  const keyAfter = new Map((after?.files ?? []).map(entry => [entry.path, entry.key]));
  const at = new Date().toISOString();
  for (const entry of failing) {
    const key = keyAfter.get(entry.path);
    const outcome = outcomes.get(entry.path);
    if (key === undefined || outcome === undefined) {
      continue;
    }
    writeFileRecord(root, { ...key, ...outcome, at, family, path: entry.path });
  }
  const remaining = failing.filter(entry => outcomes.get(entry.path)?.status !== 'pass');
  const fixedCount = failing.length - remaining.length;
  const summary = `fixed ${fixedCount} of ${failing.length} file(s) in ${id}`;
  if (remaining.length === 0) {
    output.success(summary);
    return 0;
  }
  output.error(`${summary}; still failing, to resolve by hand:`);
  output.write(
    remaining
      .map(entry => `  ${entry.path}  ${outcomes.get(entry.path)?.blockingRules.join(', ') ?? ''}`)
      .join('\n'),
  );
  return 1;
};
