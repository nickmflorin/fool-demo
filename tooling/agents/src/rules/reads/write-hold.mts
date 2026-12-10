import { readFileSync } from 'node:fs';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { mainCheckoutOf } from '@tooling/github/checkouts';
import { ClaudeHookId } from '@tooling/monorepo/config/hooks';
import type { IClaudeSettingsFile, ILibraryRule } from '@tooling/monorepo/model';
import { ClaudeSettingsFile, Repository } from '@tooling/monorepo/model';

/**
 * Lists the line that tells a writer when a rule applies, so a rule that holds nothing can be
 * judged from one sentence before it is read.
 *
 * @param {ILibraryRule} rule The rule the reason lists.
 *
 * @returns {string[]} The indented line, empty where the rule declares no `applies-when`.
 */
export const appliesWhenLinesOf = (
  rule: Pick<ILibraryRule, 'appliesWhen' | 'hasAppliesWhen'>,
): string[] => (rule.hasAppliesWhen ? [`    Applies when: ${rule.appliesWhen}`] : []);

/**
 * Reports whether one settings file registers the `record` mode.
 *
 * A file that fails the settings schema answers `null` rather than `false`: when the file does not
 * parse, whether it registers the recorder is unknown and not absent, and a `false` would send the
 * gate advisory.
 *
 * @returns {boolean | null}
 *   Whether the file registers the recorder, or `null` where the file is absent, unreadable or
 *   fails the schema.
 */
const registersRecorderIn = (settings: IClaudeSettingsFile): boolean | null => {
  if (!settings.exists) {
    return null;
  }
  const { data, error } = settings.tryRegistersHook(ClaudeHookId.WriteScopeReminder, {
    mode: 'record',
  });
  if (error !== undefined) {
    stdout.warn(`The write-scope-reminder hook ignored ${settings.path}: ${error.message}`);
    return null;
  }
  return data;
};

/**
 * Reads a file the write gate judges, or answers undefined where it cannot be read, warning of the
 * failure so the hook fails open rather than throwing to the harness.
 */
export const readTextOrUndefined = (absolutePath: string): string | undefined => {
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    stdout.warn(`The write-scope-reminder hook ignored ${absolutePath}: ${messageOf(error)}`);
    return undefined;
  }
};

/**
 * Defines what a caller may override when asking whether the recorder is registered.
 */
export interface RecorderRegisteredInOptions {
  /**
   * The home directory the user's settings are read from, in place of the process's own.
   */
  readonly home?: string;
}

/**
 * Reports whether the settings this session loaded register the `record` mode that releases a hold.
 *
 * The harness reads project settings, hooks included, from the session's primary working directory,
 * which moves with the session when it enters a worktree, so settings that register this gate
 * without the recorder leave nothing to record a read and a held write stays held for the rest of
 * the session.
 *
 * The per-machine file is read from the primary checkout of its clone, because a local file exists
 * only there. Only the settings checkout's own pair can establish absence, since the user's file
 * carries no project hook.
 *
 * @returns {boolean | null} Whether a read can be recorded, or `null` where neither file was read.
 */
export const recorderRegisteredIn = (
  settingsRoot: string,
  { home }: RecorderRegisteredInOptions = {},
): boolean | null => {
  if (registersRecorderIn(ClaudeSettingsFile.user(home)) === true) {
    return true;
  }
  let isRead = false;
  for (const settingsOf of [
    () => Repository.at(settingsRoot).settings.committed,
    () => Repository.at(mainCheckoutOf(settingsRoot) ?? settingsRoot).settings.local,
  ]) {
    const registers = registersRecorderIn(settingsOf());
    if (registers === true) {
      return true;
    }
    isRead = isRead || registers === false;
  }
  return isRead ? false : null;
};

/**
 * Defines what a hold needs before one can be taken.
 */
export interface HoldPreconditions {
  /**
   * Whether the state directory accepts a sentinel.
   */
  readonly canWrite: boolean;
  /**
   * Whether the settings this session loaded register the `record` mode.
   */
  readonly isRecorderRegistered: boolean;
}

/**
 * Reports why the gate is naming rather than holding, or `undefined` where it can hold.
 *
 * A hold is released by a recorded read, so both preconditions have to hold before one is taken: a
 * write the session cannot release is a turn nothing ends, which is the direction
 * `docs/wiki/practices/monorepo/scripts.md` refuses.
 *
 * @returns {string | undefined} The precondition that failed, phrased for the deny.
 */
export const advisoryReason = ({
  canWrite,
  isRecorderRegistered,
}: HoldPreconditions): string | undefined => {
  if (!isRecorderRegistered) {
    return (
      'the settings this session loaded register this gate but not its PostToolUse recorder, so ' +
      'no read can be recorded and a hold would never release. The rules above are named rather ' +
      'than held. This is what a session sees when the settings it loaded predate the recorder; ' +
      'a session whose settings come from this checkout registers both.'
    );
  }
  if (!canWrite) {
    return (
      'the state directory cannot be written, so no read can be recorded and a hold would never ' +
      'release. The rules above are named rather than held.'
    );
  }
  return undefined;
};
