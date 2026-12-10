import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';

import type { SentinelOptions } from '../../sessions/index.mts';

import { contextSegmentOf } from '../../sessions/index.mts';

/**
 * Defines the kinds of path log the write gate keeps for each context.
 */
export const ContextPathKind = Object.freeze({
  /**
   * A file the context has read whose cards a denial has already carried ahead.
   */
  CarriedAhead: 'carried-ahead',
  Read: 'read',
  /**
   * A file whose write landed. Claude Code runs no `PostToolUse` hook for a call a hook denied, so
   * a refused write never reaches this log.
   */
  Written: 'written',
} as const);

export type ContextPathKind = (typeof ContextPathKind)[keyof typeof ContextPathKind];

export const ContextPathSuffixes = Object.freeze({
  'carried-ahead': '.paths-carried-ahead',
  read: '.paths-read',
  written: '.paths-written',
} as const satisfies Record<ContextPathKind, string>);

const contextPathsFile = (kind: ContextPathKind, options: SentinelOptions): string =>
  join(
    options.stateDir,
    `${options.sessionId}-${contextSegmentOf(options)}${ContextPathSuffixes[kind]}`,
  );

const readPathsText = (file: string, kind: ContextPathKind): string => {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    stdout.warn(
      `The write-scope-reminder hook could not read the ${kind} paths: ${messageOf(error)}`,
    );
    return '';
  }
};

/**
 * Lists the paths of one kind recorded for a context, in the order recorded, and none where its log
 * is absent or cannot be read.
 */
export const contextPathsOf = (kind: ContextPathKind, options: SentinelOptions): string[] => {
  const file = contextPathsFile(kind, options);
  return existsSync(file)
    ? readPathsText(file, kind)
        .split('\n')
        .filter(line => line !== '')
    : [];
};

/**
 * Defines what {@link recordContextPath} records, beside the context it records it for.
 */
export interface ContextPathOptions extends SentinelOptions {
  /**
   * The path recorded, relative to its checkout.
   */
  readonly repoPath: string;
}

/**
 * Records a path in a context's log of one kind, once.
 */
export const recordContextPath = (
  kind: ContextPathKind,
  { repoPath, ...options }: ContextPathOptions,
): void => {
  if (contextPathsOf(kind, options).includes(repoPath)) {
    return;
  }
  try {
    mkdirSync(options.stateDir, { recursive: true });
    appendFileSync(contextPathsFile(kind, options), `${repoPath}\n`);
  } catch (error) {
    stdout.warn(
      `The write-scope-reminder hook could not record ${repoPath} as ${kind}: ${messageOf(error)}`,
    );
  }
};

/**
 * Clears a context's log of one kind.
 */
export const forgetContextPaths = (kind: ContextPathKind, options: SentinelOptions): void => {
  rmSync(contextPathsFile(kind, options), { force: true });
};
