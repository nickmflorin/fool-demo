import type { PullRequestOverlap, PullRequestSize } from './types.mts';

import { Lazy } from '../../base/lazy.mts';

const PairIndent = '    ';

export class PullRequestOverlaps {
  readonly #pairs: Lazy<readonly PullRequestOverlap[]>;
  readonly #sizes: Lazy<readonly PullRequestSize[]>;
  private readonly files: ReadonlyMap<number, readonly string[]>;

  private constructor(files: ReadonlyMap<number, readonly string[]>) {
    this.files = files;
    this.#sizes = new Lazy(() =>
      [...this.files]
        .map(([number, paths]): PullRequestSize => ({ files: new Set(paths).size, number }))
        .sort((left, right) => left.number - right.number),
    );
    this.#pairs = new Lazy(() => {
      const numbers = [...this.files.keys()].sort((left, right) => left - right);
      return numbers.flatMap((first, index) =>
        numbers.slice(index + 1).flatMap((second): readonly PullRequestOverlap[] => {
          const secondPaths = new Set(this.files.get(second));
          const paths = [...new Set(this.files.get(first))]
            .filter(path => secondPaths.has(path))
            .sort();
          return paths.length === 0 ? [] : [{ first, paths, second }];
        }),
      );
    });
  }

  public get lines(): readonly string[] {
    return [
      ...this.sizes.map(size => `#${size.number} ${size.files} files`),
      ...this.pairs.flatMap(pair => [
        '',
        `#${pair.first} x #${pair.second}: ${pair.paths.length} shared`,
        ...pair.paths.map(path => `${PairIndent}${path}`),
      ]),
    ];
  }

  public get pairs(): readonly PullRequestOverlap[] {
    return this.#pairs.value;
  }

  public get sizes(): readonly PullRequestSize[] {
    return this.#sizes.value;
  }

  public static of(files: ReadonlyMap<number, readonly string[]>): PullRequestOverlaps {
    return new PullRequestOverlaps(files);
  }
}
