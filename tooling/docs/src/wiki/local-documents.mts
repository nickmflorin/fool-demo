import { existsSync } from 'node:fs';

import { isLocalPath } from '@tooling/github/git';
import { Paths } from '@tooling/monorepo/config/paths';
import type { IRepoPath, IRepository } from '@tooling/monorepo/model';

export const localDocumentsOf = (
  repository: IRepository,
  directories: readonly IRepoPath[],
): string[] =>
  [
    ...directories.flatMap(directory =>
      repository.localFiles(directory).map(file => directory.join(file)),
    ),
    ...(existsSync(repository.resolve(Paths['claude-local-md'])) &&
    isLocalPath(Paths['claude-local-md'].path, { cwd: repository.root })
      ? [Paths['claude-local-md'].path]
      : []),
  ].toSorted();
