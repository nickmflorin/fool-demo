import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

import { closestDirectoryWhere } from '../directories.mjs';

const SpecFilePattern = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

const TestFolders = new Set(['tests', '__tests__']);

/**
 * The walk climbs from the file rather than matching a folder group in its path, so a workspace
 * nested below a group folder, such as one under `packages/capture/`, resolves to its own root and
 * never to the group's.
 *
 * @param {string} filename The path of the file, with forward slashes.
 *
 * @returns {string | null} The workspace root, or null when no ancestor holds a manifest.
 */
const findWorkspaceRoot = filename =>
  closestDirectoryWhere(posix.dirname(filename), directory =>
    existsSync(posix.join(directory, 'package.json')),
  );

/**
 * An unreadable manifest answers false, so a path under a folder that is not a workspace is never
 * reported.
 *
 * @param {string} manifestPath The path of the manifest to read.
 *
 * @returns {boolean} Whether the manifest declares the package type.
 */
const isPackageManifest = manifestPath => {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return false;
  }
  return manifest?.workspace?.type === 'package';
};

/**
 * Defines the rule 'larder/tests-in-root': a spec in a package lives in the package's root
 * `tests/` folder, mirroring `src/`, and never under `src/`.
 *
 * It applies to every workspace whose manifest declares the `package` type, however deep below its
 * folder group the workspace sits. An app declared under `packages/` at a legacy path holds its
 * specs beside the modules they cover and is left alone.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const TestsInRootRule = {
  create: context => ({
    Program: () => {
      const filename = context.filename.replaceAll('\\', '/');
      if (!SpecFilePattern.test(filename)) {
        return;
      }
      const root = findWorkspaceRoot(filename);
      if (root === null || !filename.startsWith(`${root}/src/`)) {
        return;
      }
      if (!isPackageManifest(posix.join(root, 'package.json'))) {
        return;
      }
      const beneathSource = filename.slice(`${root}/src/`.length);
      const segments = beneathSource.split('/').filter(segment => !TestFolders.has(segment));
      context.report({
        data: { expected: `tests/${segments.join('/')}` },
        loc: { column: 0, line: 1 },
        messageId: 'specUnderSource',
      });
    },
  }),
  meta: {
    docs: {
      description: "Require a package's specs to live in its root tests/ folder, not under src/.",
    },
    messages: {
      specUnderSource:
        "A package's specs live in its root tests/ folder, mirroring src/, and never under " +
        'src/. Move this spec to {{ expected }} in the package root.',
    },
    schema: [],
    type: 'problem',
  },
};
