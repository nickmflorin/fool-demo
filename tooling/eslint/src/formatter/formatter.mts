import { workTreeRootOf } from '@tooling/github/checkouts';
import { LintReportSchema, Repository } from '@tooling/monorepo/model';

import type { ESLint } from 'eslint';

import { rawSettingsOfEnvironment, settingsOf } from './options.mts';
import { isColorEnabled, renderReport } from './render.mts';

const formatLintResults: ESLint.FormatterFunction = (results, context) => {
  const root = workTreeRootOf(context.cwd);
  return renderReport({
    color: isColorEnabled(process.env, process.stdout.isTTY === true),
    cwd: context.cwd,
    report: Repository.at(root, { cwd: context.cwd }).lintReport(LintReportSchema.parse(results)),
    root,
    settings: settingsOf(rawSettingsOfEnvironment(process.env, context.cwd), context.cwd),
  });
};

// eslint-disable-next-line import-x/no-default-export -- ESLint loads a formatter's default export.
export default formatLintResults;
