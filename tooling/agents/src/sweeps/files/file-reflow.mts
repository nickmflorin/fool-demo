import { existsSync, lstatSync } from 'node:fs';
import { join } from 'node:path';

import { exclusionOf } from '../comments/index.mts';

import { SourceFileText } from './source-file-text.mts';

/**
 * Defines the prefix of the reason recorded for a file that is not valid UTF-8, followed by a
 * colon and the decoder's message.
 */
export const InvalidUtf8Reason = 'invalid UTF-8';

/**
 * Defines how many lines a rewrite added and removed.
 */
export interface LineDelta {
  readonly added: number;
  readonly removed: number;
}

/**
 * Defines what a {@link FileReflow} runs over.
 */
export interface FileReflowInput {
  /**
   * The paths to reflow, relative to the root.
   */
  readonly files: readonly string[];
  readonly mode: 'apply' | 'dry';
  readonly root: string;
}

/**
 * Defines a file a {@link FileReflow} addresses, by both forms of its path.
 */
export interface ReflowPath {
  readonly absolute: string;
  /**
   * The path relative to the checkout root.
   */
  readonly path: string;
}

/**
 * Defines a file a {@link FileReflow} is about to rewrite.
 */
export interface ReflowTarget extends ReflowPath {
  /**
   * The file's text with its byte order mark removed and its line endings normalized to `\n`.
   */
  readonly text: string;
}

/**
 * Defines the rewrite a {@link FileReflow} made to one file.
 */
export interface ReflowChange {
  readonly after: string;
  readonly before: string;
  readonly delta: LineDelta;
  readonly path: string;
}

const lineDeltaOf = (before: string, after: string): LineDelta => {
  const counts = new Map<string, number>();
  for (const line of before.split('\n')) {
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  let added = 0;
  for (const line of after.split('\n')) {
    const count = counts.get(line) ?? 0;
    if (count > 0) {
      counts.set(line, count - 1);
    } else {
      added++;
    }
  }
  let removed = 0;
  for (const count of counts.values()) {
    removed += count;
  }
  return { added, removed };
};

/**
 * Serializes each entry as one line of JSON, with a closing newline where there is any entry.
 */
export const jsonLines = (entries: readonly unknown[]): string =>
  entries.map(entry => JSON.stringify(entry)).join('\n') + (entries.length > 0 ? '\n' : '');

/**
 * Coordinates reading, rewriting and restoring each file a reflow command selects.
 */
export abstract class FileReflow {
  protected readonly input: FileReflowInput;

  constructor(input: FileReflowInput) {
    this.input = input;
  }

  /**
   * Reflows every file in turn, writing a changed file only in apply mode, and then finishes.
   */
  public async run(): Promise<void> {
    for (const path of this.input.files) {
      await this.reflowFile(path);
    }
    await this.finish();
  }

  protected abstract finish(): Promise<void> | void;

  protected abstract process(target: ReflowTarget): null | Promise<null | string> | string;

  protected abstract recordChange(change: ReflowChange): void;

  protected abstract recordExclusion(path: string, reason: string): void;

  protected refusal(_target: ReflowPath): null | Promise<null | string> | string {
    return null;
  }

  private exclude(path: string, reason: string): null {
    this.recordExclusion(path, reason);
    return null;
  }

  private async readable(target: ReflowPath): Promise<null | SourceFileText> {
    if (!existsSync(target.absolute)) {
      return this.exclude(target.path, 'missing');
    }
    if (lstatSync(target.absolute).isSymbolicLink()) {
      return this.exclude(target.path, 'symlink');
    }
    const refusal = await this.refusal(target);
    if (refusal !== null) {
      return this.exclude(target.path, refusal);
    }
    const { error, file } = SourceFileText.read(target.absolute);
    if (error !== undefined) {
      return this.exclude(target.path, `${InvalidUtf8Reason}: ${error.message}`);
    }
    const exclusion = exclusionOf({ head: file.head, path: target.path });
    if (exclusion !== null) {
      return this.exclude(target.path, exclusion);
    }
    return file.hasMixedLineEndings ? this.exclude(target.path, 'mixed line endings') : file;
  }

  private async reflowFile(path: string): Promise<void> {
    const target = { absolute: join(this.input.root, path), path };
    const file = await this.readable(target);
    if (file === null) {
      return;
    }
    const out = await this.process({ ...target, text: file.text });
    if (out === null || out === file.text) {
      return;
    }
    this.recordChange({
      after: out,
      before: file.text,
      delta: lineDeltaOf(file.text, out),
      path,
    });
    if (this.input.mode === 'apply') {
      file.write(out);
    }
  }
}
