const LucideSource = 'lucide-react';

const rootIdentifierOf = name => {
  if (name.type === 'JSXMemberExpression') {
    return rootIdentifierOf(name.object);
  }
  return name.type === 'JSXIdentifier' ? name : null;
};

const variableNamed = (scope, name) => {
  for (let current = scope; current !== null; current = current.upper) {
    const found = current.set.get(name);
    if (found !== undefined) {
      return found;
    }
  }
  return null;
};

const isLucideImport = variable =>
  variable !== null &&
  variable.defs.some(
    definition =>
      definition.type === 'ImportBinding' && definition.parent.source.value === LucideSource,
  );

/**
 * Defines the rule that reports a JSX element whose name is bound by an import from `lucide-react`,
 * whether named, renamed or reached as a namespace member. Passing such an import as a value is not
 * reported.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoLucideElementsRule = {
  create: context => ({
    JSXOpeningElement: node => {
      const root = rootIdentifierOf(node.name);
      if (root === null) {
        return;
      }
      const variable = variableNamed(context.sourceCode.getScope(node), root.name);
      if (isLucideImport(variable)) {
        context.report({
          data: { name: context.sourceCode.getText(node.name) },
          messageId: 'lucideElement',
          node: node.name,
        });
      }
    },
  }),
  meta: {
    docs: {
      description: 'Forbid rendering an icon imported from `lucide-react` as a JSX element.',
    },
    messages: {
      lucideElement:
        'Do not render `<{{name}} />` directly: pass the icon as a value to a component that ' +
        'takes one, or render it through `Icon`. Rendering a `lucide-react` icon as an element ' +
        'bypasses the icon scale and the loading swap.',
    },
    schema: [],
    type: 'suggestion',
  },
};
