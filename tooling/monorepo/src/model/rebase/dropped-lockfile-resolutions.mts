import type { LockfileResolution } from '../lockfile/index.mts';

/**
 * Owns the lockfile resolutions a rebase dropped from the branch.
 */
export class DroppedLockfileResolutions {
  readonly #resolutions: readonly LockfileResolution[];

  private constructor(resolutions: readonly LockfileResolution[]) {
    this.#resolutions = resolutions;
  }

  /**
   * The resolutions as indented JSON.
   */
  public get json(): string {
    return JSON.stringify(this.#resolutions, null, 2);
  }

  /**
   * The resolutions as text, one line per resolution naming its package, version and descriptor.
   */
  public get text(): string {
    return this.#resolutions
      .map(({ descriptor, name, version }) => `${name}@${version} (${descriptor})`)
      .join('\n');
  }

  public static of(resolutions: readonly LockfileResolution[]): DroppedLockfileResolutions {
    return new DroppedLockfileResolutions(resolutions);
  }
}
