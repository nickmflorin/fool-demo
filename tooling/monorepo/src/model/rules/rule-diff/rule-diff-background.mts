import { existsSync } from 'node:fs';
import { delimiter, join, relative } from 'node:path';

import type { RuleDiffVerdicts } from './rule-diff-verdicts.mts';
import type { IRuleLibrary } from '../types.mts';

import {
  RuleDiffBackgroundStarts,
  RuleDiffHandOffBatchSize,
  RuleDiffHandOffMaxWorkers,
} from '../../../config/checks.mts';

import { readTextIfPresent } from './rule-diff-file-text.mts';

export interface RuleDiffWorkerLaunch {
  readonly env: NodeJS.ProcessEnv;
  readonly files: readonly string[];
  readonly root: string;
}

/**
 * Defines the seam through which a caller starts the detached worker that judges the files of a
 * launch, and learns whether the worker process started.
 *
 * Node reports a failed spawn on the child's `error` event only after the call returns, so an
 * undefined process id is the one signal of the failure that an implementation can answer with.
 */
export type RuleDiffWorkerLauncher = (launch: RuleDiffWorkerLaunch) => boolean;

export type ExecutableLookup = (command: string, env: NodeJS.ProcessEnv) => boolean;

export interface RuleDiffBackgroundProcess {
  readonly clock: () => number;
  readonly findsExecutable?: ExecutableLookup;
  readonly launcher: RuleDiffWorkerLauncher;
}

export interface RuleDiffBackgroundOptions extends RuleDiffBackgroundProcess {
  readonly root: string;
  readonly rules: IRuleLibrary;
  readonly verdicts: RuleDiffVerdicts;
}

export interface RuleDiffBackgroundStartOptions {
  readonly env: NodeJS.ProcessEnv;
  readonly files: readonly string[];
}

const ClaudeCommand = 'claude';

const CapReachedNote =
  'background judgments started within the hour, so no edit starts another until the count ' +
  'falls; Stop and the commit judge the rest';

const isOnPath: ExecutableLookup = (command, env) =>
  (env.PATH ?? '')
    .split(delimiter)
    .some(directory => directory !== '' && existsSync(join(directory, command)));

/**
 * Starts the background judgment of the files that a `diff` rule governs, through the launcher its
 * caller supplies.
 *
 * Nothing starts where `claude` is not on the path or where no file is governed by a `diff` rule. A
 * start after an edit is refused once the hourly start cap is reached, which yields a note once per
 * window, and the cap never refuses a hand-off.
 */
export class RuleDiffBackground {
  readonly #clock: () => number;
  readonly #findsExecutable: ExecutableLookup;
  readonly #launcher: RuleDiffWorkerLauncher;
  readonly #root: string;
  readonly #rules: IRuleLibrary;
  readonly #verdicts: RuleDiffVerdicts;

  private constructor({
    clock,
    findsExecutable = isOnPath,
    launcher,
    root,
    rules,
    verdicts,
  }: RuleDiffBackgroundOptions) {
    this.#clock = clock;
    this.#findsExecutable = findsExecutable;
    this.#launcher = launcher;
    this.#root = root;
    this.#rules = rules;
    this.#verdicts = verdicts;
  }

  #governedOf(files: readonly string[]): string[] {
    const checked = files.flatMap(file => {
      const text = readTextIfPresent(file);
      return text === null ? [] : [{ path: relative(this.#root, file), text }];
    });
    const governed = new Set(
      this.#rules.checkedAfterWriteFor(checked).flatMap(selection => selection.paths),
    );
    return files.filter(file => governed.has(relative(this.#root, file)));
  }

  public static of(options: RuleDiffBackgroundOptions): RuleDiffBackground {
    return new RuleDiffBackground(options);
  }

  /**
   * Hands the files a `diff` rule governs to at most {@link RuleDiffHandOffMaxWorkers} detached
   * workers, with at most {@link RuleDiffHandOffBatchSize} files each, whatever the hourly start
   * cap.
   *
   * @returns {string[]} The files handed to a worker whose process started.
   */
  public handOff({ env, files }: RuleDiffBackgroundStartOptions): string[] {
    if (!this.#findsExecutable(ClaudeCommand, env)) {
      return [];
    }
    const governed = this.#governedOf(files).slice(
      0,
      RuleDiffHandOffMaxWorkers * RuleDiffHandOffBatchSize,
    );
    const handedOff: string[] = [];
    for (let first = 0; first < governed.length; first += RuleDiffHandOffBatchSize) {
      const batch = governed.slice(first, first + RuleDiffHandOffBatchSize);
      this.#verdicts.recordBackgroundStart(this.#clock());
      if (this.#launcher({ env, files: batch, root: this.#root })) {
        handedOff.push(...batch);
      }
    }
    return handedOff;
  }

  public start({ env, files }: RuleDiffBackgroundStartOptions): string[] {
    const now = this.#clock();
    if (!this.#findsExecutable(ClaudeCommand, env)) {
      return [];
    }
    const governed = this.#governedOf(files);
    if (governed.length === 0) {
      return [];
    }
    if (!this.#verdicts.admitsBackgroundStart(now)) {
      return this.#verdicts.claimCapNotice(now)
        ? [`rule-diff: ${RuleDiffBackgroundStarts.limit} ${CapReachedNote}`]
        : [];
    }
    this.#verdicts.recordBackgroundStart(now);
    this.#launcher({ env, files: governed, root: this.#root });
    return [];
  }
}
