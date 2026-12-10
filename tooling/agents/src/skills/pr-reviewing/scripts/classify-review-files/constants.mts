import { stdout } from '@larder/node-lib/output/stdout';

/**
 * Defines the writers a usage error and the help text are reported to.
 */
export const UsageReporter = Object.freeze({
  error: (text: string) => stdout.error(text),
  out: (text: string) => stdout.write(text),
});

/**
 * Defines the exit statuses the script ends with.
 */
export const ExitStatus = Object.freeze({
  Failed: 1,
  Succeeded: 0,
} as const);

export type ExitStatus = (typeof ExitStatus)[keyof typeof ExitStatus];

/**
 * Defines the pattern of the whole number of bytes a size flag takes.
 */
export const ByteCountPattern = /^\d+$/u;
