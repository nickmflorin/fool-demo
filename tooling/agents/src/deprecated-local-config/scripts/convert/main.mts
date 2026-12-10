import { Command, exitStatusOf } from '@larder/node-lib/cli';
import { DryRunFlag } from '@tooling/monorepo/model';

import type { ConvertEnvironment } from './types.mts';

const ConvertCommandLine = Command.named('deprecated-local-config:convert').option(
  DryRunFlag,
  'print what the conversion would write, delete and drop, and change nothing',
);

/**
 * Runs the conversion command over its arguments and the local settings it was given, and returns
 * the exit status.
 */
export const main = (argv: readonly string[], { config, output }: ConvertEnvironment): number => {
  const { data, error } = ConvertCommandLine.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => output.error(text),
      out: text => output.log(text),
    });
  }
  if (config.isClear) {
    output.log('No local settings are in a deprecated form, so there is nothing to convert.');
    return 0;
  }
  if (data.options.dryRun === true) {
    if (config.plan.error !== undefined) {
      output.error(config.plan.error.message);
      return 1;
    }
    output.log(config.plan.data.dryRunText);
    return 0;
  }
  const converted = config.convert();
  if (converted.error !== undefined) {
    output.error(converted.error.message);
    return 1;
  }
  output.log(converted.data.reportText);
  return 0;
};
