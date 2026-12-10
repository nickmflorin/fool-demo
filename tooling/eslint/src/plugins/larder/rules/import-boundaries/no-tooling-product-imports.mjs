import { ToolingProductPackages } from '../../../../constants.mjs';

import { importBoundaryRule } from './factory.mjs';
import { LayersPage } from './pages.mjs';
import { isTooling } from './workspaces.mjs';

/**
 * @param {import('./workspaces.mjs').Workspace} importer The workspace holding the import.
 * @param {import('./workspaces.mjs').Workspace} target The workspace the import names.
 *
 * @returns {boolean} True where this rule reports the import.
 */
export const isToolingProductImport = (importer, target) =>
  isTooling(importer) && !isTooling(target) && !ToolingProductPackages.includes(target.name);

export const NoToolingProductImportsRule = importBoundaryRule({
  description:
    'Require a tooling package to import no product workspace but ' +
    `${ToolingProductPackages.join(', ')}.`,
  messages: {
    toolingImportsProduct:
      '{{importer}} may not import {{target}}, a product workspace: nothing in tooling depends ' +
      `on the product but ${ToolingProductPackages.join(', ')}. See ${LayersPage}.`,
  },
  scope: 'package',
  verdict: ({ graph, workspace }, filename, site, target) =>
    workspace === graph.root || !isToolingProductImport(workspace, target)
      ? null
      : {
          data: { importer: workspace.name, target: target.name },
          messageId: 'toolingImportsProduct',
        },
});
