import { dirname } from 'node:path';

import { importerOf } from './workspaces.mjs';

/**
 * @typedef {{
 *   readonly data?: Record<string, string>;
 *   readonly messageId: string;
 * }} Verdict
 */

/**
 * @typedef {{
 *   readonly isTypeOnly: boolean;
 *   readonly specifier: string;
 * }} ImportSite
 */

/**
 * @typedef {(
 *   importer: import('./workspaces.mjs').Importer,
 *   filename: string,
 *   site: ImportSite,
 *   target: import('./workspaces.mjs').Workspace,
 * ) => Verdict | null} PackageVerdict
 */

/**
 * @typedef {(
 *   importer: import('./workspaces.mjs').Importer,
 *   filename: string,
 *   specifier: string,
 * ) => Verdict | null} RelativeVerdict
 */

/**
 * @typedef {{
 *   readonly description: string;
 *   readonly messages: Record<string, string>;
 *   readonly scope: 'package' | 'relative';
 *   readonly verdict: PackageVerdict | RelativeVerdict;
 * }} ImportBoundaryOptions
 */

const SpecifierSelector =
  ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression) > ' +
  'Literal.source, ' +
  "CallExpression[callee.type='Identifier'][callee.name='require'][arguments.length=1] > " +
  'Literal.arguments[value=/./]';

const packageNameOf = specifier => {
  const segments = specifier.split('/');
  return segments.slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
};

const isRelativeSpecifier = specifier => specifier.startsWith('.');

const ScopeVerdicts = {
  package: (verdict, importer, filename, site) => {
    if (isRelativeSpecifier(site.specifier)) {
      return null;
    }
    const target = importer.graph.byName.get(packageNameOf(site.specifier));
    return target === undefined || target === importer.workspace
      ? null
      : verdict(importer, filename, site, target);
  },
  relative: (verdict, importer, filename, site) =>
    isRelativeSpecifier(site.specifier) ? verdict(importer, filename, site.specifier) : null,
};

/**
 * Builds an ESLint rule that reports each import a verdict function rejects.
 *
 * The rules built here run in a fixed order, so a verdict skips an import an earlier rule claims
 * and an import earns at most one report.
 *
 * @param {ImportBoundaryOptions} options
 *   The rule's description, its messages, the scope its verdict judges and the verdict itself. The
 *   `package` scope covers a specifier naming a workspace other than the importer's, and
 *   `relative` one that starts with `.`.
 *
 * @returns {import('eslint').Rule.RuleModule} A rule module reporting under the given messages.
 */
export const importBoundaryRule = ({ description, messages, scope, verdict }) => ({
  create: context => {
    const filename = context.physicalFilename;
    const importer = importerOf(dirname(filename));
    return importer === null
      ? {}
      : {
          [SpecifierSelector]: node => {
            const report = ScopeVerdicts[scope](verdict, importer, filename, {
              isTypeOnly: node.parent.importKind === 'type' || node.parent.exportKind === 'type',
              specifier: node.value,
            });
            if (report !== null) {
              context.report({ ...report, node });
            }
          },
        };
  },
  meta: {
    docs: { description },
    messages,
    schema: [],
    type: 'problem',
  },
});
