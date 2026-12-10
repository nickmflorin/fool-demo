import { resolve } from 'node:path';

import { positiveIntegerOf } from '@tooling/lib/integers';

import type { FlagGroup } from '../../../../sweeps/index.mts';

import { flagGroupsOf } from '../../../../sweeps/index.mts';

/**
 * Defines every step the command can run, which is what it runs when `--steps` is not passed.
 */
export const AllSteps = ['wrap', 'expand', 'refs-auto', 'case', 'durable', 'queues'] as const;

/**
 * Defines every queue `--queues` can name, which is what it selects when the flag is not passed.
 */
export const AllQueues = ['refs', 'todos', 'history', 'inline', 'ledger', 'skipped'] as const;

/**
 * Defines a step `--steps` can name.
 */
export type ReflowStep = (typeof AllSteps)[number];

/**
 * Defines a queue `--queues` can name.
 */
export type ReflowQueue = (typeof AllQueues)[number];

/**
 * Defines the command's options as its arguments set them.
 */
export interface ReflowOptions {
  readonly all: boolean;
  readonly areas: readonly string[];
  /**
   * The base ref whose branch-changed files are reflowed.
   */
  readonly branch: string | undefined;
  readonly exclude: readonly string[];
  readonly excludeAreas: readonly string[];
  /**
   * The absolute path of the inventory file the areas and samples are drawn from.
   */
  readonly inventory: string | undefined;
  /**
   * The absolute path of a file listing the files to reflow.
   */
  readonly list: string | undefined;
  readonly mode: 'apply' | 'dry';
  /**
   * The absolute path of the directory each changed file and its original are copied to.
   */
  readonly outDir: string | undefined;
  /**
   * The queues `--queues` selected, which is empty where the `queues` step does not run.
   */
  readonly queueList: readonly ReflowQueue[];
  /**
   * The absolute path of the directory the queues are written to.
   */
  readonly queueOut: string | undefined;
  /**
   * The absolute path of the checkout to reflow in, or undefined for the current one.
   */
  readonly root: string | undefined;
  readonly sample: number | undefined;
  readonly scope: readonly string[];
  readonly seed: number;
  readonly split: number;
  readonly steps: readonly ReflowStep[];
  readonly twins: boolean;
  readonly verbose: boolean;
}

/**
 * Reports whether the options select files through the engine's scope (`--scope`, `--branch` or
 * `--all`) rather than through an inventory.
 */
export const isScoped = (options: ReflowOptions): boolean =>
  options.scope.length > 0 || options.branch !== undefined || options.all;

/**
 * Reports whether the options select no files, through a scope, a list, an inventory, an area or a
 * sample.
 */
export const isUnselected = (options: ReflowOptions): boolean =>
  !isScoped(options) &&
  options.list === undefined &&
  options.inventory === undefined &&
  options.areas.length === 0 &&
  options.sample === undefined;

interface ListInput<Member extends string> {
  readonly allowed: readonly Member[];
  readonly flag: string;
  readonly raw: string;
}

const DefaultSeed = 1;

const parseList = <Member extends string>({ allowed, flag, raw }: ListInput<Member>): Member[] => {
  if (raw === 'none') {
    return [];
  }
  return raw
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
    .map(item => {
      const member = allowed.find(candidate => candidate === item);
      if (member === undefined) {
        throw new Error(`${flag}: unknown value ${item} (allowed: ${allowed.join(', ')})`);
      }
      return member;
    });
};

/**
 * Parses the command's arguments, resolving each path against the directory the command was invoked
 * from.
 *
 * @param {readonly string[]} argv The arguments after the script's own path.
 * @param {string} invokedFrom The directory the command was invoked from.
 *
 * @throws {Error}
 *   If an argument is unknown, a value follows no flag or a flag that takes none, a flag lacks its
 *   value, `--steps` or `--queues` names an unknown value, `--split` is not a whole number of at
 *   least 1, neither `--dry-run` nor `--apply` is passed, a scope is combined with `--list`,
 *   `--inventory`, `--area` or `--sample`, or `--split` or `--exclude` is passed beside one of
 *   those rather than a scope.
 */
export const parseArguments = (argv: readonly string[], invokedFrom: string): ReflowOptions => {
  const areas: string[] = [];
  const excludeAreas: string[] = [];
  let list: string | undefined;
  let sample: number | undefined;
  let seed = DefaultSeed;
  let mode: 'apply' | 'dry' | undefined;
  let queueOut: string | undefined;
  let root: string | undefined;
  let inventory: string | undefined;
  let twins = false;
  let verbose = false;
  let outDir: string | undefined;
  let steps: readonly ReflowStep[] = AllSteps;
  let queueList: readonly ReflowQueue[] = AllQueues;

  const pathOf = (group: FlagGroup): string => resolve(invokedFrom, group.one());

  const scope: string[] = [];
  const exclude: string[] = [];
  let branch: string | undefined;
  let all = false;
  let split = 1;
  const { groups, stray } = flagGroupsOf(argv);
  const firstStray = stray.at(0);
  if (firstStray !== undefined) {
    throw new Error(`unknown argument ${firstStray}`);
  }
  for (const group of groups) {
    switch (group.flag) {
      case '--all':
        group.none();
        all = true;
        break;
      case '--apply':
        group.none();
        mode = 'apply';
        break;
      case '--area':
        areas.push(group.one());
        break;
      case '--branch':
        branch = group.one();
        break;
      case '--dry-run':
        group.none();
        mode = 'dry';
        break;
      case '--exclude':
        exclude.push(...group.many());
        break;
      case '--exclude-area':
        excludeAreas.push(group.one());
        break;
      case '--inventory':
        inventory = pathOf(group);
        break;
      case '--list':
        list = pathOf(group);
        break;
      case '--out-dir':
        outDir = pathOf(group);
        break;
      case '--queue-out':
        queueOut = pathOf(group);
        break;
      case '--queues':
        queueList = parseList({ allowed: AllQueues, flag: group.flag, raw: group.one() });
        break;
      case '--root':
        root = pathOf(group);
        break;
      case '--sample':
        sample = Number(group.one());
        break;
      case '--scope':
        scope.push(...group.many());
        break;
      case '--seed':
        seed = Number(group.one());
        break;
      case '--split': {
        const splitCount = positiveIntegerOf(group.one());
        if (splitCount === null) {
          throw new Error('--split takes a whole number of at least 1');
        }
        split = splitCount;
        break;
      }
      case '--steps':
        steps = parseList({ allowed: AllSteps, flag: group.flag, raw: group.one() });
        break;
      case '--twins':
        group.none();
        twins = true;
        break;
      case '--verbose':
        group.none();
        verbose = true;
        break;
      default:
        throw new Error(`unknown argument ${group.flag}`);
    }
  }
  if (mode === undefined) {
    throw new Error('pass --dry-run or --apply');
  }
  const scoped = scope.length > 0 || branch !== undefined || all;
  if (
    scoped &&
    (list !== undefined || inventory !== undefined || areas.length > 0 || sample !== undefined)
  ) {
    throw new Error(
      '--scope, --branch and --all cannot be combined with --list, --inventory, --area or --sample',
    );
  }
  const selectsFiles =
    list !== undefined || inventory !== undefined || areas.length > 0 || sample !== undefined;
  if (!scoped && selectsFiles && (split > 1 || exclude.length > 0)) {
    throw new Error('--split and --exclude need --scope, --branch or --all');
  }
  return {
    all,
    areas,
    branch,
    exclude,
    excludeAreas,
    inventory,
    list,
    mode,
    outDir,
    queueList: steps.includes('queues') ? queueList : [],
    queueOut,
    root,
    sample,
    scope,
    seed,
    split,
    steps,
    twins,
    verbose,
  };
};
