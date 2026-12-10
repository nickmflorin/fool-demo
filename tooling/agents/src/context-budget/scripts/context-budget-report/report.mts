/**
 * Measures the context an agent loads before reading code, and prints the figures, how they differ
 * from `context-budget.ledger.yaml`, and any limit `context-budget.config.yaml` sets that a figure
 * passes.
 *
 * The report fails nothing, and whether every rule is measured at all is left to the check
 * `yarn rules:reach:check`. Only `--record` writes the ledger, and the Context Ledger workflow is
 * its one caller: the committed ledger is recorded on main alone, so a run anywhere else reports
 * how the figures differ from it and leaves the file as it is.
 *
 * Arguments:
 * - `--record`: writes the ledger.
 * - `--verbose`: also lists the always-on and universal rule files one by one, with their tokens.
 *
 * @example
 * yarn context-budget:report
 *
 * @example
 * yarn context-budget:report --verbose
 *
 * @example
 * yarn context-budget:record
 */
import { writeFileSync } from 'node:fs';

import { stdout } from '@larder/node-lib/output/stdout';
import type { BoundableField } from '@tooling/monorepo/config/context-budget';
import { ConfigKeys, MeasurementField } from '@tooling/monorepo/config/context-budget';
import type { IRepository } from '@tooling/monorepo/model';

import type { Config } from '../../load-config.mts';
import type { Measurement } from '../../measure.mts';

import { evaluate } from '../../evaluate.mts';
import { ledgerPath, readLedgerText, renderLedger } from '../../ledger/file.mts';
import { driftReport, ledgerOf } from '../../ledger/report.mts';
import { ConfigFileName, readConfig } from '../../load-config.mts';
import { tokens } from '../../measure.mts';

/**
 * Defines one run of the report, as the command line spells it.
 */
export interface ReportOptions {
  /**
   * Whether the run writes the ledger.
   */
  readonly record: boolean;
  readonly repository: IRepository;
  /**
   * Whether the always-on and universal rule files are listed one by one.
   */
  readonly verbose: boolean;
}

export const reportOptionsOf = (
  args: readonly string[],
  repository: IRepository,
): ReportOptions => ({
  record: args.includes('--record'),
  repository,
  verbose: args.includes('--verbose'),
});

const figureLine = (measured: Measurement, config: Config, field: BoundableField): string => {
  const key = ConfigKeys[field];
  const figure = `${key.padEnd(24)} ~${String(measured.tokens[field]).padStart(6)}`;
  const bound = config.limits[key];
  return bound === undefined ? figure : `${figure} / ${String(bound.limit).padStart(6)}`;
};

export const reportLines = (measured: Measurement, config: Config, verbose: boolean): string[] => [
  figureLine(measured, config, MeasurementField.AlwaysOn),
  figureLine(measured, config, MeasurementField.Universal),
  `${'scoped rules'.padEnd(24)} ~${String(measured.tokens[MeasurementField.Scoped]).padStart(6)}`,
  figureLine(measured, config, MeasurementField.Total),
  '\nper file type — always-on + universal + the rules a path of that type attaches:',
  ...measured.types.map(
    type =>
      `  ${type.path.padEnd(38)} ~${String(type.tokens).padStart(6)} tokens  ` +
      `${String(type.rules.length).padStart(2)} rules`,
  ),
  `\n${figureLine(measured, config, MeasurementField.PerFileType)}`,
  '\nplan tier — paid once, when a design document starts:',
  figureLine(measured, config, MeasurementField.PlanTier),
  figureLine(measured, config, MeasurementField.PlanStart),
  figureLine(measured, config, MeasurementField.PlanStartWithSignals),
  ...(verbose
    ? [
        ...measured.entries[MeasurementField.AlwaysOn],
        ...measured.entries[MeasurementField.Universal],
      ].map(entry => `  ${entry.path.padEnd(52)} ~${tokens(entry.bytes)} tokens`)
    : []),
];

/**
 * Measures the corpus, writes the ledger when recording, and prints what it found.
 *
 * A disabled budget measures and writes nothing, `--record` included, because the switch exists so
 * that no invocation does anything.
 */
export const runReport = (options: ReportOptions): void => {
  const config = readConfig(options.repository.root);
  if (!config.isEnabled) {
    stdout.warn(`The context budget is disabled in ${ConfigFileName}. Nothing was measured.`);
    return;
  }

  const { breaches, measured } = evaluate(options.repository, config);
  const committed = readLedgerText(options.repository.root);
  const ledger = ledgerOf(measured);
  const rendered = renderLedger(ledger);
  if (options.record) {
    writeFileSync(ledgerPath(options.repository.root), rendered);
  }

  for (const line of reportLines(measured, config, options.verbose)) {
    stdout.log(line);
  }
  if (committed !== rendered) {
    stdout.log(`\n${driftReport(committed, ledger, { isWritten: options.record }).join('\n')}`);
  }
  stdout.warnings(breaches);
  if (measured.unreached.length > 0) {
    stdout.warn(
      `The per-file-type figures leave out ${measured.unreached.join(', ')}, which no ` +
        'representative path reaches; `yarn rules:reach:check` fails on it.',
    );
  }
  stdout.success(options.record ? 'context budget recorded' : 'context budget measured');
};
