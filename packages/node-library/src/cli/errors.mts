import { CommanderError } from '@commander-js/extra-typings';

const HelpCode = Object.freeze({
  Help: 'commander.help',
  HelpDisplayed: 'commander.helpDisplayed',
  Version: 'commander.version',
} as const);

type HelpCode = (typeof HelpCode)[keyof typeof HelpCode];

const HelpCodes = Object.values(HelpCode);

const isHelpCode = (code: string): code is HelpCode => HelpCodes.includes(code as HelpCode);

const CommanderMessagePrefix = /^error: /;

/**
 * Defines whether a failed argument parse was a request for help or invalid input.
 */
export const ArgumentsErrorKind = Object.freeze({
  /**
   * A request for help or the version, which arrives as a returned error rather than as parsed
   * arguments.
   */
  Help: 'help',
  Invalid: 'invalid',
} as const);

export type ArgumentsErrorKind = (typeof ArgumentsErrorKind)[keyof typeof ArgumentsErrorKind];

/**
 * Describes what an {@link ArgumentsError} is built from.
 */
export interface ArgumentsErrorConfig {
  readonly cause?: unknown;
  readonly detail: string;
  readonly kind: ArgumentsErrorKind;
}

interface FromCommanderOptions {
  readonly written: string;
}

/**
 * Reports a command line parse which did not produce arguments, either because help was requested
 * or because the input was invalid.
 *
 * It extends `Error` directly: this package is imported by the tooling workspaces and cannot import
 * their `ToolingError` base.
 */
export class ArgumentsError extends Error {
  public readonly kind: ArgumentsErrorKind;

  public constructor(config: ArgumentsErrorConfig) {
    super(config.detail, config.cause === undefined ? undefined : { cause: config.cause });
    this.name = 'ArgumentsError';
    this.kind = config.kind;
  }

  /**
   * Builds the error for a commander exit: a help or version request that exits with status 0
   * becomes the {@link ArgumentsErrorKind.Help} kind carrying the output written before the exit.
   * Every other commander error, a help code with a non-zero exit included, becomes the {@link
   * ArgumentsErrorKind.Invalid} kind, carrying commander's message with its leading `error: `
   * removed or, for a help code, the written output where there is any.
   */
  public static fromCommander(
    error: CommanderError,
    { written }: FromCommanderOptions,
  ): ArgumentsError {
    const message = error.message.replace(CommanderMessagePrefix, '');

    if (!isHelpCode(error.code)) {
      return new ArgumentsError({
        cause: error,
        detail: message,
        kind: ArgumentsErrorKind.Invalid,
      });
    }
    return error.exitCode === 0
      ? new ArgumentsError({ cause: error, detail: written, kind: ArgumentsErrorKind.Help })
      : new ArgumentsError({
          cause: error,
          detail: written || message,
          kind: ArgumentsErrorKind.Invalid,
        });
  }
}

/**
 * Reports an exit that commander requested, so a command can tell it apart from an error its own
 * code throws.
 */
export class CliError extends CommanderError {
  public static of(error: CommanderError): CliError {
    return new CliError(error.exitCode, error.code, error.message);
  }
}
