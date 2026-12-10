import type { DroppedResolutionsOptions, LockfileResolution } from './types.mts';

import { Lazy } from '../base/index.mts';

import {
  LockfileEntrySeparator,
  LockfileKeyTerminator,
  LockfileResolutionPattern,
  LockfileVersionPattern,
} from './constants.mts';

/**
 * Reads the package resolutions a yarn lockfile records, and finds those of a branch's lockfile
 * that a lockfile regenerated from the base side dropped.
 */
export class YarnLockfile {
  readonly #text: string;
  readonly #resolutions = new Lazy(() => YarnLockfile.resolutionsOf(this.#text));
  readonly #pinned = new Lazy(
    () => new Set(this.#resolutions.value.map(resolution => YarnLockfile.pinOf(resolution))),
  );

  private constructor(text: string) {
    this.#text = text;
  }

  public get resolutions(): readonly LockfileResolution[] {
    return this.#resolutions.value;
  }

  private static pinOf({ name, version }: LockfileResolution): string {
    return `${name}@${version}`;
  }

  private static resolutionOf(entry: string): LockfileResolution[] {
    const resolution = LockfileResolutionPattern.exec(entry)?.at(1);
    const version = LockfileVersionPattern.exec(entry)?.at(1);
    if (resolution === undefined || version === undefined) {
      return [];
    }
    return [
      {
        descriptor: entry.slice(0, entry.indexOf(LockfileKeyTerminator)).replaceAll('"', ''),
        name: resolution.slice(0, resolution.indexOf('@', 1)),
        resolution,
        version,
      },
    ];
  }

  private static resolutionsOf(text: string): LockfileResolution[] {
    return [
      ...new Map(
        text
          .split(LockfileEntrySeparator)
          .flatMap(entry => YarnLockfile.resolutionOf(entry))
          .map(resolution => [YarnLockfile.pinOf(resolution), resolution] as const),
      ).values(),
    ];
  }

  public static of(text: string): YarnLockfile {
    return new YarnLockfile(text);
  }

  public droppedFrom({ forkPoint, regenerated }: DroppedResolutionsOptions): LockfileResolution[] {
    return this.resolutions.filter(resolution => {
      const pin = YarnLockfile.pinOf(resolution);
      return !forkPoint.#pinned.value.has(pin) && !regenerated.#pinned.value.has(pin);
    });
  }
}
