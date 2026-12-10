import { writeFileSync } from 'node:fs';

import type { Result } from '@tooling/lib/errors';

import type { ConflictResolverManifestData } from './schemas.mts';
import type { IConflictResolverManifestGit } from './types.mts';
import type { Lazy } from '../base/index.mts';

import { JsonFileModel } from '../base/index.mts';

import { ConflictResolverManifestName } from './constants.mts';
import { ConflictResolverManifestSchema } from './schemas.mts';

/**
 * Holds the checkout-relative paths the conflict-resolver agent may edit, and the file that stores
 * them.
 */
export class ConflictResolverManifest extends JsonFileModel<ConflictResolverManifestData> {
  public static readonly absent = null;
  public static readonly schema = ConflictResolverManifestSchema;

  public constructor(
    path: string,
    raw: ConflictResolverManifestData | Lazy<ConflictResolverManifestData>,
  ) {
    super(path, raw);
  }

  public static locate<E extends Error>(git: IConflictResolverManifestGit<E>): Result<string, E> {
    return git.getGitPath(ConflictResolverManifestName);
  }

  public static of(path: string, paths: readonly string[]): ConflictResolverManifest {
    return new ConflictResolverManifest(path, { paths });
  }

  public admits(repoPath: string): boolean {
    return this.raw.paths.includes(repoPath);
  }

  public write(): void {
    writeFileSync(this.path, `${JSON.stringify(this, null, 2)}\n`);
  }
}
