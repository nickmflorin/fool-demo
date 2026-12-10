import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { z } from 'zod';
import { ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';

import { jsonLines } from '../../../../sweeps/files/index.mts';

import { titleRefsOf, withoutTitleRefs } from './titles.mts';

/**
 * Defines what the title-references command is run with: its arguments, the directory they resolve
 * against, and the checkout root it reads and writes files in.
 */
export interface TitleRefsRun {
  readonly args: readonly string[];
  readonly base: string;
  readonly root: string;
}

interface ScanOptions {
  readonly list: string;
  readonly queueOut: string;
  readonly root: string;
}

interface ApplyOptions {
  readonly dryRun: boolean;
  readonly queue: string;
  readonly root: string;
}

const CommandName = 'title-refs';

const TitleRefsCommand = Command.named(CommandName)
  .option('--dry-run', 'report the references that would be removed without writing')
  .option('--list <file>', 'a file listing the paths to scan, one per line')
  .option('--queue <file>', 'the queue of references to remove')
  .option('--queue-out <dir>', 'the directory the scanned queue is written to');

const QueueFileName = 'titles.jsonl';
const ScriptPathPattern = /\.[cm]?[jt]sx?$/;

const TitleQueueEntrySchema = z.object({
  line: z.number(),
  path: z.string(),
  removed: z.string(),
  title: z.string(),
});

const linesOf = (file: string): string[] => readFileSync(file, 'utf8').split('\n').filter(Boolean);

const scanTitles = ({ list, queueOut, root }: ScanOptions): void => {
  const entries = linesOf(list).flatMap(path =>
    ScriptPathPattern.test(path)
      ? titleRefsOf({ path, text: readFileSync(join(root, path), 'utf8') }).map(
          ({ line, removed, title }) => ({ line, path, removed, title }),
        )
      : [],
  );
  mkdirSync(queueOut, { recursive: true });
  writeFileSync(join(queueOut, QueueFileName), jsonLines(entries));
  stdout.write(`${String(entries.length)} test titles carry a trailing reference`);
};

const applyTitles = ({ dryRun, queue, root }: ApplyOptions): void => {
  const entries = linesOf(queue).map(line => TitleQueueEntrySchema.parse(JSON.parse(line)));
  let removedCount = 0;
  for (const path of new Set(entries.map(entry => entry.path))) {
    const text = readFileSync(join(root, path), 'utf8');
    const refs = titleRefsOf({ path, text }).filter(ref =>
      entries.some(
        entry => entry.path === path && entry.title === ref.title && entry.removed === ref.removed,
      ),
    );
    removedCount += refs.length;
    if (refs.length > 0 && !dryRun) {
      writeFileSync(join(root, path), withoutTitleRefs(text, refs));
    }
  }
  stdout.write(
    `${dryRun ? 'Dry-run' : 'Applied'}: ${String(removedCount)} of ${String(entries.length)} ` +
      'queued references removed',
  );
};

/**
 * Queues the test titles that end in a tracker reference, or removes the queued references from the
 * files.
 */
export const runTitleRefs = ({ args, base, root }: TitleRefsRun): void => {
  const { data, error } = TitleRefsCommand.parseArguments(args);
  if (error?.kind === ArgumentsErrorKind.Help) {
    stdout.write(error.message);
    return;
  }
  if (error !== undefined) {
    throw error;
  }
  if (data.options.queue !== undefined) {
    applyTitles({
      dryRun: data.options.dryRun === true,
      queue: resolve(base, data.options.queue),
      root,
    });
    return;
  }
  if (data.options.list === undefined || data.options.queueOut === undefined) {
    throw new TypeError('pass --list and --queue-out to scan, or --queue to apply');
  }
  scanTitles({
    list: resolve(base, data.options.list),
    queueOut: resolve(base, data.options.queueOut),
    root,
  });
};
