import type { RebaseConflictOutcomeEntry } from './types.mts';

import { Regeneration } from '../regeneration/index.mts';

import { RebaseConflictOutcome } from './constants.mts';

/**
 * Owns what resolving a rebase stop did with each of its conflicted paths.
 */
export class RebaseConflictOutcomes {
  readonly #entries: readonly RebaseConflictOutcomeEntry[];

  private constructor(entries: readonly RebaseConflictOutcomeEntry[]) {
    this.#entries = entries;
  }

  /**
   * The outcomes as indented JSON.
   */
  public get json(): string {
    return JSON.stringify(this.#entries, null, 2);
  }

  /**
   * The conflicted paths left as residue, which no mechanical resolution settled.
   */
  public get residuePaths(): readonly string[] {
    return this.#entries.flatMap(entry => RebaseConflictOutcomes.residuePathsOf(entry));
  }

  /**
   * The outcomes as text: one line per conflicted path, naming its class and what was done with it,
   * then each distinct regeneration command once.
   */
  public get text(): string {
    return [
      ...this.#entries.map(({ kind, outcome, path }) => `${kind} ${path} ${outcome}`),
      ...Regeneration.declared.runOrderOf(
        this.#entries.flatMap(({ command }) => (command === undefined ? [] : [command])),
      ),
    ].join('\n');
  }

  private static residuePathsOf({ outcome, path }: RebaseConflictOutcomeEntry): readonly string[] {
    switch (outcome) {
      case RebaseConflictOutcome.Regenerate:
      case RebaseConflictOutcome.Resolved:
        return [];
      case RebaseConflictOutcome.Residue:
        return [path];
    }
  }

  public static of(entries: readonly RebaseConflictOutcomeEntry[]): RebaseConflictOutcomes {
    return new RebaseConflictOutcomes(entries);
  }
}
