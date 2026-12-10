import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

import type { CommandLineEnv } from '@larder/node-lib/cli';
import { errorCodeOf } from '@larder/node-lib/errors';

/**
 * Defines a command line: the program, then its arguments.
 */
export type Argv = readonly [string, ...string[]];

/**
 * Defines how a command ended and what it printed.
 */
export interface CommandResult {
  /**
   * The signal that ended the command, or null where it exited on its own.
   */
  readonly signal: NodeJS.Signals | null;
  readonly status: null | number;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Defines where {@link RunCommand} runs a command and what it adds to the environment.
 */
export interface RunCommandOptions {
  readonly cwd: string;
  readonly env?: Readonly<Record<string, string>>;
}

/**
 * Defines the function a caller runs its commands through, which a test replaces.
 */
export type RunCommand = (argv: Argv, options: RunCommandOptions) => CommandResult;

/**
 * Builds the {@link RunCommand} that runs a command to completion, capturing what it prints.
 *
 * @param {CommandLineEnv} environment
 *   The environment every command starts from, which a call's `env` adds to.
 *
 * @returns {RunCommand} The runner, starting every command it runs from that environment.
 */
export const spawnCommandWith =
  (environment: CommandLineEnv): RunCommand =>
  ([command, ...args], { cwd, env }) => {
    const run = spawnSync(command, args, {
      cwd,
      encoding: 'utf8',
      env: { ...environment, ...env },
      maxBuffer: 256 * 1024 * 1024,
    });
    if (run.error !== undefined) {
      /* A command that never started has no streams, so its error is the only account of it. */
      return { signal: run.signal, status: run.status, stderr: run.error.message, stdout: '' };
    }
    return { signal: run.signal, status: run.status, stderr: run.stderr, stdout: run.stdout };
  };

/**
 * Thrown when a command {@link runToEnd} ran was ended by a signal, which stops the run before its
 * next command starts.
 *
 * A signal from the terminal reaches the command and this process alike, and `spawnSync` holds the
 * process's own handler until the run yields, so without this the run starts every remaining
 * command before the handler that would end it can fire.
 */
export class CommandInterruptedError extends Error {
  public readonly line: string;
  public readonly signal: NodeJS.Signals;

  constructor(line: string, signal: NodeJS.Signals, options?: ErrorOptions) {
    super(`\`${line}\` was ended by ${signal}`, options);
    this.name = 'CommandInterruptedError';
    this.line = line;
    this.signal = signal;
  }
}

/**
 * Runs a command through a runner, stopping the run where a signal ended it.
 *
 * @throws {CommandInterruptedError} If a signal ended the command.
 */
export const runToEnd = (
  run: RunCommand,
  command: Argv,
  options: RunCommandOptions,
): CommandResult => {
  const result = run(command, options);
  if (result.signal !== null) {
    throw new CommandInterruptedError(command.join(' '), result.signal);
  }
  return result;
};

/**
 * Defines how a command ended and everything it printed, its two streams interleaved.
 */
export interface CommandOutput {
  readonly output: string;
  readonly status: null | number;
}

/**
 * Defines the function a caller runs its commands through concurrently, which a test replaces.
 */
export type RunCommandAsync = (argv: Argv, cwd: string) => Promise<CommandOutput>;

/**
 * Runs a command to completion without blocking the others, capturing what it prints.
 *
 * A command that cannot start ends with a null status and the reason it could not, rather than a
 * rejection, so one missing program fails its own command and leaves the rest to report.
 */
export const runCommandAsync: RunCommandAsync = ([command, ...args], cwd) =>
  new Promise(resolve => {
    let output = '';
    const child = spawn(command, args, { cwd });
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    child.on('error', error => {
      resolve({ output: `${output}${error.message}\n`, status: null });
    });
    child.on('close', status => {
      resolve({ output, status });
    });
  });

/**
 * Defines how {@link isAlive} reads a process this user may not signal.
 */
export interface IsAliveOptions {
  /**
   * The verdict on a process this user may not signal.
   *
   * The system refuses the signal rather than failing to find the process, so it is running. A
   * caller asking only after a process it started itself reads the refusal as the id having passed
   * to another user's process, which means its own has exited.
   *
   * @default 'running'
   */
  readonly refused?: 'gone' | 'running';
}

const RefusedProbeIsAlive = {
  gone: false,
  running: true,
} as const satisfies Record<NonNullable<IsAliveOptions['refused']>, boolean>;

/**
 * Answers whether a process is still running.
 *
 * @param {number} pid The process asked about.
 * @param {IsAliveOptions} [options] What a process this user may not signal counts as.
 *
 * @throws {Error} When the probe fails for any reason other than the process being gone or refused.
 *
 * @returns {boolean}
 *   False once no process has the id, and for a process this user may not signal where the options
 *   count it as gone.
 */
export const isAlive = (pid: number, options?: IsAliveOptions): boolean => {
  try {
    process.kill(pid, 0);
  } catch (error) {
    const code = errorCodeOf(error);
    if (code === 'ESRCH') {
      return false;
    }
    if (code === 'EPERM') {
      return RefusedProbeIsAlive[options?.refused ?? 'running'];
    }
    throw error;
  }
  return true;
};

/**
 * Defines one line of {@link listProcesses}.
 */
export interface ProcessEntry {
  readonly parent: number;
  readonly pid: number;
  /**
   * The instant the process started, as `ps` prints it, which tells a process apart from a later
   * one that reused its id.
   */
  readonly started: string;
}

const parseProcesses = (listing: string): ProcessEntry[] =>
  listing.split('\n').flatMap(line => {
    const fields = line.trim().split(/\s+/u);
    const pid = Number(fields.at(0));
    const parent = Number(fields.at(1));
    const started = fields.slice(2).join(' ');
    return Number.isInteger(pid) && Number.isInteger(parent) ? [{ parent, pid, started }] : [];
  });

/**
 * Lists every process running on the machine, with its parent and the instant it started.
 *
 * @throws {Error} When `ps` cannot be run, as in a container image that leaves it out.
 *
 * @returns {string} The output of `ps -Ao pid=,ppid=,lstart=`, one process per line.
 */
export const listProcesses = (): string => {
  const listing = spawnSync('ps', ['-Ao', 'pid=,ppid=,lstart='], { encoding: 'utf8' });
  if (listing.error !== undefined) {
    throw new Error('The running processes could not be listed, because `ps` could not be run.', {
      cause: listing.error,
    });
  }
  return listing.stdout;
};

const treeEntriesOf = (listing: string, roots: Iterable<number>): ProcessEntry[] => {
  const processes = parseProcesses(listing);
  const children = new Map<number, number[]>();
  for (const { parent, pid } of processes) {
    children.set(parent, [...(children.get(parent) ?? []), pid]);
  }
  const tree = new Set(roots);
  for (const pid of tree) {
    for (const child of children.get(pid) ?? []) {
      tree.add(child);
    }
  }
  return processes.filter(({ pid }) => tree.has(pid));
};

/**
 * Lists every process descending from a root process, children and grandchildren alike.
 *
 * @param {string} listing The output of {@link listProcesses}.
 * @param {number} root The process whose descendants are listed, itself excluded.
 *
 * @returns {number[]} The descendants' process ids.
 */
export const descendantsOf = (listing: string, root: number): number[] =>
  treeEntriesOf(listing, [root]).flatMap(({ pid }) => (pid === root ? [] : [pid]));

/**
 * Lists a process and every process descending from it, as the listing records each one.
 *
 * @param {string} listing The output of {@link listProcesses}.
 * @param {number} root The process at the top of the tree, itself included.
 *
 * @returns {ProcessEntry[]} The tree's entries, in the order the listing holds them.
 */
export const processTreeOf = (listing: string, root: number): ProcessEntry[] =>
  treeEntriesOf(listing, [root]);

/**
 * Lists the processes of an earlier snapshot of a tree that are still running, wherever the system
 * has reparented them since.
 *
 * A process id is reused once its process exits, and the reused id can belong to any process,
 * including one the init process started, so a process is matched on its start time as well as its
 * id.
 *
 * @param {string} listing The output of {@link listProcesses}.
 * @param {readonly ProcessEntry[]} snapshot The tree as it was recorded earlier.
 *
 * @returns {number[]} The process ids of the snapshot still running.
 */
export const survivorsOf = (listing: string, snapshot: readonly ProcessEntry[]): number[] => {
  const recorded = new Set(snapshot.map(({ pid, started }) => `${pid} ${started}`));
  return parseProcesses(listing)
    .filter(({ pid, started }) => recorded.has(`${pid} ${started}`))
    .map(({ pid }) => pid);
};

/**
 * Lists the processes above a process, from its parent upward, stopping short of the process the
 * system reparents orphans to.
 *
 * @param {string} listing The output of {@link listProcesses}.
 * @param {number} pid The process whose ancestors are listed, itself excluded.
 *
 * @returns {number[]} The ancestors' process ids, nearest first.
 */
export const ancestorsOf = (listing: string, pid: number): number[] => {
  const parents = new Map(parseProcesses(listing).map(entry => [entry.pid, entry.parent]));
  const ancestors: number[] = [];
  for (
    let parent = parents.get(pid);
    parent !== undefined && parent > 1;
    parent = parents.get(parent)
  ) {
    ancestors.push(parent);
  }
  return ancestors;
};

/**
 * Sends a signal to a process, and does nothing when the process has already exited.
 *
 * @param {number} pid The process signalled.
 * @param {NodeJS.Signals} signal The signal sent.
 *
 * @throws {Error} When the signal cannot be sent for any reason other than the process being gone.
 */
export const signalProcess = (pid: number, signal: NodeJS.Signals): void => {
  try {
    process.kill(pid, signal);
  } catch (error) {
    if (errorCodeOf(error) !== 'ESRCH') {
      throw error;
    }
  }
};

const signalTree = (tree: readonly number[], signal: NodeJS.Signals): void => {
  for (const pid of tree) {
    signalProcess(pid, signal);
  }
};

/**
 * Defines how long {@link stopProcesses} waits, in milliseconds.
 */
export interface StopProcessesOptions {
  /**
   * The time the processes are given to exit on SIGTERM before they are sent SIGKILL.
   */
  readonly graceMs: number;
  /**
   * The time between two checks for a process still running.
   */
  readonly pollMs: number;
}

const waitForExit = async (tree: readonly number[], pollMs: number): Promise<void> => {
  while (tree.some(pid => isAlive(pid))) {
    await delay(pollMs);
  }
};

const suspendTree = (tree: Set<number>): ProcessEntry[] => {
  let entries: ProcessEntry[] = [];
  let found = [...tree];
  while (found.length > 0) {
    signalTree(found, 'SIGSTOP');
    entries = treeEntriesOf(listProcesses(), tree);
    found = entries.flatMap(({ pid }) => (tree.has(pid) ? [] : [pid]));
    for (const pid of found) {
      tree.add(pid);
    }
  }
  return entries;
};

const terminateTree = (roots: readonly number[]): ProcessEntry[] => {
  const tree = new Set(roots);
  try {
    return suspendTree(tree);
  } finally {
    try {
      signalTree([...tree], 'SIGTERM');
    } finally {
      signalTree([...tree], 'SIGCONT');
    }
  }
};

const followTree = (listing: string, tree: readonly ProcessEntry[]): ProcessEntry[] =>
  treeEntriesOf(listing, survivorsOf(listing, tree));

const killTree = (roots: readonly number[]): number[] => {
  const tree = new Set(roots);
  try {
    suspendTree(tree);
  } finally {
    signalTree([...tree], 'SIGKILL');
  }
  return [...tree];
};

/**
 * Stops a set of processes and the processes found beneath them, sending SIGKILL to any still
 * running once the grace period is up, and resolves once none of those is running.
 *
 * The system reparents a process once its parent exits, and nothing can find it beneath the tree
 * after that. A process started during the grace period whose parent exits before the tree is next
 * listed, about `pollMs` later, is therefore left running.
 *
 * The system also reuses the id of an exited process, so one found beneath the tree is followed
 * after the grace period begins only while its start time still matches.
 *
 * @param {readonly number[]} roots The processes stopped, with their descendants.
 * @param {StopProcessesOptions} options How long to wait.
 *
 * @throws {Error} When the processes cannot be listed, or one of them cannot be signalled.
 */
export const stopProcesses = async (
  roots: readonly number[],
  options: StopProcessesOptions,
): Promise<void> => {
  let running = terminateTree(roots);
  const deadline = Date.now() + options.graceMs;
  try {
    running = followTree(listProcesses(), running);
    while (running.length > 0 && Date.now() < deadline) {
      await delay(options.pollMs);
      running = followTree(listProcesses(), running);
    }
  } finally {
    await waitForExit(killTree(running.map(({ pid }) => pid)), options.pollMs);
  }
};
