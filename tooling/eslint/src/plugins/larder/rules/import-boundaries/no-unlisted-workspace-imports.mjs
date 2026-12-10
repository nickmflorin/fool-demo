import { admittedDependentsOf, dependentsText } from '@tooling/monorepo/workspaces/dependents';

import { ToolchainPackages } from '../../../../constants.mjs';

import { importBoundaryRule } from './factory.mjs';
import { kindOf } from './file-kinds.mjs';
import { isProductToolingImport } from './no-product-source-tooling-imports.mjs';
import { isToolingProductImport } from './no-tooling-product-imports.mjs';
import { forbiddenEdgeBetween } from './no-ui-imports-outside-base-star.mjs';
import { DependentsPage, LayersPage } from './pages.mjs';

const ToolchainKinds = ['config', 'script'];

const dependentsVerdict = (graph, importer, target, kind) => {
  const { dependents } = target;
  if (
    dependents === null ||
    admittedDependentsOf(target.name, dependents, graph.members).includes(importer.name)
  ) {
    return null;
  }
  const data = {
    dependents: dependentsText(dependents),
    importer: importer.name,
    kind,
    target: target.name,
  };
  if (!ToolchainPackages.includes(target.name)) {
    return { data, messageId: 'notADependent' };
  }
  return ToolchainKinds.includes(kind) ? null : { data, messageId: 'toolchainOutside' };
};

export const NoUnlistedWorkspaceImportsRule = importBoundaryRule({
  description:
    'Require every import between workspaces to be one the imported workspace admits by its ' +
    'workspace.dependents, and an import of the toolchain from a workspace it does not admit to ' +
    'come from a config file or a script.',
  messages: {
    notADependent:
      '{{importer}} may not import {{target}}, which admits {{dependents}}: a workspace that ' +
      'declares workspace.dependents is imported only by the workspaces it admits. See ' +
      `${DependentsPage}.`,
    toolchainOutside:
      '{{importer}} may not import {{target}} from a {{kind}} file, since {{target}} admits ' +
      '{{dependents}}: the toolchain is open to every workspace only from config files and ' +
      `scripts. See ${LayersPage}.`,
  },
  scope: 'package',
  verdict: ({ graph, workspace }, filename, site, target) =>
    workspace === graph.root ||
    isToolingProductImport(workspace, target) ||
    forbiddenEdgeBetween(graph, workspace, target) !== undefined ||
    isProductToolingImport(workspace, target)
      ? null
      : dependentsVerdict(graph, workspace, target, kindOf(workspace, filename)),
});
