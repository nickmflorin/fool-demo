#!/usr/bin/env node
/**
 * Renders a saved ESLint `--format json` report the way the lint digest formatter renders a run.
 *
 * An option left out takes its value from the environment variable the formatter reads. A missing
 * report prints a note and exits 0, and a report that cannot be read exits 2.
 *
 * Arguments:
 * - `<report.json>`: the saved report to render; required.
 * - `--threshold <n|none>`: the number of warnings a rule may carry before it is condensed, or
 *   `none` to list every warning.
 * - `--all`: lists every warning, as `--threshold none` does.
 * - `--expand-rule <id>`: lists one rule's warnings in full; repeatable.
 * - `--expand-area <prefix>`: lists the warnings under an area or path prefix in full; repeatable.
 * - `--area-depth <n>`: the number of leading directories that name an area.
 * - `--area-root <dir>`: the directory areas are measured from; the current directory by default.
 * - `--changed-lines <file>`: the changed-lines document, whose lines' warnings get a section of
 *   their own.
 * - `--markdown <file>`: also appends a markdown summary to the file.
 *
 * @example
 * yarn workspace api exec eslint-report eslint-report.json
 *
 * @example
 * eslint-report eslint-report.json --threshold 25
 *
 * @example
 * eslint-report eslint-report.json --all
 *
 * @example
 * eslint-report eslint-report.json --expand-rule larder/no-process-env --expand-rule no-var
 *
 * @example
 * eslint-report eslint-report.json --expand-area src/model
 *
 * @example
 * eslint-report eslint-report.json --area-depth 3
 *
 * @example
 * eslint-report services/api/eslint-report.json --area-root services/api
 *
 * @example
 * eslint-report eslint-report.json --changed-lines changed-lines.json
 *
 * @example
 * eslint-report eslint-report.json --markdown "$GITHUB_STEP_SUMMARY"
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { workTreeRootOf } from '@tooling/github/checkouts';
import { Repository } from '@tooling/monorepo/model';

import type { RawSettings } from '../formatter/options.mts';

import {
  ListAllThreshold,
  rawSettingOf,
  rawSettingsOfEnvironment,
  settingsOf,
  textOf,
} from '../formatter/options.mts';
import { isColorEnabled, renderReport } from '../formatter/render.mts';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  args: process.argv.slice(2),
  options: {
    all: { type: 'boolean' },
    'area-depth': { type: 'string' },
    'area-root': { type: 'string' },
    'changed-lines': { type: 'string' },
    'expand-area': { multiple: true, type: 'string' },
    'expand-rule': { multiple: true, type: 'string' },
    markdown: { type: 'string' },
    threshold: { type: 'string' },
  },
});

const cwd = process.cwd();
const reportPath = positionals.length === 1 ? positionals.at(0) : undefined;

if (reportPath === undefined) {
  process.stderr.write('Usage: eslint-report <report.json> [options]\n');
  process.exitCode = 2;
} else if (existsSync(resolve(cwd, reportPath))) {
  const root = workTreeRootOf(cwd);
  const read = Repository.at(root, { cwd }).readLintReport(resolve(cwd, reportPath));
  if (read.error === undefined) {
    const environment = rawSettingsOfEnvironment(
      process.env,
      resolve(cwd, values['area-root'] ?? '.'),
    );
    const raw: RawSettings = {
      areaDepth: rawSettingOf('--area-depth', values['area-depth']) ?? environment.areaDepth,
      areaRoot: environment.areaRoot,
      changedLines: textOf(values['changed-lines']) ?? environment.changedLines,
      expandAreas: values['expand-area'] ?? environment.expandAreas,
      expandRules: values['expand-rule'] ?? environment.expandRules,
      markdownFile: textOf(values.markdown) ?? environment.markdownFile,
      threshold:
        (values.all === true ? rawSettingOf('--all', ListAllThreshold) : null) ??
        rawSettingOf('--threshold', values.threshold) ??
        environment.threshold,
    };
    process.stdout.write(
      renderReport({
        color: isColorEnabled(process.env, process.stdout.isTTY === true),
        cwd,
        report: read.data,
        root,
        settings: settingsOf(raw, cwd),
      }),
    );
  } else {
    process.stderr.write(`eslint-report: ${read.error.message}\n`);
    process.exitCode = 2;
  }
} else {
  process.stderr.write(`eslint-report: no report at ${reportPath}, so there is nothing to show\n`);
}
