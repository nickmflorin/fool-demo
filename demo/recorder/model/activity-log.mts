import { appendFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { readText, writeAtomically } from '@tooling/lib/files';

import { readLinesFrom } from '../read-lines-from.mts';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  ActivityRead,
  ActivityRecord,
  RecordingMarker,
  RunRecordingLocation,
} from './types.mts';

import {
  ActivityLogFileName,
  RecordingMarkerPath,
  RunLogsDirectoryName,
  RunRecordingDirectory,
} from '../config/run-recording.mts';

import { RunRecordingFailureReason } from './constants.mts';
import { RunRecordingError } from './errors.mts';
import { ActivityRecordSchema, RecordingMarkerSchema } from './schemas.mts';

/**
 * Holds the records the hooks append while a run is recorded, and the marker that says one is.
 */
export class ActivityLog {
  readonly #primaryCheckoutRoot: string;

  private constructor(primaryCheckoutRoot: string) {
    this.#primaryCheckoutRoot = primaryCheckoutRoot;
  }

  /**
   * Whether a run is being recorded, which is the only time a hook appends a record.
   */
  public get isRecording(): boolean {
    return existsSync(this.markerFile);
  }

  /**
   * The marker of the run being recorded, or null where none is or its file does not parse.
   */
  public get marker(): null | RecordingMarker {
    const text = readText(this.markerFile);
    if (text === null) {
      return null;
    }
    const parsed = RecordingMarkerSchema.safeParse(parseJson(text).data);
    return parsed.success ? parsed.data : null;
  }

  /**
   * The directory a run's event log is written to where its command names no other.
   */
  public get runsDirectory(): string {
    return join(this.#primaryCheckoutRoot, RunRecordingDirectory, RunLogsDirectoryName);
  }

  private get file(): string {
    return join(this.#primaryCheckoutRoot, RunRecordingDirectory, ActivityLogFileName);
  }

  private get markerFile(): string {
    return join(this.#primaryCheckoutRoot, RecordingMarkerPath);
  }

  private failure(path: string, cause: unknown): RunRecordingError {
    return new RunRecordingError({ cause, path, reason: RunRecordingFailureReason.Unwritable });
  }

  public static at({ primaryCheckoutRoot }: RunRecordingLocation): ActivityLog {
    return new ActivityLog(primaryCheckoutRoot);
  }

  /**
   * Appends a record where a run is being recorded, and nothing where none is.
   */
  public append(record: ActivityRecord): Result<boolean, RunRecordingError> {
    if (!this.isRecording) {
      return { data: false };
    }
    try {
      appendFileSync(this.file, `${JSON.stringify(record)}\n`);
      return { data: true };
    } catch (error) {
      return { error: this.failure(this.file, error) };
    }
  }

  /**
   * Starts a recording: empties the activity log and writes the marker.
   */
  public begin(marker: RecordingMarker): Result<null, RunRecordingError> {
    try {
      mkdirSync(this.runsDirectory, { recursive: true });
      writeFileSync(this.file, '');
      writeAtomically({ path: this.markerFile, text: `${JSON.stringify(marker)}\n` });
      return { data: null };
    } catch (error) {
      return { error: this.failure(this.markerFile, error) };
    }
  }

  /**
   * Ends a recording by removing the marker, after which no hook appends.
   */
  public end(): void {
    rmSync(this.markerFile, { force: true });
  }

  /**
   * Reads the records appended since an offset, leaving out a line that is no activity record.
   */
  public readFrom(offset: number): ActivityRead {
    const read = readLinesFrom(this.file, offset);
    return {
      offset: read.offset,
      records: read.lines.flatMap(line => {
        const parsed = ActivityRecordSchema.safeParse(parseJson(line).data);
        return parsed.success ? [parsed.data] : [];
      }),
    };
  }
}
