import { stdout } from '@larder/node-lib/output/stdout';

import { LocalFindingsHeading } from './local-files.mts';

/**
 * Defines what a validator found, and the sentences its report closes with.
 */
export interface ValidatorReport {
  /**
   * The findings on committed files, any one of which fails the run.
   */
  readonly errors: readonly string[];
  /**
   * The findings on files one machine keeps, which are reported and never fail the run; none where
   * omitted.
   */
  readonly localFindings?: readonly string[];
  /**
   * The lines written ahead of the verdict, whichever way it goes; none where omitted.
   */
  readonly notes?: readonly string[];
  /**
   * The line reporting a clean run; a clean run prints nothing without one.
   */
  readonly success?: string;
  /**
   * The sentence closing a failed run, given how many errors it found.
   */
  readonly summary: (count: number) => string;
}

/**
 * Reports the findings on local files under {@link LocalFindingsHeading}, printing nothing where
 * there are none.
 *
 * @param {readonly string[]} findings The findings on files one machine keeps.
 */
export const reportLocalFindings = (findings: readonly string[]): void => {
  if (findings.length === 0) {
    return;
  }
  stdout.warn(LocalFindingsHeading, { icon: false });
  stdout.warnings(findings);
};

/**
 * Returns the lines a validator's output reports under {@link LocalFindingsHeading}, none where it
 * reports no local finding.
 *
 * @param {string} output Everything the validator printed, its two streams interleaved.
 *
 * @returns {string[]} The local findings, as the validator printed them.
 */
export const localFindingsIn = (output: string): string[] => {
  const lines = output.split('\n');
  const heading = lines.findIndex(line => line.includes(LocalFindingsHeading));
  return heading === -1 ? [] : lines.slice(heading + 1).filter(line => line.trim() !== '');
};

/**
 * Reports a validator's findings, and resolves the exit code its run ends with.
 *
 * @param {ValidatorReport} report What the validator found, and how to word the verdict.
 *
 * @returns {number} 1 when any committed error was found, 0 otherwise.
 */
export const runValidator = ({
  errors,
  localFindings = [],
  notes = [],
  success,
  summary,
}: ValidatorReport): number => {
  for (const note of notes) {
    stdout.muted(`ℹ️  ${note}`);
  }
  if (errors.length > 0) {
    stdout.errors(errors);
    stdout.error(summary(errors.length), { icon: false });
  } else if (success !== undefined) {
    stdout.success(success);
  }
  reportLocalFindings(localFindings);
  return errors.length > 0 ? 1 : 0;
};
