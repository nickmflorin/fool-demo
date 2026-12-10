import type { YarnLockfile } from './yarn-lockfile.mts';

/**
 * Defines one package resolution a yarn lockfile records.
 */
export interface LockfileResolution {
  readonly descriptor: string;
  readonly name: string;
  readonly resolution: string;
  readonly version: string;
}

/**
 * Defines the lockfiles a branch's lockfile is compared with to find the resolutions a
 * regeneration dropped.
 */
export interface DroppedResolutionsOptions {
  readonly forkPoint: YarnLockfile;
  readonly regenerated: YarnLockfile;
}
