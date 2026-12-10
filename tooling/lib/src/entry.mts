/**
 * Defines the main function of a command: it receives the arguments after the command's name and a
 * context holding the working directory, and returns an exit status, directly or as a promise.
 */
export type ScriptMain = (
  args: readonly string[],
  context: { readonly cwd: string },
) => number | Promise<number>;

/**
 * Defines the process facts {@link runScript} reads, each of which a caller may replace so that the
 * entry runs in process: the arguments, the working directory and what happens to the exit status.
 */
export interface ScriptEntryOptions {
  readonly argv?: readonly string[];
  readonly cwd?: string;
  readonly exit?: (code: number) => void;
}

/**
 * Runs a command's main function with the process's arguments and working directory, unless
 * {@link ScriptEntryOptions} overrides them, and passes the status it returns to the exit sink,
 * which sets `process.exitCode` by default.
 */
export const runScript = async (
  main: ScriptMain,
  {
    argv = process.argv.slice(2),
    cwd = process.cwd(),
    exit = code => {
      process.exitCode = code;
    },
  }: ScriptEntryOptions = {},
): Promise<void> => exit(await main(argv, { cwd }));
