import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Defines the environment variable that sets the bulk edit mode where no marker exists, and the
 * mode that applies where it is unset.
 *
 * The declaration is the only one of the variable and its `off` fallback, kept beside the bulk
 * table so the dispatcher entry reads it without loading the registry.
 */
export const BulkEditMode = { fallback: 'off', variable: 'BULK_EDIT_MODE' } as const;

/**
 * Defines the environment variable that sets the directory the bulk edit markers are kept in, and
 * the temporary directory that applies where it is unset.
 */
export const BulkEditStateDir = {
  fallback: join(tmpdir(), 'claude-bulk-edit'),
  variable: 'BULK_EDIT_STATE_DIR',
} as const;

/**
 * Defines the two kinds of bulk edit a session can declare.
 *
 * A `code` sweep runs agents that write code and are refused prose, so a parent sweeps the debt
 * afterwards, and it skips the rule holds and the check runner. A `prose` sweep runs the prose
 * authors themselves, so nothing is deferred.
 */
export type BulkEditProfile = 'code' | 'prose';

/**
 * Defines the modes a bulk edit marker can hold: a {@link BulkEditProfile}, or the `off` fallback.
 */
export type BulkEditSetting = BulkEditProfile | typeof BulkEditMode.fallback;

/**
 * Defines how long a marker holding a mode other than `off` stays in force, in hours since it was
 * last written.
 *
 * The lifetime is sized so that a sweep left running overnight is not cut off.
 */
export const BulkEditMarkerLifetimeHours = 24;

/**
 * Defines which registrations of one hook a bulk edit skips, per {@link BulkEditProfile}.
 *
 * For a profile, `true` skips every registration of the hook, and an array lists the first
 * arguments that still run.
 */
export type BulkEditSkip = Readonly<Partial<Record<BulkEditProfile, readonly string[] | true>>>;

/**
 * Defines which hooks a bulk edit skips, by hook identifier.
 *
 * The declaration is the single one of that decision, and `hooks.mts` reuses it, so the registry
 * and the dispatcher cannot disagree. The module imports only Node built-ins, and nothing by
 * package name, because the dispatcher decides before the worktree guard runs, and the registry
 * imports zod by package name.
 *
 * Under `code`, `write-scope-reminder` still runs its gate, whose registration passes no first
 * argument and so reads as `''`, and its `record` registration, so prose stays refused and the
 * debt stays recorded.
 */
export const BulkEditSkips: Readonly<
  Record<'check-runner' | 'write-scope-reminder', BulkEditSkip>
> = {
  'check-runner': { code: true, prose: true },
  'write-scope-reminder': { code: ['', 'record'], prose: true },
};

/**
 * Defines the facts {@link isSkippedUnderBulkEdit} decides from: the hook identifier, the first
 * registration argument and the mode value, which the dispatcher knows before it loads anything.
 */
export interface BulkEditQuery {
  readonly firstArgument?: string;
  readonly hookId: string | undefined;
  readonly mode: string | undefined;
}

/**
 * Decides whether a hook registration is skipped under the current bulk edit mode.
 *
 * The decision reads the raw mode value {@link BulkEditMarker.state} resolves, so an unrecognised
 * value such as `On` means off and a skipped hook costs one process start with no module load.
 */
export const isSkippedUnderBulkEdit = ({ firstArgument, hookId, mode }: BulkEditQuery): boolean => {
  if (mode !== 'code' && mode !== 'prose') {
    return false;
  }
  const skip = Object.entries(BulkEditSkips).find(([id]) => id === hookId)?.[1][mode];
  return skip === true || (skip !== undefined && !skip.includes(firstArgument ?? ''));
};
