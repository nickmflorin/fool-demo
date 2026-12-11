import { ProductScriptPackages, ToolchainPackages } from '../../../../constants.mjs';

import { importBoundaryRule } from './factory.mjs';
import { kindOf } from './file-kinds.mjs';
import { isToolingProductImport } from './no-tooling-product-imports.mjs';
import { forbiddenEdgeBetween } from './no-ui-imports-outside-base-star.mjs';
import { LayersPage } from './pages.mjs';
import { isTooling } from './workspaces.mjs';

const ProductAllowances = {
  config: ToolchainPackages,
  script: ProductScriptPackages,
  test: ProductScriptPackages,
};

const productVerdict = (importer, target, kind) => {
  const data = {
    importer: importer.name,
    kind,
    target: target.name,
  };
  if (kind === 'source') {
    return { data, messageId: 'productSource' };
  }
  return ProductAllowances[kind].includes(target.name) ? null : { data, messageId: 'productOther' };
};

/**
 * @param {import('./workspaces.mjs').Workspace} importer The workspace holding the import.
 * @param {import('./workspaces.mjs').Workspace} target The workspace the import names.
 *
 * @returns {boolean} True where a product workspace imports a tooling package.
 */
export const isProductToolingImport = (importer, target) =>
  // <--- DEMO ONLY ---> demo workspace: the demo may build on the tooling
  importer.subtype !== 'demo' && !isTooling(importer) && isTooling(target);

export const NoProductSourceToolingImportsRule = importBoundaryRule({
  description:
    'Require a product workspace to import no tooling package from its sources, only the ' +
    `toolchain from its config files, and only ${ProductScriptPackages.join(', ')} from its ` +
    'scripts and tests.',
  messages: {
    productOther:
      '{{importer}} may not import {{target}} from a {{kind}} file: a product workspace takes ' +
      `only the toolchain in its config files, and only ${ProductScriptPackages.join(', ')} ` +
      `in its scripts and tests. See ${LayersPage}.`,
    productSource:
      '{{importer}} may not import {{target}} from its sources: a product workspace imports no ' +
      `tooling package from its sources. See ${LayersPage}.`,
  },
  scope: 'package',
  verdict: ({ graph, workspace }, filename, site, target) =>
    workspace === graph.root ||
    isToolingProductImport(workspace, target) ||
    forbiddenEdgeBetween(graph, workspace, target) !== undefined ||
    !isProductToolingImport(workspace, target)
      ? null
      : productVerdict(workspace, target, kindOf(workspace, filename)),
});
