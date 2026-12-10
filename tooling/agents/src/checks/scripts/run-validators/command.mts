import { mapConcurrently } from '@tooling/lib/concurrency';
import { LocalFindingsHeading } from '@tooling/lib/local-files';
import type { RunCommandAsync } from '@tooling/lib/processes';
import { localFindingsIn } from '@tooling/lib/validator';
import { RepositoryValidators } from '@tooling/monorepo/config/checks';
import { isRepositoryValidator } from '@tooling/monorepo/model/checks';

export interface RunValidatorsOptions {
  /**
   * The most validators run at once.
   */
  readonly limit: number;
  /**
   * The validators the command was given by name, every one running where it was given none.
   */
  readonly names?: readonly string[];
  readonly root: string;
  /**
   * The function each validator runs through, which a test replaces.
   */
  readonly run: RunCommandAsync;
}

/**
 * Defines the lines the command prints and the code it exits with, which is 2 where it was given a
 * name no repository validator carries and ran nothing.
 */
export interface ValidatorsVerdict {
  readonly code: 0 | 1 | 2;
  readonly lines: readonly string[];
}

const localSectionOf = (
  passed: readonly { readonly output: string; readonly validator: string }[],
): string[] => {
  const sections = passed.flatMap(({ output, validator }) => {
    const findings = localFindingsIn(output);
    return findings.length === 0 ? [] : [`${validator}:`, ...findings];
  });
  return sections.length === 0 ? [] : [LocalFindingsHeading, ...sections];
};

/**
 * Runs the validators in parallel, at most `limit` at a time, and composes the verdict, reporting
 * what each one found in a local file without letting it fail the run.
 */
export const runValidators = async ({
  limit,
  names = [],
  root,
  run,
}: RunValidatorsOptions): Promise<ValidatorsVerdict> => {
  if (!names.every(isRepositoryValidator)) {
    return {
      code: 2,
      lines: [
        'validators names no repository validator: ' +
          `${names.filter(name => !isRepositoryValidator(name)).join(', ')}. The validators are ` +
          `${RepositoryValidators.join(', ')}.`,
      ],
    };
  }
  const validators = names.length === 0 ? RepositoryValidators : names;
  const results = await mapConcurrently(
    validators,
    async validator => ({ validator, ...(await run(['yarn', validator], root)) }),
    { limit },
  );
  const failed = results.filter(({ status }) => status !== 0);
  const total = String(validators.length);
  const localLines = localSectionOf(results.filter(({ status }) => status === 0));
  if (failed.length === 0) {
    return { code: 0, lines: [`${total} validators passed.`, ...localLines] };
  }
  return {
    code: 1,
    lines: [
      ...failed.flatMap(({ output, status, validator }) => [
        `${validator} exited ${status === null ? 'without starting' : String(status)}:`,
        output.trimEnd(),
      ]),
      ...localLines,
      `${String(failed.length)} of ${total} validators failed: ` +
        failed.map(({ validator }) => validator).join(', '),
    ],
  };
};
