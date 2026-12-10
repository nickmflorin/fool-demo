import { resolve } from 'node:path';

import { positiveIntegerOf } from '@tooling/lib/integers';
import { MaxLineWidth } from '@tooling/monorepo/config/sweeps';

import type { FlagGroup } from '../../../../sweeps/index.mts';

import { flagGroupsOf } from '../../../../sweeps/index.mts';

/**
 * Defines every step the command can run, which is what it runs when `--steps` is not passed.
 */
export const AllSteps = ['split', 'pack'] as const;

/**
 * Defines a step `--steps` can name.
 */
export type StringsStep = (typeof AllSteps)[number];

/**
 * Defines the command's options as its arguments set them.
 */
export interface StringsOptions {
  readonly all: boolean;
  /**
   * The base ref whose branch-changed files are reflowed.
   */
  readonly branch: string | undefined;
  readonly exclude: readonly string[];
  /**
   * The absolute path of a file listing the files to reflow, one per line.
   */
  readonly list: string | undefined;
  readonly mode: 'apply' | 'dry';
  /**
   * The absolute path of the directory the lines left overlong are written to.
   */
  readonly queueOut: string | undefined;
  /**
   * The absolute path of the checkout to reflow in, or undefined for the current one.
   */
  readonly root: string | undefined;
  readonly scope: readonly string[];
  readonly split: number;
  readonly steps: readonly StringsStep[];
  readonly width: number;
}

const parseSteps = (raw: string): StringsStep[] => {
  if (raw === 'none') {
    return [];
  }
  return raw
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
    .map(item => {
      const step = AllSteps.find(candidate => candidate === item);
      if (step === undefined) {
        throw new Error(`--steps: unknown value ${item} (allowed: ${AllSteps.join(', ')})`);
      }
      return step;
    });
};

const flagCountOf = (flag: string, raw: string): number => {
  const value = positiveIntegerOf(raw);
  if (value === null) {
    throw new Error(`${flag} takes a whole number of at least 1`);
  }
  return value;
};

/**
 * Parses the command's arguments, resolving each path against the directory the command was invoked
 * from, and defaults to a dry run.
 *
 * @param {readonly string[]} argv The arguments after the script's own path.
 * @param {string} invokedFrom The directory the command was invoked from.
 *
 * @throws {Error}
 *   If an argument is unknown, lacks its value or names an unknown step, if `--split` or `--width`
 *   is not a whole number of at least 1, if no files are selected, or if `--list` is combined with
 *   a scope or a scope-only flag is passed without one.
 */
export const parseArguments = (argv: readonly string[], invokedFrom: string): StringsOptions => {
  let all = false;
  let branch: string | undefined;
  const exclude: string[] = [];
  let list: string | undefined;
  let mode: 'apply' | 'dry' = 'dry';
  let queueOut: string | undefined;
  let root: string | undefined;
  const scope: string[] = [];
  let split = 1;
  let steps: readonly StringsStep[] = AllSteps;
  let width = MaxLineWidth;

  const pathOf = (group: FlagGroup): string => resolve(invokedFrom, group.one());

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
      case '--list':
        list = pathOf(group);
        break;
      case '--queue-out':
        queueOut = pathOf(group);
        break;
      case '--root':
        root = pathOf(group);
        break;
      case '--scope':
        scope.push(...group.many());
        break;
      case '--split':
        split = flagCountOf(group.flag, group.one());
        break;
      case '--steps':
        steps = parseSteps(group.one());
        break;
      case '--width':
        width = flagCountOf(group.flag, group.one());
        break;
      default:
        throw new Error(`unknown argument ${group.flag}`);
    }
  }
  const scoped = scope.length > 0 || branch !== undefined || all;
  if (scoped && list !== undefined) {
    throw new Error('--scope, --branch and --all cannot be combined with --list');
  }
  if (!scoped && list === undefined) {
    throw new Error('pass --list, --scope, --branch or --all');
  }
  if (!scoped && (split > 1 || exclude.length > 0)) {
    throw new Error('--split and --exclude need --scope, --branch or --all');
  }
  return { all, branch, exclude, list, mode, queueOut, root, scope, split, steps, width };
};
