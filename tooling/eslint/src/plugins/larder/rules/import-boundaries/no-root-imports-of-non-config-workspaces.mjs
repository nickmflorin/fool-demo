import { RootConfigPackages, RootConfigTypeSurfaces } from '../../../../constants.mjs';

import { importBoundaryRule } from './factory.mjs';
import { kindOf } from './file-kinds.mjs';
import { LayersPage } from './pages.mjs';
import { posixRelative } from './paths.mjs';

const isAdmittedRootConfigImport = (target, { isTypeOnly, specifier }) =>
  RootConfigPackages.includes(target.name) ||
  (isTypeOnly && RootConfigTypeSurfaces.some(surface => specifier.startsWith(surface)));

const rootVerdict = (graph, target, filename, site) =>
  kindOf(graph.root, filename) === 'config' && isAdmittedRootConfigImport(target, site)
    ? null
    : {
        data: {
          file: posixRelative(graph.root.directory, filename),
          target: target.name,
        },
        messageId: 'rootImport',
      };

/**
 * Defines the rule that reports a file outside every workspace importing a workspace beyond the
 * root config packages.
 *
 * No `workspace.dependents` list names the root, so only a root config file may import a workspace,
 * and code that needs one belongs in a workspace.
 */
export const NoRootImportsOfNonConfigWorkspacesRule = importBoundaryRule({
  description:
    'Require every import of a workspace from outside the workspaces to come from a config file ' +
    `a root tool looks for, and to name ${RootConfigPackages.join(', ')} or take types alone ` +
    `from ${RootConfigTypeSurfaces.join(', ')}.`,
  messages: {
    rootImport:
      '{{file}} sits outside every workspace and may not import {{target}}: the root scope ' +
      `imports only ${RootConfigPackages.join(', ')}, and types alone from ` +
      `${RootConfigTypeSurfaces.join(', ')}, and only from a config file a root tool looks for, ` +
      `so code that needs {{target}} belongs in a workspace that may depend on it. See ` +
      `${LayersPage}.`,
  },
  scope: 'package',
  verdict: ({ graph, workspace }, filename, site, target) =>
    workspace === graph.root ? rootVerdict(graph, target, filename, site) : null,
});
