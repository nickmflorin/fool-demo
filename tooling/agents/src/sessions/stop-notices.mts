import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { StopNoticeRetentionMs, StopNoticesFolder } from '@tooling/monorepo/config/stop-notices';

import type { SentinelOptions } from './claims.mts';

import { contextSegmentOf } from './claims.mts';

/**
 * Defines one section of the notice a hook answers the end of a turn with: its full text, and the
 * short summary that stands in for it.
 *
 * Claude Code prints a blocking Stop hook's reason in full in the developer's session thread, which
 * is why a section carries a summary short enough for that thread beside its full text.
 */
export interface StopNoticeSection {
  readonly summary: string;
  readonly text: string;
}

/**
 * Defines the inputs {@link writeStopNoticeFile} takes beside the notice text.
 */
export interface StopNoticeFileOptions {
  readonly checkoutRoot: string;
  readonly now: number;
  readonly sentinels: SentinelOptions;
}

interface PruneOptions {
  readonly directory: string;
  readonly now: number;
}

const warnOfPruneFailure = (directory: string, error: unknown): void => {
  if (
    error instanceof Error &&
    'code' in error &&
    (error.code === 'ENOENT' || error.code === 'ENOTDIR')
  ) {
    return;
  }
  stdout.warn(
    `The write-scope-reminder hook could not prune its old stop notices in ${directory}: ` +
      `${messageOf(error)}`,
  );
};

const pruneExpiredNotices = ({ directory, now }: PruneOptions): void => {
  try {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isFile() && now - statSync(path).mtimeMs > StopNoticeRetentionMs) {
        rmSync(path, { force: true });
      }
    }
  } catch (error) {
    warnOfPruneFailure(directory, error);
  }
};

/**
 * Writes a stop notice's full text to a new file in the checkout's stop-notices cache folder, and
 * returns the file's path, or `null` where the write fails. Each write first removes the notices
 * older than the retention, whatever session wrote them.
 *
 * Claude Code prints a blocking Stop hook's reason in full in the developer's session thread, so a
 * notice too long for that thread is held in a file the model reads instead.
 *
 * The file sits inside the checkout because Claude Code prompts for a Read outside the working
 * directory in its default permission mode, denies it in `dontAsk` mode and in headless
 * `claude -p`, and refuses it under the `permissions.blockReadsOutsideWorkingDirectories` setting,
 * so a notice in the OS temp directory may never reach the model.
 */
export const writeStopNoticeFile = (
  text: string,
  { checkoutRoot, now, sentinels }: StopNoticeFileOptions,
): null | string => {
  const directory = join(checkoutRoot, StopNoticesFolder);
  const path = resolve(
    directory,
    `${sentinels.sessionId}${contextSegmentOf(sentinels)}-stop-notice-${randomUUID()}.md`,
  );
  pruneExpiredNotices({ directory, now });
  try {
    mkdirSync(directory, { recursive: true });
    writeFileSync(path, text, { flag: 'wx' });
  } catch (error) {
    stdout.warn(
      `The write-scope-reminder hook could not write its stop notice to ${path}, so the notice ` +
        `is held inline: ${messageOf(error)}`,
    );
    return null;
  }
  return path;
};
