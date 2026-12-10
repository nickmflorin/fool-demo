import { RetiredUiImports } from './imports.mjs';

const nameOf = node => (node.type === 'Identifier' ? node.name : node.value);

const retiredKeyOf = (source, name) => `${source} ${name}`;

const Replacements = new Map(
  RetiredUiImports.flatMap(({ names, replacement, source }) =>
    names.map(name => [retiredKeyOf(source, name), replacement]),
  ),
);

/**
 * Defines the rule that reports a named import or re-export of a retired UI component from the
 * subpath that still exports it.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoRetiredUiImportsRule = {
  create: context => {
    const reportRetired = (source, specifier, imported) => {
      const name = nameOf(imported);
      const replacement = Replacements.get(retiredKeyOf(source, name));
      if (replacement !== undefined) {
        context.report({
          data: { name, replacement, source },
          messageId: 'retiredImport',
          node: specifier,
        });
      }
    };
    return {
      'ExportNamedDeclaration[source]': node => {
        node.specifiers.forEach(specifier => {
          reportRetired(node.source.value, specifier, specifier.local);
        });
      },
      ImportDeclaration: node => {
        node.specifiers.forEach(specifier => {
          if (specifier.type === 'ImportSpecifier') {
            reportRetired(node.source.value, specifier, specifier.imported);
          }
        });
      },
    };
  },
  meta: {
    docs: {
      description:
        'Forbid importing a retired UI component from the subpath that still exports it.',
    },
    messages: {
      retiredImport:
        "'{{name}}' from '{{source}}' is a retired component, kept only until its importers " +
        'migrate, so a new import of it adds to that migration. {{replacement}}',
    },
    schema: [],
    type: 'suggestion',
  },
};
