import { spawn } from 'node:child_process';

/**
 * Defines the name of the executable that runs the model headlessly.
 */
export const ClaudeExecutable = 'claude';

export interface HeadlessClaudeRunOptions {
  readonly env: NodeJS.ProcessEnv;
  readonly input: string;
  /**
   * The milliseconds after which the spawn's own timeout kills the child, which is the only thing
   * that does: a timer raced against the call would leave the child holding the hook's process
   * open.
   */
  readonly timeoutMs: number;
}

export interface HeadlessClaudeOutcome {
  readonly status: null | number;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Runs the `claude` executable headlessly with the arguments and the standard input it is given,
 * and settles with what the process printed and how it exited.
 */
export class HeadlessClaude {
  readonly #executable: string;

  private constructor(executable: string) {
    this.#executable = executable;
  }

  public static of(executable: string = ClaudeExecutable): HeadlessClaude {
    return new HeadlessClaude(executable);
  }

  public run(
    args: readonly string[],
    { env, input, timeoutMs }: HeadlessClaudeRunOptions,
  ): Promise<HeadlessClaudeOutcome> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.#executable, [...args], {
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: timeoutMs,
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });
      child.on('error', reject);
      child.on('close', status => {
        resolve({ status, stderr, stdout });
      });
      child.stdin.on('error', reject);
      child.stdin.end(input);
    });
  }
}
