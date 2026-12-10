import { spawnSync } from 'node:child_process';

import type { SpawnSyncReturns } from 'node:child_process';

/**
 * Defines the ceiling on the stdout one command may produce.
 *
 * The function `spawnSync` buffers 1 MiB by default, and a listing of the tracked set crosses that,
 * since each `ls-files -s` entry carries a mode and an object id beside its path. Past the ceiling
 * Node kills the child with `ENOBUFS`, leaving a null status and an empty stderr that name no
 * cause.
 */
export const OutputByteCeiling = 256 * 1024 * 1024;

/**
 * Defines the executables this module runs.
 */
export type Command = 'gh' | 'git';

/**
 * Defines how a command is run: where, with what set in its environment, and what it is fed.
 */
export interface CommandOptions {
  readonly cwd: string;
  /**
   * The variables set over the inherited environment. Where the member is absent, the command
   * inherits the environment whole.
   */
  readonly env?: Readonly<Partial<Record<string, string>>>;
  readonly input?: string;
  /**
   * The ceiling on the stdout the command may produce, {@link OutputByteCeiling} where absent.
   */
  readonly maxBuffer?: number;
  /**
   * The milliseconds the command may run before it is killed, unbounded where absent.
   */
  readonly timeout?: number;
}

/**
 * Defines how a command whose output is read as bytes is run, which may also be fed bytes.
 */
export interface ByteCommandOptions extends Omit<CommandOptions, 'input'> {
  readonly input?: Buffer | string;
}

/**
 * Defines the command a {@link CommandError} reports, and why it failed.
 */
export interface FailedCommand {
  readonly args: readonly string[];
  readonly command: Command;
  /**
   * The text the command printed to stderr, or the reason it never ran or never finished.
   */
  readonly detail: string;
  /**
   * The exit status, or null where the command was never spawned or was killed.
   */
  readonly status: null | number;
  /**
   * The text the command printed to stdout before it exited non-zero, empty where it never ran or
   * never finished.
   */
  readonly stdout: string;
}

/**
 * Thrown when a `git` or `gh` command exits non-zero, cannot be spawned, or is killed.
 */
export class CommandError extends Error {
  public readonly args: readonly string[];
  public readonly command: Command;
  /**
   * The text the command printed to stderr, or the reason it never ran or never finished.
   */
  public readonly detail: string;
  /**
   * The exit status, or null where the command was never spawned or was killed.
   */
  public readonly status: null | number;
  /**
   * The text the command printed to stdout before it exited non-zero, which `gh` fills with an
   * answer it could still give, empty where the command never ran or never finished.
   */
  public readonly stdout: string;

  constructor({ args, command, detail, status, stdout }: FailedCommand, options?: ErrorOptions) {
    super(`${command} ${args.join(' ')} failed: ${detail}`, options);
    this.name = 'CommandError';
    this.args = args;
    this.command = command;
    this.detail = detail;
    this.status = status;
    this.stdout = stdout;
  }
}

const spawnOptionsOf = ({ cwd, env, input, maxBuffer, timeout }: ByteCommandOptions) => ({
  cwd,
  env: env === undefined ? undefined : { ...process.env, ...env },
  input,
  maxBuffer: maxBuffer ?? OutputByteCeiling,
  timeout,
});

const run = (
  command: Command,
  args: readonly string[],
  options: CommandOptions,
): SpawnSyncReturns<string> =>
  spawnSync(command, [...args], { ...spawnOptionsOf(options), encoding: 'utf8' });

const failureOf = (
  command: Command,
  args: readonly string[],
  result: SpawnSyncReturns<Buffer> | SpawnSyncReturns<string>,
): CommandError | null => {
  if (result.error !== undefined) {
    return new CommandError(
      { args, command, detail: result.error.message, status: result.status, stdout: '' },
      { cause: result.error },
    );
  }
  if (result.status !== 0) {
    const stderr = result.stderr.toString().trim();
    return new CommandError({
      args,
      command,
      detail: stderr === '' ? `exit status ${String(result.status)}` : stderr,
      status: result.status,
      stdout: result.stdout.toString(),
    });
  }
  return null;
};

const outputOf = (command: Command, args: readonly string[], options: CommandOptions): string => {
  const result = run(command, args, options);
  const failure = failureOf(command, args, result);
  if (failure !== null) {
    throw failure;
  }
  return result.stdout;
};

const outputOrNull = (
  command: Command,
  args: readonly string[],
  options: CommandOptions,
): null | string => {
  const result = run(command, args, options);
  return failureOf(command, args, result) === null ? result.stdout : null;
};

/**
 * Runs `git` and returns its stdout.
 *
 * @param {readonly string[]} args The arguments after the executable.
 * @param {CommandOptions} options Where it runs, and what it is given.
 *
 * @throws {CommandError} If git exits non-zero, cannot be spawned, or is killed.
 *
 * @returns {string} The stdout, untrimmed.
 */
export const git = (args: readonly string[], options: CommandOptions): string =>
  outputOf('git', args, options);

/**
 * Runs `git` and returns its stdout, or null where it exits non-zero, cannot be spawned, or is
 * killed.
 *
 * @param {readonly string[]} args The arguments after the executable.
 * @param {CommandOptions} options Where it runs, and what it is given.
 *
 * @returns {null | string} The stdout, untrimmed, or null.
 */
export const gitOrNull = (args: readonly string[], options: CommandOptions): null | string =>
  outputOrNull('git', args, options);

/**
 * Runs `git` and returns its stdout as the bytes git printed, undecoded.
 *
 * A caller reading object contents by the sizes git reports, as `cat-file --batch` prints them,
 * needs the bytes: a size counts bytes, a decoded string counts UTF-16 units, and a blob that is
 * not valid UTF-8 does not survive decoding at all.
 *
 * @param {readonly string[]} args The arguments after the executable.
 * @param {CommandOptions} options Where it runs, and what it is given.
 *
 * @throws {CommandError} If git exits non-zero, cannot be spawned, or is killed.
 *
 * @returns {Buffer} The stdout, as bytes.
 */
export const gitBytes = (args: readonly string[], options: ByteCommandOptions): Buffer => {
  /* The input goes in as bytes: `spawnSync` encodes a string input with the `encoding` option, and
     `buffer` names no string encoding. */
  const result = spawnSync('git', [...args], {
    ...spawnOptionsOf(options),
    encoding: 'buffer',
    input: typeof options.input === 'string' ? Buffer.from(options.input) : options.input,
  });
  const failure = failureOf('git', args, result);
  if (failure !== null) {
    throw failure;
  }
  return result.stdout;
};

/**
 * Runs `gh` and returns its stdout.
 *
 * @param {readonly string[]} args The arguments after the executable.
 * @param {CommandOptions} options Where it runs, and what it is given.
 *
 * @throws {CommandError} If gh exits non-zero, cannot be spawned, or is killed.
 *
 * @returns {string} The stdout, untrimmed.
 */
export const gh = (args: readonly string[], options: CommandOptions): string =>
  outputOf('gh', args, options);

/**
 * Runs `gh` and returns its stdout, or null where it exits non-zero, cannot be spawned, or is
 * killed, which covers a machine with no `gh`, no credentials or no network alike.
 *
 * @param {readonly string[]} args The arguments after the executable.
 * @param {CommandOptions} options Where it runs, and what it is given.
 *
 * @returns {null | string} The stdout, untrimmed, or null.
 */
export const ghOrNull = (args: readonly string[], options: CommandOptions): null | string =>
  outputOrNull('gh', args, options);

/**
 * Splits a command's output into its non-empty lines, reading an absent output as none.
 *
 * @param {null | string} output The stdout, or null where the command failed.
 *
 * @returns {string[]} The lines, in order.
 */
export const linesOf = (output: null | string): string[] =>
  (output ?? '').split('\n').filter(line => line !== '');
