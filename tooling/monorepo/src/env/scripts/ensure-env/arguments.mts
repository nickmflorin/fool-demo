import { collectedValues, Command } from '@larder/node-lib/cli';

import type { EnvironmentMapping } from './ensure.mts';

/**
 * Defines the arguments of the `env:ensure` command once parsed.
 */
export interface EnsureEnvironmentArguments {
  readonly mappings: readonly EnvironmentMapping[];
  readonly scaffold: boolean;
  readonly workspaceName: string;
}

const CommandName = 'env:ensure';

const EnsureEnvironmentCommand = Command.named(CommandName)
  .argument('<workspace>', 'the workspace whose environment file is ensured')
  .option('--scaffold', 'scaffold the environment file')
  .option('--map <mapping>', 'a <file>:<FROM>=<TO> mapping, repeatable', collectedValues)
  .helpOption(false);

const mappingOf = (text: string): EnvironmentMapping | null => {
  const colon = text.lastIndexOf(':');
  const equals = text.indexOf('=', colon);
  if (colon < 1 || equals === -1) {
    return null;
  }
  const mapping = {
    file: text.slice(0, colon),
    from: text.slice(colon + 1, equals),
    to: text.slice(equals + 1),
  };
  return mapping.from === '' || mapping.to === '' ? null : mapping;
};

/**
 * Parses the arguments of the `env:ensure` command, or returns null when they are malformed.
 *
 * A `--map` value is split into its file and its mapping at the last colon.
 */
export const parseEnsureEnvironmentArguments = (
  argv: readonly string[],
): EnsureEnvironmentArguments | null => {
  const { data, error } = EnsureEnvironmentCommand.parseArguments(argv);
  if (error !== undefined) {
    return null;
  }
  const parsed = (data.options.map ?? []).map(mappingOf);
  const mappings = parsed.filter(mapping => mapping !== null);
  if (mappings.length !== parsed.length) {
    return null;
  }
  return {
    mappings,
    scaffold: data.options.scaffold === true,
    workspaceName: data.positionals[0],
  };
};
