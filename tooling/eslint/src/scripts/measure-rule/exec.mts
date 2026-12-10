#!/usr/bin/env node
/**
 * Prints one JSON census report of an ESLint rule's findings in the workspace it runs in.
 *
 * The `eslint:rule-census` script runs it once per workspace, and it is never run by hand.
 *
 * Arguments:
 *
 * - `<ruleId>`: the rule to count
 *
 * @example
 * node tooling/eslint/src/scripts/measure-rule/exec.mts larder/no-finite-set-branching
 */
import { relative } from 'node:path';

import { ESLint } from 'eslint';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { isLocalPath } from '@tooling/github/git';
import { RuleCensus } from '@tooling/monorepo/model';

const measureDirectory = async (ruleId: string): Promise<void> => {
  const cwd = process.cwd();
  const root = workTreeRootOf(cwd);
  const eslint = new ESLint({
    cwd,
    errorOnUnmatchedPattern: false,
    ruleFilter: ({ ruleId: reportedRuleId }) => reportedRuleId === ruleId,
    warnIgnored: false,
  });
  const results = (await eslint.lintFiles(['.'])).filter(
    result => !isLocalPath(relative(root, result.filePath), { cwd: root }),
  );
  const configuredSeverity = await RuleCensus.sampledSeverityOf({
    configOf: filePath => eslint.calculateConfigForFile(filePath),
    filePaths: results.map(result => result.filePath),
    ruleId,
  });
  process.stdout.write(
    JSON.stringify({
      configuredSeverity,
      results: results.map(result => ({ filePath: result.filePath, messages: result.messages })),
    }),
  );
};

const ruleId = process.argv.at(2);

if (ruleId === undefined) {
  process.stderr.write('Usage: measure-rule <ruleId>\n');
  process.exitCode = 2;
} else {
  await measureDirectory(ruleId);
}
