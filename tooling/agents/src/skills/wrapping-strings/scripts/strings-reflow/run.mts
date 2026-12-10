import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { format, getFileInfo, resolveConfig } from 'prettier';
import { stdout } from '@larder/node-lib/output/stdout';
import { isScriptPath } from '@tooling/monorepo/config/extensions';

import type { StringsOptions } from './arguments.mts';
import type { Formatter } from './settle.mts';
import type { QueueEntry } from './split.mts';
import type { ReflowChange, ReflowPath, ReflowTarget } from '../../../../sweeps/files/index.mts';

import { FileReflow, jsonLines } from '../../../../sweeps/files/index.mts';
import { resolveScope, scopeSourceAt } from '../../../../sweeps/index.mts';

import { processText } from './process-text.mts';

/**
 * Defines the command's options with the checkout root resolved.
 */
export interface RunOptions extends StringsOptions {
  readonly root: string;
}

interface Stats {
  changed: number;
  excluded: number;
  failed: number;
  files: number;
  packed: number;
  split: number;
  unsplittable: number;
}

interface Batch {
  readonly files: readonly string[];
  readonly queueOut: string | undefined;
}

interface BatchRun {
  readonly batch: Batch;
  readonly options: RunOptions;
  readonly stats: Stats;
}

const IgnoreFile = '.prettierignore';

const print = (line: string): void => {
  stdout.write(line);
};

const formatterFor = async (absolute: string): Promise<Formatter> => {
  const config = (await resolveConfig(absolute, { editorconfig: true })) ?? {};
  return text => format(text, { ...config, filepath: absolute });
};

const isPrettierIgnored = async (absolute: string, root: string): Promise<boolean> => {
  const info = await getFileInfo(absolute, { ignorePath: join(root, IgnoreFile) });
  return info.ignored;
};

const batchesOf = (options: RunOptions): Batch[] => {
  const { list, queueOut, root } = options;
  if (list !== undefined) {
    const files = readFileSync(list, 'utf8')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean);
    return [{ files, queueOut }];
  }
  const { areas } = resolveScope({
    all: options.all,
    branch: options.branch,
    exclude: options.exclude,
    kind: 'code',
    scope: options.scope,
    source: scopeSourceAt(root),
    split: options.split,
  });
  const isSplit = options.split > 1;
  return areas.map(area => ({
    files: area.files,
    queueOut: queueOut !== undefined && isSplit ? join(queueOut, area.name) : queueOut,
  }));
};

class StringsReflow extends FileReflow {
  private readonly job: BatchRun;
  private pending = { packed: 0, split: 0 };
  private readonly unsplittable: QueueEntry[] = [];

  constructor(job: BatchRun) {
    super({ files: job.batch.files, mode: job.options.mode, root: job.options.root });
    this.job = job;
  }

  protected finish(): void {
    if (this.job.batch.queueOut !== undefined) {
      mkdirSync(this.job.batch.queueOut, { recursive: true });
      writeFileSync(
        join(this.job.batch.queueOut, 'unsplittable.jsonl'),
        jsonLines(this.unsplittable),
      );
    }
  }

  protected async process({ absolute, path, text }: ReflowTarget): Promise<null | string> {
    const formatter = await formatterFor(absolute);
    if ((await formatter(text)) !== text) {
      this.recordExclusion(path, 'not Prettier-formatted');
      return null;
    }
    this.job.stats.files++;
    const result = await processText({
      formatter,
      path,
      steps: this.job.options.steps,
      text,
      width: this.job.options.width,
    });
    if (result.failed !== null) {
      this.job.stats.failed++;
      print(`FAILED ${path}: ${result.failed}`);
      return null;
    }
    this.unsplittable.push(...result.queue);
    this.job.stats.unsplittable += result.queue.length;
    this.pending = { packed: result.packed, split: result.split };
    return result.out;
  }

  protected recordChange({ delta, path }: ReflowChange): void {
    this.job.stats.changed++;
    this.job.stats.split += this.pending.split;
    this.job.stats.packed += this.pending.packed;
    print(
      `M ${path} (+${String(delta.added)} -${String(delta.removed)} lines, ` +
        `${String(this.pending.split)} strings split, ` +
        `${String(this.pending.packed)} chains packed)`,
    );
  }

  protected recordExclusion(path: string, reason: string): void {
    this.job.stats.excluded++;
    print(`EXCLUDED ${path}: ${reason}`);
  }

  protected async refusal({ absolute, path }: ReflowPath): Promise<null | string> {
    if (!isScriptPath(path)) {
      return 'not a script file';
    }
    return (await isPrettierIgnored(absolute, this.job.options.root))
      ? 'ignored by Prettier'
      : null;
  }
}

/**
 * Reflows the overlong strings of each file the options select, skipping an excluded file even
 * where `--list` names it, and writes the changes only in apply mode. The run prints each file it
 * changes or fails on, each excluded file with its reason, and a closing summary.
 */
export const runStringsReflow = async (options: RunOptions): Promise<void> => {
  const stats: Stats = {
    changed: 0,
    excluded: 0,
    failed: 0,
    files: 0,
    packed: 0,
    split: 0,
    unsplittable: 0,
  };
  for (const batch of batchesOf(options)) {
    await new StringsReflow({ batch, options, stats }).run();
  }
  print(
    `${options.mode === 'apply' ? 'applied' : 'dry-run'}: ${String(stats.files)} files read, ` +
      `${String(stats.changed)} changed, ${String(stats.split)} split, ${String(stats.packed)} ` +
      `packed, ${String(stats.unsplittable)} unsplittable`,
  );
  print(`excluded=${String(stats.excluded)} failed=${String(stats.failed)}`);
};
