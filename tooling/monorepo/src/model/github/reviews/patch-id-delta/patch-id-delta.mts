import type { PatchIdsPair } from './types.mts';

import { Lazy } from '../../../base/index.mts';

export class PatchIdDelta {
  readonly #pair: PatchIdsPair;
  readonly #paths = new Lazy(
    () =>
      new Set([
        ...Object.keys(this.#pair.stored.filePatchIds),
        ...Object.keys(this.#pair.current.filePatchIds),
      ]),
  );
  readonly #changedFiles = new Lazy(() =>
    [...this.#paths.value].filter(
      path => this.#pair.stored.filePatchIds[path] !== this.#pair.current.filePatchIds[path],
    ),
  );
  readonly #isRebaseOnly = new Lazy(
    () => this.#pair.stored.pullRequestPatchId === this.#pair.current.pullRequestPatchId,
  );
  readonly #unchangedFiles = new Lazy(() =>
    [...this.#paths.value].filter(
      path => this.#pair.stored.filePatchIds[path] === this.#pair.current.filePatchIds[path],
    ),
  );

  private constructor(pair: PatchIdsPair) {
    this.#pair = pair;
  }

  public get changedFiles(): readonly string[] {
    return this.#changedFiles.value;
  }

  public get isRebaseOnly(): boolean {
    return this.#isRebaseOnly.value;
  }

  public get unchangedFiles(): readonly string[] {
    return this.#unchangedFiles.value;
  }

  public static between(pair: PatchIdsPair): PatchIdDelta {
    return new PatchIdDelta(pair);
  }
}
