import { spawn } from 'node:child_process';
import { once } from 'node:events';

import type { ProcessEntry, StopProcessesOptions } from '@tooling/lib/processes';
import {
  isAlive,
  listProcesses,
  processTreeOf,
  stopProcesses,
  survivorsOf,
} from '@tooling/lib/processes';

import type { Server } from 'node:net';

/**
 * Reports whether any process recorded by {@link ancestorsOf} has since exited.
 *
 * A terminal killed outright sends no signal down the chain, and the Yarn process it ran keeps the
 * processes beneath it running, so the dev server's own parent can outlive the terminal.
 *
 * @param {readonly number[]} ancestors The ancestors recorded when the dev server started.
 */
export const hasLostAncestor = (ancestors: readonly number[]): boolean =>
  ancestors.some(pid => !isAlive(pid));

/**
 * Defines how {@link superviseDevServer} runs a dev server and when it stops it.
 */
export interface SuperviseDevServerOptions {
  /**
   * The processes above the guard, from {@link ancestorsOf}, any of whose exit stops the dev
   * server.
   */
  readonly ancestors: readonly number[];
  /**
   * The dev server's executable, followed by its arguments.
   */
  readonly command: readonly [string, ...string[]];
  /**
   * The directory the dev server runs in.
   */
  readonly directory: string;
  /**
   * The time between two checks for a lost ancestor, each of which also records the dev server's
   * process tree, in milliseconds.
   */
  readonly pollMs: number;
  /**
   * The grace the dev server's processes are given to stop.
   */
  readonly stop: StopProcessesOptions;
}

/**
 * Defines a running dev server, as {@link superviseDevServer} hands it back.
 */
export interface DevServerSupervision {
  /**
   * The dev server's exit code, settled once every process it started has exited and the lock is
   * released.
   */
  readonly exited: Promise<number>;
  /**
   * The handler that stops the dev server and every process beneath it.
   */
  readonly stop: () => void;
}

const stopTargetsOf = (root: number, snapshot: readonly ProcessEntry[]): number[] => [
  ...new Set([root, ...survivorsOf(listProcesses(), snapshot)]),
];

const closeServer = (server: Server): Promise<void> =>
  new Promise(resolve => {
    server.close(() => resolve());
  });

/**
 * Runs a dev server and stops it, with every process beneath it, when asked, when a process above
 * the guard exits, or when the dev server exits on its own and leaves processes running.
 *
 * A dev server that exits by itself leaves its processes reparented to the system's init process
 * before anything can list them beneath it, so the tree is recorded on every check rather than only
 * when it is stopped.
 *
 * @param {Server} server The server answering for the app's lock, closed once the processes exit.
 * @param {SuperviseDevServerOptions} options How the dev server runs and when it stops.
 *
 * @throws {Error} When the dev server cannot be spawned.
 *
 * @returns {Promise<DevServerSupervision>} The running dev server.
 */
export const superviseDevServer = async (
  server: Server,
  options: SuperviseDevServerOptions,
): Promise<DevServerSupervision> => {
  const [file, ...args] = options.command;
  const child = spawn(file, args, { cwd: options.directory, stdio: 'inherit' });
  const exitCode = new Promise<number>(resolve => {
    child.once('exit', code => resolve(code ?? 1));
  });
  await once(child, 'spawn');
  const { pid } = child;
  /* istanbul ignore if -- Node assigns the process id before it emits `spawn`, so a spawned child
     always carries one. Permanent by design. */
  if (pid === undefined) {
    throw new TypeError('The dev server has no process id after it spawned.');
  }

  let snapshot = processTreeOf(listProcesses(), pid);
  let stopping: Promise<void> | undefined;
  const stopTree = (): Promise<void> => {
    stopping ??= stopProcesses(stopTargetsOf(pid, snapshot), options.stop);
    return stopping;
  };
  const stop = (): void => {
    void stopTree();
  };

  const watch = setInterval(() => {
    const tree = processTreeOf(listProcesses(), pid);
    if (tree.length > 1) {
      snapshot = tree;
    }
    if (hasLostAncestor(options.ancestors)) {
      stop();
    }
  }, options.pollMs);

  const exited = exitCode.then(async code => {
    clearInterval(watch);
    await stopTree();
    await closeServer(server);
    return code;
  });
  return { exited, stop };
};
