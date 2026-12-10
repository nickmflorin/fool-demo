import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { positiveIntegerOf } from '@tooling/lib/integers';
import type { SweepKind } from '@tooling/monorepo/config/sweeps';
import { BriefName, SweepKinds } from '@tooling/monorepo/config/sweeps';

import type { ScopeArea, ScopeOptions, ScopeSource } from '../scope/index.mts';
import type { ShardRole } from '../shards/index.mts';

import { SweepLedger } from '../ledger/index.mts';
import { resolveScope } from '../scope/index.mts';

/**
 * Owns the values that follow one flag on a command line, and how many of them the flag may take.
 */
export class FlagGroup {
  public readonly flag: string;
  public readonly values: string[];

  public constructor(flag: string, values: string[]) {
    this.flag = flag;
    this.values = values;
  }

  /**
   * Reads the values of a flag that takes at least one, and throws where it has none.
   */
  public many(): string[] {
    if (this.values.length === 0) {
      throw new Error(`${this.flag} needs a value`);
    }
    return this.values;
  }

  /**
   * Throws where a flag that takes no value has one.
   */
  public none(): void {
    const extra = this.values.at(0);
    if (extra !== undefined) {
      throw new Error(`unknown argument ${extra}`);
    }
  }

  /**
   * Reads the value of a flag that takes exactly one, and throws where it has none or several.
   */
  public one(): string {
    const value = this.values.at(0);
    if (value === undefined) {
      throw new Error(`${this.flag} needs a value`);
    }
    const extra = this.values.at(1);
    if (extra !== undefined) {
      throw new Error(`unknown argument ${extra}`);
    }
    return value;
  }
}

/**
 * Defines a command line cut into its flags.
 */
export interface FlagGroups {
  readonly groups: FlagGroup[];
  /**
   * The values that come before any flag.
   */
  readonly stray: string[];
}

/**
 * Defines the arguments every sweep command shares, once parsed.
 */
export interface SweepArguments {
  readonly all: boolean;
  /**
   * The base ref whose branch-changed files the sweep covers.
   */
  readonly branch: string | undefined;
  readonly exclude: readonly string[];
  /**
   * The directory the shards and the ledger go in.
   */
  readonly out: string;
  readonly scope: readonly string[];
  /**
   * The number of areas to split the files into.
   */
  readonly split: number;
}

/**
 * Defines one shard of an area, as a sweep cuts it from the area's items.
 */
export interface SweepShard<Item, Role extends string = ShardRole> {
  readonly files: readonly string[];
  /**
   * The shard's position in its area, counted from 1.
   */
  readonly index: number;
  readonly items: readonly Item[];
  readonly role: Role;
}

/**
 * Defines the fields every sweep's brief lists for one shard.
 */
export interface SweepBriefShard {
  /**
   * The directory the shard was written to.
   */
  readonly dir: string;
  readonly files: readonly string[];
  readonly role: string;
}

/**
 * Defines what every sweep reports for one area it prepared.
 */
export interface SweepAreaSummary<Brief extends SweepBriefShard = SweepBriefShard> {
  readonly briefPath: string;
  readonly name: string;
  readonly shards: readonly Brief[];
}

const SharedFlagNames = ['all', 'branch', 'exclude', 'out', 'scope', 'split'] as const;
const DefaultSplit = 1;
const OutMissingMessage = 'pass --out with the directory the shards and the ledger go in';

type SweepFlagName<Extra extends string> = (typeof SharedFlagNames)[number] | Extra;

const flagOf = (name: string): string =>
  `--${name.replaceAll(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;

/**
 * Groups a command line's values under the long flag each one follows, keeping apart any that come
 * before the first flag.
 *
 * Node's {@link parseArgs} cannot group space-separated values such as `--scope a b c`, and it
 * reads `-3` as a short option, so a token such as the `-3` in `--split -3` counts here as a value
 * of the flag before it.
 */
export const flagGroupsOf = (argv: readonly string[]): FlagGroups => {
  const { tokens } = parseArgs({ args: [...argv], strict: false, tokens: true });
  const groups: FlagGroup[] = [];
  const stray: string[] = [];
  let shortIndex = -1;
  for (const token of tokens) {
    if (token.kind === 'option-terminator') {
      groups.push(new FlagGroup('--', []));
    } else if (token.kind === 'option' && token.rawName.startsWith('--')) {
      groups.push(new FlagGroup(`--${token.name}`, token.value === undefined ? [] : [token.value]));
    } else if (token.kind === 'positional') {
      (groups.at(-1)?.values ?? stray).push(token.value);
    } else if (token.index !== shortIndex) {
      shortIndex = token.index;
      (groups.at(-1)?.values ?? stray).push(...argv.slice(token.index, token.index + 1));
    }
  }
  return { groups, stray };
};

/**
 * Resolves a sweep command's flags by name.
 *
 * @template Extra The names of the flags the command takes beside the ones every sweep shares.
 */
export class SweepFlags<Extra extends string = never> {
  private readonly groups: readonly FlagGroup[];

  public constructor(groups: readonly FlagGroup[]) {
    this.groups = groups;
  }

  /**
   * Reads the arguments every sweep shares, and throws where `--out` is missing, a single-valued
   * flag has other than one value, or `--split` is not a whole number of at least 1.
   */
  public common(): SweepArguments {
    return {
      all: this.has('all'),
      branch: this.single('branch'),
      exclude: this.list('exclude'),
      out: this.required('out', OutMissingMessage),
      scope: this.list('scope'),
      split: this.count('split', DefaultSplit),
    };
  }

  /**
   * Reads a flag's whole-number value of at least 1, or the fallback where the flag is absent, and
   * throws on any other value.
   */
  public count(name: SweepFlagName<Extra>, fallback: number): number {
    const value = this.single(name);
    if (value === undefined) {
      return fallback;
    }
    const parsed = positiveIntegerOf(value);
    if (parsed === null) {
      throw new Error(`${flagOf(name)} takes a whole number of at least 1`);
    }
    return parsed;
  }

  /**
   * Reports whether the flag was passed, with or without a value.
   */
  public has(name: SweepFlagName<Extra>): boolean {
    return this.groups.some(group => group.flag === flagOf(name));
  }

  /**
   * Collects the values of every occurrence of the flag.
   */
  public list(name: SweepFlagName<Extra>): string[] {
    return this.groups.flatMap(group => (group.flag === flagOf(name) ? group.values : []));
  }

  /**
   * Reads a flag's single value, throwing the given message where the flag is absent, and throwing
   * where the flag has other than one value.
   */
  public required(name: SweepFlagName<Extra>, missing: string): string {
    const value = this.single(name);
    if (value === undefined) {
      throw new Error(missing);
    }
    return value;
  }

  /**
   * Reads a flag's value, or undefined where the flag is absent, and throws where the flag has
   * other than one value.
   */
  public single(name: SweepFlagName<Extra>): string | undefined {
    if (!this.has(name)) {
      return undefined;
    }
    const values = this.list(name);
    const value = values.at(0);
    if (value === undefined || values.length > 1) {
      throw new Error(`${flagOf(name)} takes exactly one value`);
    }
    return value;
  }
}

/**
 * Reads a sweep command's arguments into {@link SweepFlags}, rejecting an unknown flag or a value
 * that follows no flag before any value is read.
 *
 * @template Extra The names of the flags the command takes beside the ones every sweep shares.
 *
 * @param {readonly string[]} argv The arguments after the script's own path.
 * @param {readonly Extra[]} extraOptions The extra flags' names, in camelCase.
 */
export const sweepArgumentsOf = <Extra extends string>(
  argv: readonly string[],
  extraOptions: readonly Extra[],
): SweepFlags<Extra> => {
  const { groups, stray } = flagGroupsOf(argv);
  const firstStray = stray.at(0);
  if (firstStray !== undefined) {
    throw new Error(`${firstStray} follows no flag`);
  }
  const known = new Set([...SharedFlagNames, ...extraOptions].map(flagOf));
  for (const group of groups) {
    if (!known.has(group.flag)) {
      throw new Error(`unknown argument ${group.flag}`);
    }
  }
  return new SweepFlags<Extra>(groups);
};

const sortedByKey = (record: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(record).sort(([left], [right]) => (left < right ? -1 : 1)));

/**
 * Prepares a sweep's shards and briefs for each area in its scope, creating each shard's empty
 * ledger and naming it in the brief.
 */
export abstract class Sweep<
  Item,
  Brief extends SweepBriefShard,
  Summary extends SweepAreaSummary<Brief>,
  Role extends string = ShardRole,
> {
  protected readonly afterScope?: () => void;
  protected abstract readonly kind: SweepKind;
  protected readonly outDir: string;
  private readonly args: SweepArguments;
  private readonly source: ScopeSource;

  protected constructor(args: SweepArguments, source: ScopeSource) {
    this.args = args;
    this.outDir = resolve(args.out);
    this.source = source;
  }

  /**
   * Writes the shards and the brief of each area in scope, and returns a summary of each area.
   */
  public prepare(): Summary[] {
    const { areas } = resolveScope({
      all: this.args.all,
      branch: this.args.branch,
      exclude: this.args.exclude,
      kind: this.kind,
      scope: this.args.scope,
      source: this.source,
      split: this.args.split,
      ...this.scopeExtras(),
    });
    this.afterScope?.();
    return areas.map(area => {
      const items = this.itemsOf(area);
      const shards = this.shardsOf(items).map(shard => {
        const dir = join(this.outDir, area.name, `shard-${String(shard.index).padStart(2, '0')}`);
        const brief = this.writeBriefShard(dir, shard);
        const ledger = new SweepLedger(dir);
        ledger.create();
        return { ...brief, ledger: ledger.path };
      });
      const briefPath = join(this.outDir, area.name, BriefName);
      mkdirSync(dirname(briefPath), { recursive: true });
      writeFileSync(
        briefPath,
        `${JSON.stringify(
          sortedByKey({
            ...this.briefFieldsOf(items),
            profile: SweepKinds[this.kind].profile,
            shards,
          }),
          null,
          2,
        )}\n`,
      );
      return this.summaryOf(area, items, briefPath, shards);
    });
  }

  protected abstract briefFieldsOf(items: readonly Item[]): Readonly<Record<string, unknown>>;

  protected abstract itemsOf(area: ScopeArea): Item[];

  protected scopeExtras(): Pick<ScopeOptions, 'unitOf'> {
    return {};
  }

  protected abstract shardsOf(items: Item[]): SweepShard<Item, Role>[];

  protected abstract summaryOf(
    area: ScopeArea,
    items: Item[],
    briefPath: string,
    shards: Brief[],
  ): Summary;

  protected abstract writeBriefShard(dir: string, shard: SweepShard<Item, Role>): Brief;
}
