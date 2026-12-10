import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { baseOf } from '@tooling/github/git';

import type { ReflowOptions, ReflowQueue, ReflowStep } from './arguments.mts';
import type { InventoryRow } from './inventory.mts';
import type { ReflowedText } from './twins.mts';
import type { QueueEntry, QueueName } from '../../../../sweeps/comments/index.mts';
import type { LineDelta, ReflowChange, ReflowTarget } from '../../../../sweeps/files/index.mts';

import { analyzeText, langOf, processText } from '../../../../sweeps/comments/index.mts';
import { FileReflow, jsonLines } from '../../../../sweeps/files/index.mts';
import { resolveScope, ruleUnitOf, scopeSourceAt } from '../../../../sweeps/index.mts';

import { AllQueues, isScoped, isUnselected } from './arguments.mts';
import { inventoryOf, isInArea, rowsFromFiles, rowsFromList, sampleRows } from './inventory.mts';
import { twinCheck } from './twins.mts';

/**
 * Defines the command's options with the checkout root resolved.
 */
export interface RunOptions extends ReflowOptions {
  readonly root: string;
}

interface ChangedFile extends LineDelta {
  readonly comments: number;
  readonly path: string;
  readonly stripped: number;
}

interface Failure {
  readonly path: string;
  readonly reason: string;
}

interface Stats {
  added: number;
  changed: number;
  files: number;
  reflowed: number;
  removed: number;
  stripped: number;
}

interface RowsRun {
  readonly options: RunOptions;
  readonly outDir: string | undefined;
  readonly queueOut: string | undefined;
  readonly rows: readonly InventoryRow[];
}

const QueueFiles: readonly QueueName[] = [
  'stripped',
  'refs',
  'todos',
  'history',
  'inline',
  'skipped',
  'failed',
  'excluded',
];
const StepQueues = ['case', 'durable'] as const satisfies readonly (QueueName & ReflowStep)[];

type StepQueue = (typeof StepQueues)[number];

const isStepQueue = (name: QueueName): name is StepQueue => StepQueues.includes(name as StepQueue);

const print = (line: string): void => {
  stdout.write(line);
};

const selectRows = (
  options: RunOptions,
  inventory: () => readonly InventoryRow[],
): InventoryRow[] => {
  if (options.list !== undefined) {
    return rowsFromList(options.list);
  }
  if (options.areas.length > 0) {
    return inventory().filter(row => options.areas.some(area => isInArea({ area, row })));
  }
  if (options.sample) {
    return sampleRows({
      count: options.sample,
      excludeAreas: options.excludeAreas,
      rows: inventory(),
      seed: options.seed,
    });
  }
  throw new Error('pass --list, --area or --sample');
};

const isChosenQueue = (name: QueueName, queueList: readonly ReflowQueue[]): boolean =>
  !AllQueues.some(choice => choice === name) || queueList.some(choice => choice === name);

class CommentReflow extends FileReflow {
  private readonly batch: RowsRun;
  private readonly changedFiles: ChangedFile[] = [];
  private readonly failures: Failure[] = [];
  private readonly outputs = new Map<string, ReflowedText>();
  private pending = { reflowed: 0, stripped: 0 };
  private readonly queues: Record<QueueName, QueueEntry[]> = {
    case: [],
    durable: [],
    excluded: [],
    failed: [],
    history: [],
    inline: [],
    ledger: [],
    refs: [],
    skipped: [],
    stripped: [],
    todos: [],
  };
  private readonly stats: Stats = {
    added: 0,
    changed: 0,
    files: 0,
    reflowed: 0,
    removed: 0,
    stripped: 0,
  };

  constructor(batch: RowsRun) {
    super({
      files: batch.rows.map(row => row.path),
      mode: batch.options.mode,
      root: batch.options.root,
    });
    this.batch = batch;
  }

  protected finish(): void {
    const twins = this.batch.options.twins
      ? twinCheck({ outputs: this.outputs, root: this.batch.options.root })
      : [];

    if (this.batch.options.verbose || this.batch.options.mode === 'dry') {
      for (const file of this.changedFiles) {
        print(
          `M ${file.path} (+${file.added} -${file.removed}, ${file.comments} comments, ` +
            `${file.stripped} refs stripped)`,
        );
      }
    }
    for (const failure of this.failures) {
      print(`FAILED ${failure.path}: ${failure.reason}`);
    }
    print(
      `${this.batch.options.mode === 'apply' ? 'applied' : 'dry-run'} ` +
        `[steps: ${this.batch.options.steps.join(',') || 'none'}; ` +
        `queues: ${this.batch.options.queueList.join(',') || 'none'}]: ` +
        `${this.stats.files} files read, ${this.stats.changed} changed, ` +
        `${this.stats.reflowed} comments reflowed, ${this.stats.stripped} refs stripped, ` +
        `+${this.stats.added} -${this.stats.removed} lines`,
    );
    print(
      Object.entries(this.queues)
        .map(([name, entries]) => `${name}=${entries.length}`)
        .join(' '),
    );

    if (this.batch.queueOut === undefined) {
      return;
    }
    mkdirSync(this.batch.queueOut, { recursive: true });
    for (const name of QueueFiles) {
      if (isChosenQueue(name, this.batch.options.queueList)) {
        writeFileSync(join(this.batch.queueOut, `${name}.jsonl`), jsonLines(this.queues[name]));
      }
    }
    for (const name of StepQueues) {
      if (this.batch.options.steps.includes(name)) {
        writeFileSync(join(this.batch.queueOut, `${name}.jsonl`), jsonLines(this.queues[name]));
      }
    }
    if (this.batch.options.queueList.includes('ledger')) {
      writeFileSync(
        join(this.batch.queueOut, 'jsdoc-ledger.tsv'),
        this.queues.ledger
          .map(entry => `${String(entry.path)}:${String(entry.line)} | ${String(entry.reason)}`)
          .join('\n') + (this.queues.ledger.length > 0 ? '\n' : ''),
      );
    }
    if (this.batch.options.twins) {
      writeFileSync(join(this.batch.queueOut, 'twins.jsonl'), jsonLines(twins));
    }
  }

  protected process({ path, text }: ReflowTarget): null | string {
    const lang = langOf(path);
    if (lang === null) {
      this.recordExclusion(path, 'no handler for this file type');
      return null;
    }
    this.stats.files++;
    const result = processText({
      expand: this.batch.options.steps.includes('expand'),
      lang,
      path,
      refsAuto: this.batch.options.steps.includes('refs-auto'),
      text,
      wrap: this.batch.options.steps.includes('wrap'),
    });
    this.outputs.set(path, { out: result.out, text });
    this.pending = { reflowed: result.reflowed, stripped: result.stripped };
    if (result.error !== null) {
      this.emit('skipped', { form: 'file', line: 0, path, reason: `unparsable: ${result.error}` });
    }
    if (result.failed !== null) {
      this.failures.push({ path, reason: result.failed });
      this.emit('failed', { path, reason: result.failed });
    }
    for (const skip of result.skips) {
      this.emit('skipped', { path, ...skip });
    }
    for (const strip of result.strips) {
      this.emit('stripped', {
        after: strip.after,
        before: strip.before,
        inputLine: strip.line,
        path,
      });
    }
    analyzeText({ emit: this.emit, lang, path, text: result.out });
    return result.out;
  }

  protected recordChange({ after, before, delta, path }: ReflowChange): void {
    this.stats.changed++;
    this.stats.reflowed += this.pending.reflowed;
    this.stats.stripped += this.pending.stripped;
    this.stats.added += delta.added;
    this.stats.removed += delta.removed;
    this.changedFiles.push({
      ...delta,
      comments: this.pending.reflowed,
      path,
      stripped: this.pending.stripped,
    });
    if (this.batch.outDir !== undefined) {
      const destination = join(this.batch.outDir, path);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, after);
      const original = join(this.batch.outDir, '.orig', path);
      mkdirSync(dirname(original), { recursive: true });
      writeFileSync(original, before);
    }
  }

  protected recordExclusion(path: string, reason: string): void {
    this.emit('excluded', { path, reason });
  }

  private readonly emit = (type: QueueName, entry: QueueEntry): void => {
    if (!isStepQueue(type) || this.batch.options.steps.includes(type)) {
      this.queues[type].push(entry);
    }
  };
}

const ProseNote =
  'Run `yarn workspace @tooling/agents bulk-edit prose` before the judge step, and `bulk-edit ' +
  'off` after.';

/**
 * Reflows the comments of the files the options select, writes the queues the later steps read, and
 * settles once every selected file is reflowed.
 *
 * Where the options select no files, the run defaults `--branch` to the base of the current
 * branch's pull request. With `--twins`, the scope is split by {@link ruleUnitOf}.
 */
export const runReflow = async (given: RunOptions): Promise<void> => {
  const options: RunOptions = isUnselected(given)
    ? { ...given, branch: baseOf(given.root).ref }
    : given;
  const { outDir, queueOut, root } = options;
  if (!isScoped(options)) {
    const inventory = (): readonly InventoryRow[] => inventoryOf({ file: options.inventory, root });

    await new CommentReflow({
      options,
      outDir,
      queueOut,
      rows: selectRows(options, inventory),
    }).run();
    return;
  }
  const { areas } = resolveScope({
    all: options.all,
    branch: options.branch,
    exclude: options.exclude,
    kind: 'comment',
    scope: options.scope,
    source: scopeSourceAt(root),
    split: options.split,
    ...(options.twins ? { unitOf: ruleUnitOf } : {}),
  });
  const isSplit = options.split > 1;
  for (const area of areas) {
    const rows = rowsFromFiles(area.files);

    const inArea = (directory: string | undefined): string | undefined =>
      directory !== undefined && isSplit ? join(directory, area.name) : directory;

    if (isSplit) {
      print(`${area.name}: ${String(rows.length)} files`);
    }
    await new CommentReflow({
      options,
      outDir: inArea(outDir),
      queueOut: inArea(queueOut),
      rows,
    }).run();
  }
  print(ProseNote);
};
