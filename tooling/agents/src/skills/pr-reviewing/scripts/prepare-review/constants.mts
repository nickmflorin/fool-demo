import { stdout } from '@larder/node-lib/output/stdout';

/**
 * Defines the writers a usage error and the help text are reported to.
 */
export const UsageReporter = Object.freeze({
  error: (text: string) => stdout.error(text),
  out: (text: string) => stdout.write(text),
});

/**
 * Defines the exit statuses the command ends with.
 */
export const ExitStatus = Object.freeze({
  Failed: 1,
  Succeeded: 0,
} as const);

export type ExitStatus = (typeof ExitStatus)[keyof typeof ExitStatus];

/**
 * Defines the name the command is declared under and reports its failures with.
 */
export const CommandName = 'prepare-review';
