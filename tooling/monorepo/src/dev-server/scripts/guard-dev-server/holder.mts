import { rmSync } from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { z } from 'zod';
import { errorCodeOf } from '@larder/node-lib/errors';

import type { Server } from 'node:net';

export const ReplaceVariable = 'LARDER_DEV_REPLACE';

/**
 * Defines the dev server that holds an app's lock, as it reports itself to a later one.
 */
export const DevServerHolderSchema = z.object({
  directory: z.string().min(1),
  pid: z.number().int().positive(),
});

export type DevServerHolder = z.infer<typeof DevServerHolderSchema>;

/**
 * Defines the outcome of claiming an app's lock: the server that now answers for it, or the dev
 * server that already held it.
 */
export type DevServerClaim =
  | { readonly holder: DevServerHolder; readonly server?: never }
  | { readonly holder?: never; readonly server: Server };

/**
 * Defines where an app's lock is created.
 */
export interface SocketPathOptions {
  /**
   * The directory the socket is created in.
   *
   * @default tmpdir()
   */
  readonly directory?: string;
}

/**
 * Defines how long {@link waitForRelease} waits, in milliseconds.
 */
export interface WaitForReleaseOptions {
  /**
   * The time between two asks.
   */
  readonly pollMs: number;
  /**
   * The time after which a dev server still holding the lock is an error.
   */
  readonly timeoutMs: number;
}

/**
 * Builds the path of the socket that locks an app's dev server, the same from every checkout of the
 * repository.
 *
 * @param {string} workspace The app's workspace name.
 * @param {SocketPathOptions} [options] Where the socket is created.
 *
 * @returns {string} A `.sock` file under the directory, named for the workspace.
 */
export const socketPathFor = (workspace: string, options?: SocketPathOptions): string =>
  join(
    options?.directory ?? tmpdir(),
    `larder-dev-${workspace.replace(/[^a-z0-9]+/giu, '-').replace(/^-|-$/gu, '')}.sock`,
  );

const readHolderReport = (socketPath: string): Promise<null | string> =>
  new Promise((resolve, reject) => {
    const socket = createConnection(socketPath);
    const chunks: Buffer[] = [];
    socket.on('data', chunk => {
      chunks.push(chunk);
    });
    socket.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    socket.on('error', error => {
      const code = errorCodeOf(error);
      if (code === 'ENOENT' || code === 'ECONNREFUSED' || code === 'ECONNRESET') {
        resolve(null);
        return;
      }
      reject(error);
    });
  });

const notHeldByDevServer = (socketPath: string, cause: unknown): TypeError =>
  new TypeError(`The socket at ${socketPath} is not held by a dev server.`, { cause });

const parseReport = (socketPath: string, report: string): unknown => {
  try {
    return JSON.parse(report);
  } catch (error) {
    throw notHeldByDevServer(socketPath, error);
  }
};

/**
 * Asks the dev server holding an app's lock to identify itself.
 *
 * @param {string} socketPath The app's lock, from {@link socketPathFor}.
 *
 * @throws {TypeError} When something answers on the socket that is not a dev server's report.
 *
 * @returns {Promise<DevServerHolder | null>}
 *   The dev server holding the lock, or null when none does, including when a dev server that was
 *   killed outright left its socket behind, and when one closed the connection unanswered as it
 *   stopped.
 */
export const probeHolder = async (socketPath: string): Promise<DevServerHolder | null> => {
  const report = await readHolderReport(socketPath);
  if (report === null || report === '') {
    return null;
  }
  const parsed = DevServerHolderSchema.safeParse(parseReport(socketPath, report));
  if (!parsed.success) {
    throw notHeldByDevServer(socketPath, parsed.error);
  }
  return parsed.data;
};

const listenOn = (server: Server, socketPath: string): Promise<void> =>
  new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(socketPath, () => {
      server.off('error', reject);
      resolve();
    });
  });

const listenUnlessInUse = async (server: Server, socketPath: string): Promise<boolean> => {
  try {
    await listenOn(server, socketPath);
  } catch (error) {
    if (errorCodeOf(error) === 'EADDRINUSE') {
      return false;
    }
    throw error;
  }
  return true;
};

/**
 * Takes an app's lock for this dev server, unless a running one already holds it.
 *
 * @param {string} socketPath The app's lock, from {@link socketPathFor}.
 * @param {DevServerHolder} self The report this dev server gives a later one that asks.
 *
 * @returns {Promise<DevServerClaim>}
 *   The server answering for the lock, or the dev server holding it.
 */
export const claimDevServer = async (
  socketPath: string,
  self: DevServerHolder,
): Promise<DevServerClaim> => {
  const server = createServer(socket => socket.end(JSON.stringify(self)));
  if (await listenUnlessInUse(server, socketPath)) {
    return { server };
  }
  const holder = await probeHolder(socketPath);
  if (holder !== null) {
    return { holder };
  }
  rmSync(socketPath, { force: true });
  await listenOn(server, socketPath);
  return { server };
};

/**
 * Waits until no dev server holds an app's lock.
 *
 * @param {string} socketPath The app's lock, from {@link socketPathFor}.
 * @param {WaitForReleaseOptions} options How long to wait.
 *
 * @throws {Error} When a dev server still holds the lock once the time is up.
 */
export const waitForRelease = async (
  socketPath: string,
  options: WaitForReleaseOptions,
): Promise<void> => {
  const deadline = Date.now() + options.timeoutMs;
  for (
    let holder = await probeHolder(socketPath);
    holder !== null;
    holder = await probeHolder(socketPath)
  ) {
    if (Date.now() >= deadline) {
      throw new Error(
        `The dev server in ${holder.directory} (process ${holder.pid}) did not stop within ` +
          `${options.timeoutMs}ms.`,
      );
    }
    await delay(options.pollMs);
  }
};

/**
 * Builds the message a dev server is refused with while another one for its app is running.
 *
 * @param {string} workspace The app's workspace name.
 * @param {DevServerHolder} holder The dev server that holds the app's lock.
 *
 * @returns {string} The message, ending in a newline.
 */
export const refusalMessage = (workspace: string, holder: DevServerHolder): string =>
  `${workspace} already has a dev server running, from ${holder.directory} (process ` +
  `${holder.pid}).\nStop it, or run this again with ${ReplaceVariable}=1 to stop it and start ` +
  `this one in its place.\n`;
