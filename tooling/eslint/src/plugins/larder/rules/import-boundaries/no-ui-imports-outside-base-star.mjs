import { admittedDependentsOf } from '@tooling/monorepo/workspaces/dependents';

import { importBoundaryRule } from './factory.mjs';
import { isToolingProductImport } from './no-tooling-product-imports.mjs';
import { UiContractPage } from './pages.mjs';

/**
 * Defines the edges between UI packages that the star around @ui/base forbids.
 *
 * No `workspace.dependents` list can admit these edges, so a list that named one would contradict
 * the star rather than extend it.
 */
const ForbiddenEdges = [
  {
    from: ['@ui/base'],
    message:
      '@ui/base is the hub of the UI packages and imports none of them. ' +
      `See ${UiContractPage}.`,
    to: ['subtype:ui'],
  },
  {
    from: ['subtype:ui', '!@ui/base'],
    message:
      'a UI package beside @ui/base is a satellite, which depends on the hub and on no other UI ' +
      `package. See ${UiContractPage}.`,
    to: ['subtype:ui', '!@ui/base'],
  },
];

/**
 * @param {import('./workspaces.mjs').WorkspaceGraph} graph The repository's workspaces.
 * @param {import('./workspaces.mjs').Workspace} importer The workspace holding the import.
 * @param {import('./workspaces.mjs').Workspace} target The workspace the import names.
 *
 * @returns {{ readonly message: string } | undefined} The forbidden edge, or undefined.
 */
export const forbiddenEdgeBetween = (graph, importer, target) =>
  ForbiddenEdges.find(
    edge =>
      admittedDependentsOf('', edge.from, graph.members).includes(importer.name) &&
      admittedDependentsOf('', edge.to, graph.members).includes(target.name),
  );

export const NoUiImportsOutsideBaseStarRule = importBoundaryRule({
  description:
    'Require the UI packages to form a star around @ui/base: the hub imports no UI package, and ' +
    'a satellite imports no UI package but the hub.',
  messages: {
    forbiddenEdge:
      '{{importer}} may not import {{target}}: {{message}} No workspace.dependents list admits ' +
      'this edge.',
  },
  scope: 'package',
  verdict: ({ graph, workspace }, filename, site, target) => {
    if (workspace === graph.root || isToolingProductImport(workspace, target)) {
      return null;
    }
    const forbiddenEdge = forbiddenEdgeBetween(graph, workspace, target);
    return forbiddenEdge === undefined
      ? null
      : {
          data: { importer: workspace.name, message: forbiddenEdge.message, target: target.name },
          messageId: 'forbiddenEdge',
        };
  },
});
