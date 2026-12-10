import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { z } from 'zod';
import type { IRepository } from '@tooling/monorepo/model';

import type { Linter } from 'eslint';

export interface WorkspaceLintConfig {
  readonly config: readonly Linter.Config[];
  /**
   * The workspace's directory, relative to the repository root, or `.` for the root.
   */
  readonly workspace: string;
}

const LintConfigFile = 'eslint.config.mjs';

const ConfigModuleSchema = z.object({
  default: z.array(z.custom<Linter.Config>(value => typeof value === 'object' && value !== null)),
});

/**
 * Defines the result of loading one workspace's flat ESLint config: loaded, none where the
 * workspace has no config file, or failed with the error the load raised.
 *
 * One result serves a caller that throws on a failure and one that skips the workspace and reports
 * it.
 */
export type LintConfigLoad =
  | {
      readonly config: readonly Linter.Config[];
      readonly error?: never;
      readonly status: 'loaded';
    }
  | { readonly config?: never; readonly error: unknown; readonly status: 'failed' }
  | { readonly config?: never; readonly error?: never; readonly status: 'none' };

/**
 * Imports and parses the flat ESLint config in one workspace's directory.
 *
 * A default export that is not an array of objects is a failure, because ESLint's flat config takes
 * only objects.
 */
export const loadWorkspaceLintConfig = async (directory: string): Promise<LintConfigLoad> => {
  const path = join(directory, LintConfigFile);
  if (!existsSync(path)) {
    return { status: 'none' };
  }
  try {
    return {
      config: ConfigModuleSchema.parse(await import(pathToFileURL(path).href)).default,
      status: 'loaded',
    };
  } catch (error) {
    return { error, status: 'failed' };
  }
};

/**
 * Loads the flat ESLint config of the repository root and of each workspace the root manifest
 * declares, the root's first and the workspaces in manifest order, skipping a workspace with no
 * `eslint.config.mjs`.
 *
 * @throws {Error} If the root manifest's workspace list cannot be read.
 *
 * @returns {Promise<WorkspaceLintConfig[]>}
 *   The configs, rejected with the error of the first config that fails to load.
 */
export const loadWorkspaceLintConfigs = (
  repository: IRepository,
): Promise<WorkspaceLintConfig[]> => {
  const { data, error } = repository.literalWorkspacePaths();
  if (error !== undefined) {
    throw error;
  }
  return Promise.all(
    ['.', ...data].map(workspace =>
      loadWorkspaceLintConfig(join(repository.root, workspace)).then(loaded => ({
        loaded,
        workspace,
      })),
    ),
  ).then(entries =>
    entries.flatMap(({ loaded, workspace }): WorkspaceLintConfig[] => {
      switch (loaded.status) {
        case 'failed':
          throw loaded.error;
        case 'loaded':
          return [{ config: loaded.config, workspace }];
        case 'none':
          return [];
      }
    }),
  );
};
