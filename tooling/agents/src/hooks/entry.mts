import { realpathSync, writeSync } from 'node:fs';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import type { RunHookOptions } from './run-hook.mts';

import {
  BulkEditStateDir,
  isSkippedUnderBulkEdit,
} from '../../../monorepo/src/config/bulk-edit.mts';
import {
  HookFallbackChannel,
  HookFallbackSignal,
  HookFallbackVariable,
} from '../../../monorepo/src/config/hook-fallback.mts';
import { BulkEditMarker } from '../../../monorepo/src/model/claude/bulk-edit-marker.mts';

interface RunHookEntryOptions {
  readonly argv: readonly string[];
  readonly onAnswer?: RunHookOptions<string>['answer'];
  readonly onHold?: RunHookOptions<string>['onHold'];
  readonly payload: string;
}

/**
 * Defines a failed hook run, wrapping the value it threw.
 *
 * JavaScript can throw `null` or `undefined`, so a bare thrown value could not stand apart from a
 * run with no failure.
 */
export interface HookEntryFailure {
  readonly failure: unknown;
}

const acknowledgeFallbackRun = (): void => {
  if (process.env[HookFallbackVariable.Active] === undefined) {
    return;
  }
  try {
    writeSync(HookFallbackChannel, `${HookFallbackSignal.Answered}\n`);
  } catch (error) {
    process.stderr.write(`The fallback run could not report that it answered: ${String(error)}\n`);
  }
};

/**
 * Runs the hook the runner's arguments name in this process against a payload already read, unless
 * a bulk edit skips it.
 *
 * @throws {Error} Where a module the run loads fails to load.
 *
 * @returns {Promise<HookEntryFailure | null>}
 *   The hook run's failure, or null where it reported none.
 */
export const runHookEntry = async ({
  argv,
  onAnswer,
  onHold,
  payload,
}: RunHookEntryOptions): Promise<HookEntryFailure | null> => {
  const bulkEditMarker = new BulkEditMarker({
    root: realpathSync(fileURLToPath(new URL('../../../..', import.meta.url))),
    stateDir: process.env[BulkEditStateDir.variable],
  });
  const bulkEditState = bulkEditMarker.state({ env: process.env });
  const id = argv.at(0);
  if (isSkippedUnderBulkEdit({ firstArgument: argv.at(1), hookId: id, mode: bulkEditState.mode })) {
    const note = bulkEditMarker.noteFirstSkip({ payload, state: bulkEditState });
    if (note !== null) {
      process.stderr.write(`${note}\n`);
    }
    acknowledgeFallbackRun();
    return null;
  }
  const { runHookInProcess } = await import('./run-in-process.mts');
  const failures: unknown[] = [];
  const isDispatched = await runHookInProcess(id, argv.slice(1), {
    input: Readable.from([payload]),
    onAnswer,
    onFailure: error => {
      failures.push(error);
    },
    onHold,
  });
  if (failures.length > 0) {
    return { failure: failures.at(0) };
  }
  if (isDispatched) {
    acknowledgeFallbackRun();
  }
  return null;
};
