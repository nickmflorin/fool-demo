import { stdout } from '@larder/node-lib/output/stdout';

/**
 * Defines the streams the `prepare-run` command writes a usage error and its help text to.
 */
export const UsageReporter = Object.freeze({
  error: (text: string) => stdout.error(text),
  out: (text: string) => stdout.write(text),
});

/**
 * Defines the statuses the `prepare-run` command exits with.
 */
export const ExitStatus = Object.freeze({
  Failed: 1,
  Succeeded: 0,
} as const);

export type ExitStatus = (typeof ExitStatus)[keyof typeof ExitStatus];

/**
 * Defines the name the command line declares and every failure line opens on.
 */
export const CommandName = 'prepare-run';
