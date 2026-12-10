import { globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { escapeGlob } from '@tooling/testing/coverage-scope';

import type { TestProjectInlineConfiguration } from 'vitest/config';

/**
 * Defines the environment variable that, set to `1`, runs every spec file isolated.
 *
 * The variable is a manual switch for one run. Where a failure is suspected to come from module
 * state shared between spec files, a failure that disappears with every spec isolated confirms it.
 */
export const IsolateEverySpecVariable = 'LARDER_TEST_ISOLATE';

/**
 * Defines the path of the setup file that undoes, at the end of each spec file in the shared
 * project, the stubs, spies and fake timers the file left in place.
 *
 * With isolation off, one global scope serves a whole Vitest worker, so a stub, a spy or a fake
 * timer outlives the spec file that made it. Vitest runs a setup file again before every spec file
 * even with isolation off, which is why an `afterAll` registered there undoes them.
 */
export const SharedSpecCleanupSetupFile = fileURLToPath(
  new URL('./shared-spec-cleanup-setup.mts', import.meta.url),
);

const ModuleReplacement = /\bvi\.(?:doMock|doUnmock|importMock|mock|resetModules|unmock)\(/u;

/**
 * Defines the spec files a Vitest config runs, and the config file their globs are resolved
 * against.
 */
export interface SpecFiles {
  /**
   * The `file:` URL of the Vitest config file, whose directory the globs are resolved against.
   */
  readonly configUrl: string;
  readonly exclude: readonly string[];
  readonly include: readonly string[];
}

interface ProjectParts {
  readonly exclude: readonly string[];
  readonly include: readonly string[];
  readonly isolate: boolean;
  readonly name: string;
}

const projectOf = ({
  exclude,
  include,
  isolate,
  name,
}: ProjectParts): TestProjectInlineConfiguration => ({
  extends: true,
  test: { exclude: [...exclude], include: [...include], isolate, name },
});

/**
 * Builds the Vitest projects that run the given spec files with one module registry shared per
 * worker, apart from each spec whose text replaces a module, which runs isolated. Where
 * {@link IsolateEverySpecVariable} is `1`, every spec runs isolated.
 *
 * With Vitest's isolation on, a module is evaluated once per spec file, and with it off, once per
 * worker. A module replaced through `vi.mock` or its siblings stays replaced for the next file a
 * shared worker runs, so such a spec keeps file isolation.
 *
 * A config adopting these projects sets no root `include` or `exclude`. Each project extends the
 * root config, and Vitest concatenates the two lists, which runs every spec twice. A root
 * `setupFiles` list is concatenated the same way, so it still runs beside the shared project's own.
 */
export const specIsolationProjects = ({
  configUrl,
  exclude,
  include,
}: SpecFiles): TestProjectInlineConfiguration[] => {
  if (process.env[IsolateEverySpecVariable] === '1') {
    return [projectOf({ exclude, include, isolate: true, name: 'isolated' })];
  }
  const root = dirname(fileURLToPath(configUrl));
  const replacing = globSync([...include], { cwd: root, exclude: [...exclude] })
    .filter(file => ModuleReplacement.test(readFileSync(join(root, file), 'utf8')))
    .toSorted((left, right) => left.localeCompare(right))
    .map(escapeGlob);
  const sharedParts = projectOf({
    exclude: [...exclude, ...replacing],
    include,
    isolate: false,
    name: 'shared',
  });
  const sharedProject: TestProjectInlineConfiguration = {
    ...sharedParts,
    test: { ...sharedParts.test, setupFiles: [SharedSpecCleanupSetupFile] },
  };
  if (replacing.length === 0) {
    return [sharedProject];
  }
  return [
    sharedProject,
    projectOf({ exclude, include: replacing, isolate: true, name: 'isolated' }),
  ];
};
