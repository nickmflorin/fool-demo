import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type { DerivedRunEvent, RunEvent, RunLogAppend } from './types.mts';

import { RunRecordingFailureReason } from './constants.mts';
import { RunRecordingError } from './errors.mts';
import { RunEventBodySchema, RunEventEnvelopeSchema } from './schemas.mts';

/**
 * Writes a run's events to one JSON Lines file, numbered in the order they are written.
 */
export class RunLog {
  public get path(): string {
    return this.#path;
  }

  readonly #path: string;

  private constructor(path: string) {
    this.#path = path;
  }

  /**
   * Creates an empty log at a path, replacing a file already there.
   */
  public static create(path: string): Result<RunLog, RunRecordingError> {
    try {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, '');
      return { data: new RunLog(path) };
    } catch (error) {
      return {
        error: new RunRecordingError({
          cause: error,
          path,
          reason: RunRecordingFailureReason.Unwritable,
        }),
      };
    }
  }

  /**
   * Appends events numbered from a sequence number, leaving out each one whose shape the dashboard
   * would not read.
   */
  public append(
    events: readonly DerivedRunEvent[],
    sequence: number,
  ): Result<RunLogAppend, RunRecordingError> {
    const lines: string[] = [];
    const refused: string[] = [];
    for (const { at, body, source } of events) {
      const envelope = RunEventEnvelopeSchema.safeParse({
        at,
        seq: sequence + lines.length,
        source,
      });
      const own = RunEventBodySchema.safeParse(body);
      if (envelope.success && own.success) {
        lines.push(JSON.stringify({ ...envelope.data, ...own.data } satisfies RunEvent));
      } else {
        const issues = [...(envelope.error?.issues ?? []), ...(own.error?.issues ?? [])].map(
          issue => `${issue.path.join('.')}: ${issue.message}`,
        );
        refused.push(`${body.kind} (${issues.join('; ')})`);
      }
    }
    if (lines.length === 0) {
      return { data: { refused, written: 0 } };
    }
    try {
      appendFileSync(this.#path, `${lines.join('\n')}\n`);
    } catch (error) {
      return {
        error: new RunRecordingError({
          cause: error,
          path: this.#path,
          reason: RunRecordingFailureReason.Unwritable,
        }),
      };
    }
    return { data: { refused, written: lines.length } };
  }
}
