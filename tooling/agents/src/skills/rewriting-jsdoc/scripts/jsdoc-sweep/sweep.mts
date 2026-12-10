import { readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';

import { SweepKind, SweepKinds } from '@tooling/monorepo/config/sweeps';

import type { ScriptLang } from '../../../../sweeps/comments/index.mts';
import type {
  ScopeArea,
  ScopeSource,
  ShardItem,
  ShardRole,
  SweepShard,
} from '../../../../sweeps/index.mts';

import { blocksOf } from '../../../../jsdoc/index.mts';
import { isDirective, ScriptComments } from '../../../../sweeps/comments/index.mts';
import {
  roleOf,
  shardItems,
  Sweep,
  sweepArgumentsOf,
  writeShard,
} from '../../../../sweeps/index.mts';
import { SymbolIndex } from '../../../../sweeps/symbols/index.mts';

const JsdocSweepItemNames = ['blocks', 'comments'] as const;
const ScriptLangByExtension: Readonly<Partial<Record<string, ScriptLang>>> = {
  '.cjs': 'cjs',
  '.cts': 'cts',
  '.js': 'js',
  '.jsx': 'jsx',
  '.mjs': 'mjs',
  '.mts': 'mts',
  '.ts': 'ts',
  '.tsx': 'tsx',
};
const ExtraFlags = ['fix', 'items', 'shardSize', 'specs'] as const;
const ContextLineCap = 5;
const ProseNote =
  'Run `yarn workspace @tooling/agents bulk-edit prose` before dispatching the ' +
  `${SweepKinds.jsdoc.agent} shards, and \`bulk-edit off\` after.`;

/**
 * Defines the names of the rewrites a JSDoc sweep can apply to an item.
 */
export type JsdocFixName = (typeof SweepKinds.jsdoc.fixNames)[number];

/**
 * Defines the kinds of item a JSDoc sweep can list.
 */
export type JsdocSweepItemName = (typeof JsdocSweepItemNames)[number];

/**
 * Defines the options the `jsdoc:sweep` command takes, once parsed and validated.
 *
 * Under `--items comments` an item is an inline comment with the code that follows it, listed for
 * the `extract` fix alone, so the fixes are then `extract` and nothing else.
 */
export interface JsdocSweepArguments {
  readonly all: boolean;
  readonly branch: string | undefined;
  readonly exclude: readonly string[];
  readonly fixes: readonly JsdocFixName[];
  readonly items: JsdocSweepItemName;
  readonly out: string;
  readonly scope: readonly string[];
  readonly shardSize: number;
  /**
   * Whether the sweep lists the scope's spec files instead of its source files.
   *
   * A spec's blocks answer to the testing rules, which the `jsdoc-rewriter` digest does not carry,
   * so the two sets are swept in separate runs under separate briefs rather than mixed in one
   * shard.
   */
  readonly specs: boolean;
  readonly split: number;
}

/**
 * Defines one shard of an area as its brief lists it: where the shard was written, the files it
 * covers, the number of blocks it holds and the role it is dispatched under.
 */
export interface JsdocBriefShard {
  readonly dir: string;
  readonly files: readonly string[];
  readonly items: number;
  readonly role: ShardRole;
}

/**
 * Defines what a JSDoc sweep prepared for one area: its brief, the counts of files and blocks, and
 * its shards.
 */
export interface JsdocAreaSummary {
  readonly blocks: number;
  readonly briefPath: string;
  readonly files: number;
  readonly name: string;
  readonly shards: readonly JsdocBriefShard[];
}

/**
 * Defines what {@link prepareJsdocSweep} takes: the parsed arguments, the checkout root and the
 * source the scope resolves against.
 */
export interface JsdocSweepOptions {
  readonly args: JsdocSweepArguments;
  readonly root: string;
  readonly source: ScopeSource;
}

interface ItemsOfFileOptions {
  readonly file: string;
  readonly root: string;
}

interface LinkQueue {
  readonly index: SymbolIndex;
  readonly onlyLinked: boolean;
}

interface BlockItemsOfFileOptions extends ItemsOfFileOptions {
  readonly links: LinkQueue | null;
}

const isJsdocFixName = (name: string): name is JsdocFixName =>
  SweepKinds.jsdoc.fixNames.includes(name as JsdocFixName);

const isJsdocSweepItemName = (name: string): name is JsdocSweepItemName =>
  JsdocSweepItemNames.includes(name as JsdocSweepItemName);

const itemNameOf = (value: string | undefined): JsdocSweepItemName => {
  if (value === undefined) {
    return 'blocks';
  }
  if (!isJsdocSweepItemName(value)) {
    throw new Error(`unknown --items "${value}"; the items are ${JsdocSweepItemNames.join(', ')}`);
  }
  return value;
};

const fixesOf = (list: string): JsdocFixName[] =>
  list.split(',').flatMap(entry => {
    const name = entry.trim();
    if (name === '') {
      return [];
    }
    if (!isJsdocFixName(name)) {
      throw new Error(
        `unknown fix "${name}"; the fixes are ${SweepKinds.jsdoc.fixNames.join(', ')}`,
      );
    }
    return [name];
  });

/**
 * Parses the `jsdoc:sweep` command line into {@link JsdocSweepArguments}.
 *
 * @param {readonly string[]} args The command line, without the node binary and the script path.
 *
 * @throws {Error}
 *   If a flag is unknown, a value follows no flag, a single-valued flag has other than one value,
 *   `--fix` names an unknown rewrite, `--items` names an unknown kind of item, `--items comments`
 *   comes with a fix other than `extract`, `--split` or `--shard-size` is not a whole number of at
 *   least 1, or `--fix` or `--out` is missing.
 *
 * @returns {JsdocSweepArguments} The arguments, with the defaults applied.
 */
export const jsdocSweepArgumentsOf = (args: readonly string[]): JsdocSweepArguments => {
  const flags = sweepArgumentsOf(args, ExtraFlags);
  const fixList = flags.required(
    'fix',
    `pass --fix with at least one of ${SweepKinds.jsdoc.fixNames.join(', ')}`,
  );
  const items = itemNameOf(flags.single('items'));
  const fixes = fixesOf(fixList);
  if (items === 'comments' && (fixes.length === 0 || fixes.some(fix => fix !== 'extract'))) {
    throw new Error('--items comments takes --fix extract and no other fix');
  }
  return {
    ...flags.common(),
    fixes,
    items,
    shardSize: flags.count('shardSize', SweepKinds.jsdoc.shardSize),
    specs: flags.has('specs'),
  };
};

const contextOf = (lines: readonly string[], endLine: number): string => {
  const following = lines.slice(endLine);
  const start = following.findIndex(line => line.trim() !== '');
  if (start === -1) {
    return '';
  }
  const context: string[] = [];
  for (const line of following.slice(start, start + ContextLineCap)) {
    context.push(line);
    if (line.includes('{') || line.includes(';')) {
      break;
    }
  }
  return context.join('\n');
};

type ScannedComment = ScriptComments['comments'][number];

/**
 * Reports whether a scanned comment is an inline comment a reader meets, rather than a JSDoc block
 * or a directive.
 *
 * A directive is read by a tool rather than by a reader, so no why lives in it to extract.
 */
const isInlineComment = (comment: ScannedComment): boolean =>
  (comment.kind === 'line' || comment.kind === 'block') &&
  !(comment.text.startsWith('/**') && comment.text !== '/**/') &&
  !isDirective(comment.text);

type CommentRun = [ScannedComment, ...ScannedComment[]];

const commentRunsOf = (comments: readonly ScannedComment[]): CommentRun[] => {
  const runs: CommentRun[] = [];
  for (const comment of comments.filter(isInlineComment)) {
    const run = runs.at(-1);
    const previous = run?.at(-1);
    if (
      run !== undefined &&
      previous !== undefined &&
      comment.kind === 'line' &&
      previous.kind === 'line' &&
      comment.standalone &&
      previous.standalone &&
      comment.line === previous.line + 1 &&
      comment.lead === previous.lead
    ) {
      run.push(comment);
    } else {
      runs.push([comment]);
    }
  }
  return runs;
};

const commentItemsOfFile = ({ file, root }: ItemsOfFileOptions): ShardItem[] => {
  const lang = ScriptLangByExtension[extname(file)];
  if (lang === undefined) {
    return [];
  }
  const text = readFileSync(resolve(root, file), 'utf8');
  const scanned = new ScriptComments(text, lang);
  if (scanned.error !== null) {
    return [];
  }
  const lines = text.split('\n');
  return commentRunsOf(scanned.comments).map((run): ShardItem => {
    const last = run[run.length - 1];
    return {
      context: contextOf(lines, last.endLine + 1),
      kind: 'comment',
      line: run[0].line + 1,
      path: file,
      text: lines.slice(run[0].line, last.endLine + 1).join('\n'),
    };
  });
};

const itemsOfFile = ({ file, links, root }: BlockItemsOfFileOptions): ShardItem[] => {
  const lines = readFileSync(resolve(root, file), 'utf8').split('\n');
  return blocksOf(file, { root }).flatMap(({ block }) => {
    const item = {
      context: contextOf(lines, block.endLine),
      kind: block.kind,
      line: block.line,
      path: file,
      text: lines.slice(block.line - 1, block.endLine).join('\n'),
    };
    const names = links === null ? [] : links.index.linkableNamesIn(block.text, file);
    if (names.length > 0) {
      return [{ ...item, links: names }];
    }
    return links?.onlyLinked ? [] : [item];
  });
};

class JsdocSweep extends Sweep<ShardItem, JsdocBriefShard, JsdocAreaSummary> {
  protected readonly kind = SweepKind.Jsdoc;
  private links: LinkQueue | null = null;
  private readonly options: JsdocSweepOptions;

  public constructor(options: JsdocSweepOptions) {
    super(options.args, options.source);
    this.options = options;
  }

  protected override readonly afterScope = (): void => {
    this.links = this.options.args.fixes.includes('link')
      ? {
          index: new SymbolIndex({ root: this.options.root }),
          onlyLinked: this.options.args.fixes.every(fix => fix === 'link'),
        }
      : null;
  };

  protected briefFieldsOf(): Readonly<Record<string, unknown>> {
    return { fixes: this.options.args.fixes };
  }

  protected itemsOf(area: ScopeArea): ShardItem[] {
    return this.filesOf(area).flatMap(file =>
      this.options.args.items === 'comments'
        ? commentItemsOfFile({ file, root: this.options.root })
        : itemsOfFile({ file, links: this.links, root: this.options.root }),
    );
  }

  protected shardsOf(items: ShardItem[]): SweepShard<ShardItem>[] {
    return shardItems(items, { size: this.options.args.shardSize });
  }

  protected summaryOf(
    area: ScopeArea,
    items: ShardItem[],
    briefPath: string,
    shards: JsdocBriefShard[],
  ): JsdocAreaSummary {
    return {
      blocks: items.length,
      briefPath,
      files: this.filesOf(area).length,
      name: area.name,
      shards,
    };
  }

  protected writeBriefShard(dir: string, shard: SweepShard<ShardItem>): JsdocBriefShard {
    writeShard(dir, shard);
    return { dir, files: shard.files, items: shard.items.length, role: shard.role };
  }

  private filesOf(area: ScopeArea): string[] {
    return area.files.filter(file => (roleOf(file) === 'spec') === this.options.args.specs);
  }
}

/**
 * Writes the shards and the brief of each area in scope, and returns a summary of each area.
 *
 * The items are JSDoc blocks, or under `--items comments` the inline comments with the code that
 * follows each, listed for the `extract` fix alone.
 *
 * Under the `link` fix each block carries the backticked names it could link, and a run whose only
 * fix is `link` lists only the blocks that have some.
 */
export const prepareJsdocSweep = (options: JsdocSweepOptions): JsdocAreaSummary[] =>
  new JsdocSweep(options).prepare();

/**
 * Builds the lines the command prints: the kind of item listed, the totals, one line per area, and
 * the note on how to dispatch the shards.
 */
export const jsdocSweepSummaryOf = (
  areas: readonly JsdocAreaSummary[],
  items: JsdocSweepItemName = 'blocks',
): string[] => [
  `items: ${items}`,
  `areas: ${String(areas.length)}`,
  `files: ${String(areas.reduce((total, area) => total + area.files, 0))}`,
  `${items}: ${String(areas.reduce((total, area) => total + area.blocks, 0))}`,
  ...areas.map(
    area =>
      `${area.name}: ${String(area.files)} files, ${String(area.blocks)} ${items}, ` +
      `${String(area.shards.length)} shards (${area.briefPath})`,
  ),
  ProseNote,
];
