import fs from 'node:fs';
import path from 'node:path';

import type { PullRequestRow } from './pull-request-row.mts';
import type { Palette } from '../render/palette.mts';

const TargetLimit = 40;
const IdleText = '...';
const ThinkingText = 'thinking';
const PathSeparatorPattern = /[/\\]/;

interface ActivityRowOptions {
  readonly pullRequest: PullRequestRow;
  readonly record: ActivityRecord;
}

interface ActivityRecordOptions {
  readonly sessionId: string;
  readonly temporaryDirectory: string;
}

/**
 * Owns the file that records what a session is doing at the moment, for the activity row to show.
 */
export class ActivityRecord {
  private readonly file: null | string;

  constructor({ sessionId, temporaryDirectory }: ActivityRecordOptions) {
    this.file =
      sessionId === '' || PathSeparatorPattern.test(sessionId)
        ? null
        : path.join(temporaryDirectory, `claude-activity-${sessionId}`);
  }

  clear(): void {
    this.write('');
  }

  markThinking(): void {
    this.write(ThinkingText);
  }

  read(): string {
    if (this.file === null || fs.statSync(this.file, { throwIfNoEntry: false }) === undefined) {
      return '';
    }
    return fs.readFileSync(this.file, 'utf8');
  }

  record(toolName: string, target: string): void {
    const firstLine = target.split('\n', 1).join('').slice(0, TargetLimit);
    this.write(firstLine === '' ? toolName : `${toolName}: ${firstLine}`);
  }

  private write(content: string): void {
    if (this.file !== null) {
      fs.writeFileSync(this.file, content);
    }
  }
}

/**
 * Renders the second row of the status line, which shows what the session is doing beside its pull
 * request.
 */
export class ActivityRow {
  private readonly options: ActivityRowOptions;

  constructor(options: ActivityRowOptions) {
    this.options = options;
  }

  render(palette: Palette): string {
    const activity = this.options.record.read();
    const text = palette.dim(activity === '' ? IdleText : activity);
    const cell = this.options.pullRequest.render(palette);
    if (cell === null) {
      return ' '.repeat(this.options.pullRequest.gutter) + text;
    }
    return cell + palette.bar + text;
  }
}
