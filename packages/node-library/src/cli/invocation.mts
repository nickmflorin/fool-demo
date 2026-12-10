/**
 * Defines where a command writes its report: the `console` in a real run, a recorder in a spec.
 */
export interface Output {
  error(message: string): void;
  log(message: string): void;
}

/**
 * Defines the environment a command reads, which it never mutates.
 */
export type CommandLineEnv = Readonly<
  Partial<Record<string, string>> & { INIT_CWD?: string | undefined }
>;

/**
 * Resolves the directory a command's relative path arguments are read against.
 *
 * Yarn runs a script from its workspace's directory and records the directory it was launched from
 * as `INIT_CWD`. The command `yarn workspace <name>` launches from the workspace itself, so there
 * `INIT_CWD` is the workspace, and only a `yarn <script>` typed in a subdirectory of it records
 * anything else.
 */
export const invocationDir = (env: CommandLineEnv, cwd: string): string => env.INIT_CWD ?? cwd;
