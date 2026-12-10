import { posix } from 'node:path';

import { isSourceFile, pathsOfRole } from '@tooling/testing/suite-files/roles';

import type { RunnerInputsLookup } from './types.mts';

import { Lazy } from '../base/lazy.mts';

/**
 * Resolves the files a workspace's test runner loads for every spec: its suite inputs and the
 * files they name.
 */
export class RunnerInputs {
  static readonly #QuotedText = /['"`][^'"`\s]+['"`]/g;
  readonly #lookup: RunnerInputsLookup;
  readonly #suiteInputs = new Lazy((): string[] =>
    pathsOfRole(this.#lookup.files(), 'suite-input'),
  );
  /**
   * The paths the suite inputs name in quoted strings.
   *
   * A Vitest config names its setup files as strings, such as `./tests/setup.ts`, which add no
   * import edge.
   */
  readonly #runnerNamed = new Lazy(
    (): Set<string> =>
      new Set(
        this.#suiteInputs.value.flatMap(input =>
          isSourceFile(input)
            ? Array.from(
                (this.#lookup.text(input) ?? '').matchAll(RunnerInputs.#QuotedText),
                ([quoted]) => posix.join(posix.dirname(input), quoted.slice(1, -1)),
              )
            : [],
        ),
      ),
  );
  readonly #starts = new Lazy((): string[] => [
    ...this.#suiteInputs.value,
    ...this.#lookup.files().filter(path => this.isNamed(path)),
  ]);

  private constructor(lookup: RunnerInputsLookup) {
    this.#lookup = lookup;
  }

  public get starts(): string[] {
    return this.#starts.value;
  }

  /**
   * Lists the spellings by which a runner config may name a file, each one an import could take.
   */
  static #spellingsOf(path: string): string[] {
    if (!isSourceFile(path)) {
      return [path];
    }
    const stem = path.slice(0, -posix.extname(path).length);
    return posix.basename(stem) === 'index'
      ? [path, stem, posix.dirname(path), `${posix.dirname(path)}/`]
      : [path, stem];
  }

  public static of(lookup: RunnerInputsLookup): RunnerInputs {
    return new RunnerInputs(lookup);
  }

  /**
   * Decides whether a suite input names a path in any of the spellings an import may take.
   */
  public isNamed(path: string): boolean {
    return RunnerInputs.#spellingsOf(path).some(spelling => this.#runnerNamed.value.has(spelling));
  }
}
