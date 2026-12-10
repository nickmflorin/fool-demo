import type { ArgumentsError } from '@larder/node-lib/cli';
import { commaList, Command, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { PlanPart, PlanScaffoldKind } from '@tooling/monorepo/config/plans';
import type { PlanScaffoldRequest } from '@tooling/monorepo/model';

const kindOf = (value: string): PlanScaffoldKind => {
  const kinds = Object.values(PlanScaffoldKind);
  const kind = kinds.find(candidate => candidate === value);
  if (kind === undefined) {
    throw new InvalidArgumentError(`it is one of ${kinds.join(', ')}`);
  }
  return kind;
};

const partsOf = (value: string, previous?: readonly PlanPart[]): PlanPart[] => {
  const parts = Object.values(PlanPart);
  return [
    ...(previous ?? []),
    ...commaList(value).map(item => {
      const part = parts.find(candidate => candidate === item);
      if (part === undefined) {
        throw new InvalidArgumentError(`each part is one of ${parts.join(', ')}`);
      }
      return part;
    }),
  ];
};

const positiveIntegerOf = (value: string): number => {
  const integer = Number(value);
  if (!Number.isInteger(integer) || integer <= 0) {
    throw new InvalidArgumentError('it is a positive integer');
  }
  return integer;
};

const ScaffoldCommand = Command.named('scaffold')
  .argument('<kind>', 'the kind of document', kindOf)
  .argument('<slug>', 'the lowercase hyphen-case subject of the document')
  .requiredOption('--title <title>', 'the title of the document')
  .option('--issue <number>', 'the issue of the work', positiveIntegerOf)
  .option('--part <parts>', 'an optional part a plan starts with, repeatable', partsOf);

/**
 * Parses the scaffold command line into the request it makes, less the time it is made at.
 */
export const parseScaffoldArguments = (
  argv: readonly string[],
): Result<Omit<PlanScaffoldRequest, 'now'>, ArgumentsError> => {
  const { data, error } = ScaffoldCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  return {
    data: {
      issue: data.options.issue ?? null,
      kind: data.positionals[0],
      parts: [...new Set(data.options.part ?? [])],
      slug: data.positionals[1],
      title: data.options.title,
    },
  };
};
