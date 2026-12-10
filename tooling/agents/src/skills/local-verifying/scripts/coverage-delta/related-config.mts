import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { toPosixPath } from '@tooling/lib/fs';
import { LocalVerifyingCache } from '@tooling/monorepo/config/local-verifying';
import type { IRepository, IWorkspace } from '@tooling/monorepo/model';

import type { CompiledSource } from './related-alias.mts';

const VitestConfigNames = [
  'vitest.config.mts',
  'vitest.config.ts',
  'vitest.config.mjs',
  'vitest.config.js',
] as const;

const specifierFrom = (directory: string, target: string): string => {
  const specifier = toPosixPath(relative(resolve(directory), resolve(target)));
  return specifier.startsWith('../') ? specifier : `./${specifier}`;
};

const compiledSourceOf = (dependency: IWorkspace): CompiledSource => ({
  entries: dependency.exportSources,
  name: dependency.name,
  source: dependency.directoryOf('src'),
});

/**
 * Writes the config a dependent's related run loads, which resolves its compiled dependencies to
 * their source, and returns its path, or null where the dependent has no Vitest config or no
 * compiled dependency.
 *
 * Vitest's module graph cannot follow an import into a compiled library's build back to the changed
 * source, so the run tests the library's source where CI tests its built output, the same code for
 * a `tsc` build.
 *
 * @param {IRepository} repository The repository the dependent belongs to.
 * @param {IWorkspace} dependent The workspace whose related specs run.
 *
 * @returns {null | string} The config's path, or null where the dependent needs none.
 */
export const writeRelatedConfig = (
  repository: IRepository,
  dependent: IWorkspace,
): null | string => {
  const ownConfig = VitestConfigNames.map(name => dependent.directoryOf(name)).find(path =>
    existsSync(path),
  );

  const compiled = repository.compiledDependenciesOf(dependent.name);
  if (ownConfig === undefined || compiled.length === 0) {
    return null;
  }

  const path = resolve(
    repository.root,
    LocalVerifyingCache.relatedConfigs,
    `${dependent.key}.config.mts`,
  );

  const options = {
    root: dependent.directory,
    sources: compiled.map(compiledSourceOf),
  };

  const aliasModule = fileURLToPath(new URL('related-alias.mts', import.meta.url));

  const text = [
    `import { relatedConfigOf } from '${specifierFrom(dirname(path), aliasModule)}';`,
    '',
    `import base from '${specifierFrom(dirname(path), ownConfig)}';`,
    '',
    `export default relatedConfigOf(base, ${JSON.stringify(options, null, 2)});`,
    '',
  ].join('\n');

  if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  return path;
};
