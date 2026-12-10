import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { SweepKind, SweepKinds } from '@tooling/monorepo/config/sweeps';

import type {
  ScopeArea,
  ScopeOptions,
  ScopeSource,
  SweepShard,
} from '../../../../sweeps/index.mts';

import {
  PracticesWikiPrefix,
  resolveScope,
  RuleLibraryPrefix,
  ruleUnitOf,
  Sweep,
  sweepArgumentsOf,
} from '../../../../sweeps/index.mts';

const ExtraFlags = ['fix', 'shardSize'] as const;
const ReferencePrefix = 'docs/wiki/reference/';
const ProseNote =
  'Run `yarn workspace @tooling/agents bulk-edit prose` before dispatching the ' +
  `${SweepKinds.prose.agent} shards, \`bulk-edit off\` after, and \`yarn rules:build\` once ` +
  'where the brief says rulesBuild.';

/**
 * Defines the names of the rewrites a prose sweep can apply to a page.
 */
export type ProseFixName = (typeof SweepKinds.prose.fixNames)[number];

/**
 * Defines the kinds of page a prose sweep tells apart by where the page sits: a rule under
 * `.rule-library/`, its page under `docs/wiki/practices/`, a reference page, or any other.
 */
export type ProsePageKind = 'page' | 'practices' | 'reference' | 'rule';

/**
 * Defines the roles a prose shard is dispatched under.
 *
 * A shard holding any rule or practices page is `practices`, so the skill can put it on a stronger
 * model.
 */
export type ProseShardRole = 'practices' | 'reference';

/**
 * Defines the options the `prose:sweep` command takes, once parsed and validated.
 */
export interface ProseSweepArguments {
  readonly all: boolean;
  readonly branch: string | undefined;
  readonly exclude: readonly string[];
  readonly fixes: readonly ProseFixName[];
  readonly out: string;
  readonly scope: readonly string[];
  readonly shardSize: number;
  readonly split: number;
}

/**
 * Defines one page a prose sweep lists, with its kind, its length in lines and its twin.
 *
 * A rule under `.rule-library/` and its page under `docs/wiki/practices/` are twins that
 * change together, so each names the other where both exist.
 */
export interface ProseItem {
  readonly kind: ProsePageKind;
  readonly lines: number;
  readonly path: string;
  readonly twin: null | string;
}

/**
 * Defines one shard of an area as its brief lists it: where the shard was written, the pages it
 * covers, the number of items it holds and the role it is dispatched under.
 */
export interface ProseBriefShard {
  readonly dir: string;
  readonly files: readonly string[];
  readonly items: number;
  readonly role: ProseShardRole;
}

/**
 * Defines what a prose sweep prepared for one area: its brief, its page count, its shards, and
 * whether the rule mirror is rebuilt after it.
 */
export interface ProseAreaSummary {
  readonly briefPath: string;
  readonly name: string;
  readonly pages: number;
  readonly rulesBuild: boolean;
  readonly shards: readonly ProseBriefShard[];
}

/**
 * Defines what {@link prepareProseSweep} takes: the parsed arguments, the checkout root and the
 * source the scope resolves against.
 */
export interface ProseSweepOptions {
  readonly args: ProseSweepArguments;
  readonly root: string;
  readonly source: ScopeSource;
}

const isProseFixName = (name: string): name is ProseFixName =>
  SweepKinds.prose.fixNames.includes(name as ProseFixName);

const fixesOf = (list: string): ProseFixName[] =>
  list.split(',').flatMap(entry => {
    const name = entry.trim();
    if (name === '') {
      return [];
    }
    if (!isProseFixName(name)) {
      throw new Error(
        `unknown fix "${name}"; the fixes are ${SweepKinds.prose.fixNames.join(', ')}`,
      );
    }
    return [name];
  });

/**
 * Parses the `prose:sweep` command line into {@link ProseSweepArguments}.
 *
 * @param {readonly string[]} args The command line, without the node binary and the script path.
 *
 * @throws {Error}
 *   If a flag is unknown, a value follows no flag, a single-valued flag has other than one value,
 *   `--fix` names an unknown rewrite, `--split` or `--shard-size` is not a whole number of at least
 *   1, or `--fix` or `--out` is missing.
 *
 * @returns {ProseSweepArguments}
 *   The arguments, with `--split` defaulting to 1 and `--shard-size` to 1500 lines.
 */
export const proseSweepArgumentsOf = (args: readonly string[]): ProseSweepArguments => {
  const flags = sweepArgumentsOf(args, ExtraFlags);
  const fixList = flags.required(
    'fix',
    `pass --fix with at least one of ${SweepKinds.prose.fixNames.join(', ')}`,
  );
  return {
    ...flags.common(),
    fixes: fixesOf(fixList),
    shardSize: flags.count('shardSize', SweepKinds.prose.shardSize),
  };
};

const kindOf = (path: string): ProsePageKind => {
  if (path.startsWith(RuleLibraryPrefix)) {
    return 'rule';
  }
  if (path.startsWith(PracticesWikiPrefix)) {
    return 'practices';
  }
  if (path.startsWith(ReferencePrefix)) {
    return 'reference';
  }
  return 'page';
};

const twinCandidateOf = (path: string): null | string => {
  if (path.startsWith(RuleLibraryPrefix)) {
    return `${PracticesWikiPrefix}${path.slice(RuleLibraryPrefix.length)}`;
  }
  if (path.startsWith(PracticesWikiPrefix)) {
    return `${RuleLibraryPrefix}${path.slice(PracticesWikiPrefix.length)}`;
  }
  return null;
};

const twinOf = (path: string, root: string): null | string => {
  const candidate = twinCandidateOf(path);
  return candidate !== null && existsSync(resolve(root, candidate)) ? candidate : null;
};

const lineCountOf = (path: string, root: string): number => {
  const text = readFileSync(resolve(root, path), 'utf8');
  return text === '' ? 0 : text.replace(/\n$/, '').split('\n').length;
};

const itemOf = (path: string, root: string, permittedTwins: ReadonlySet<string>): ProseItem => {
  const twin = twinOf(path, root);
  return {
    kind: kindOf(path),
    lines: lineCountOf(path, root),
    path,
    twin: twin !== null && permittedTwins.has(twin) ? twin : null,
  };
};

const permittedTwinsOf = (
  files: readonly string[],
  { args, root, source }: ProseSweepOptions,
): ReadonlySet<string> => {
  const tracked = new Set(source.trackedFiles());
  const candidates = [...new Set(files.flatMap(file => twinOf(file, root) ?? []))].filter(twin =>
    tracked.has(twin),
  );
  return candidates.length === 0
    ? new Set()
    : new Set(
        resolveScope({
          exclude: args.exclude,
          kind: 'prose',
          scope: candidates,
          source,
        }).areas.flatMap(area => area.files),
      );
};

const itemsOfFiles = (
  files: readonly string[],
  root: string,
  permittedTwins: ReadonlySet<string>,
): ProseItem[] => {
  const paths = new Set(files);
  for (const file of files) {
    const twin = twinOf(file, root);
    if (twin !== null && permittedTwins.has(twin)) {
      paths.add(twin);
    }
  }
  return [...paths].sort().map(path => itemOf(path, root, permittedTwins));
};

const pairsOf = (items: readonly ProseItem[]): ProseItem[][] => {
  const groups = new Map<string, ProseItem[]>();
  for (const item of items) {
    const key = item.kind === 'practices' && item.twin !== null ? item.twin : item.path;
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, [item]);
    } else {
      group.push(item);
    }
  }
  return [...groups.values()];
};

const isPracticesRole = (item: ProseItem): boolean =>
  item.kind === 'rule' || item.kind === 'practices';

const shardsOf = (
  items: readonly ProseItem[],
  size: number,
): SweepShard<ProseItem, ProseShardRole>[] => {
  const shards: SweepShard<ProseItem, ProseShardRole>[] = [];
  let current: ProseItem[] = [];
  let currentLines = 0;

  const flush = (): void => {
    if (current.length > 0) {
      shards.push({
        files: current.map(item => item.path),
        index: shards.length + 1,
        items: current,
        role: current.some(isPracticesRole) ? 'practices' : 'reference',
      });
    }
    current = [];
    currentLines = 0;
  };

  for (const group of pairsOf(items)) {
    const groupLines = group.reduce((total, item) => total + item.lines, 0);
    if (current.length > 0 && currentLines + groupLines > size) {
      flush();
    }
    current.push(...group);
    currentLines += groupLines;
  }
  flush();
  return shards;
};

class ProseSweep extends Sweep<ProseItem, ProseBriefShard, ProseAreaSummary, ProseShardRole> {
  protected readonly kind = SweepKind.Prose;
  private readonly options: ProseSweepOptions;

  public constructor(options: ProseSweepOptions) {
    super(options.args, options.source);
    this.options = options;
  }

  protected briefFieldsOf(items: readonly ProseItem[]): Readonly<Record<string, unknown>> {
    return { fixes: this.options.args.fixes, rulesBuild: items.some(isPracticesRole) };
  }

  protected itemsOf(area: ScopeArea): ProseItem[] {
    return itemsOfFiles(area.files, this.options.root, permittedTwinsOf(area.files, this.options));
  }

  protected override scopeExtras(): Pick<ScopeOptions, 'unitOf'> {
    return { unitOf: ruleUnitOf };
  }

  protected shardsOf(items: ProseItem[]): SweepShard<ProseItem, ProseShardRole>[] {
    return shardsOf(items, this.options.args.shardSize);
  }

  protected summaryOf(
    area: ScopeArea,
    items: ProseItem[],
    briefPath: string,
    shards: ProseBriefShard[],
  ): ProseAreaSummary {
    return {
      briefPath,
      name: area.name,
      pages: items.length,
      rulesBuild: items.some(isPracticesRole),
      shards,
    };
  }

  protected writeBriefShard(
    dir: string,
    shard: SweepShard<ProseItem, ProseShardRole>,
  ): ProseBriefShard {
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, 'items.jsonl'),
      shard.items.map(item => `${JSON.stringify(item)}\n`).join(''),
    );
    writeFileSync(join(dir, 'files.txt'), shard.files.map(file => `${file}\n`).join(''));
    return { dir, files: shard.files, items: shard.items.length, role: shard.role };
  }
}

/**
 * Writes the shards and the brief of each area in scope, and returns a summary of each area.
 *
 * A rule under `.rule-library/` and its page under `docs/wiki/practices/` are twins that
 * change together, so a page in scope brings its twin into the items where the twin passes the same
 * scope, `--exclude` and exclusion tests as every other file, and the pair always shares an area
 * and a shard. A twin that fails those tests is left out, and the page it would have paired with
 * lists no twin.
 */
export const prepareProseSweep = (options: ProseSweepOptions): ProseAreaSummary[] =>
  new ProseSweep(options).prepare();

/**
 * Builds the lines the command prints: the totals, one line per area, and the note on how to
 * dispatch the shards.
 */
export const proseSweepSummaryOf = (areas: readonly ProseAreaSummary[]): string[] => [
  `areas: ${String(areas.length)}`,
  `pages: ${String(areas.reduce((total, area) => total + area.pages, 0))}`,
  ...areas.map(
    area =>
      `${area.name}: ${String(area.pages)} pages, ${String(area.shards.length)} shards ` +
      `(${area.briefPath})`,
  ),
  ProseNote,
];
