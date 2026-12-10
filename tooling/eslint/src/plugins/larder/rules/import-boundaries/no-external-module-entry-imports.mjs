import { dirname, resolve } from 'node:path';

import { entryVerdictOf } from '../../../../support/rules/entry-reach.mjs';

import { importBoundaryRule } from './factory.mjs';
import { kindOf } from './file-kinds.mjs';
import { pluginBoundaryVerdict } from './no-external-plugin-folder-imports.mjs';
import { relativeVerdict } from './no-relative-workspace-crossing.mjs';
import { ModulesPage } from './pages.mjs';
import { posixRelative } from './paths.mjs';
import { isTooling } from './workspaces.mjs';

const entryVerdict = ({ workspace }, filename, specifier) => {
  if (!isTooling(workspace) || kindOf(workspace, filename) === 'test') {
    return null;
  }
  const verdict = entryVerdictOf({
    importerPath: posixRelative(workspace.directory, filename),
    targetPath: posixRelative(workspace.directory, resolve(dirname(filename), specifier)),
  });
  return verdict === null
    ? null
    : {
        data: { ...verdict.data, importer: workspace.name, specifier },
        messageId: verdict.messageId,
      };
};

export const NoExternalModuleEntryImportsRule = importBoundaryRule({
  description:
    'Require the entry folders of a tooling package to be imported only by their own files and ' +
    'its specs, and every exec.mts by nothing but a spec.',
  messages: {
    entryPrivate:
      "'{{specifier}}' is a file of the entry folder {{entry}}, which only that folder imports: " +
      `a file another entry or a module file needs sits at its module's root. See ${ModulesPage}.`,
    entryRun:
      "{{importer}} may not import '{{specifier}}': an exec.mts only runs, so nothing imports " +
      `it, and the logic a spec needs sits in a sibling file. See ${ModulesPage}.`,
  },
  scope: 'relative',
  verdict: (importer, filename, specifier) =>
    pluginBoundaryVerdict(importer, filename, specifier) === null &&
    relativeVerdict(importer, filename, specifier) === null
      ? entryVerdict(importer, filename, specifier)
      : null,
});
