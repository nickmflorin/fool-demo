const HookName = /^use[A-Z0-9]/;

const isHookCall = ({ callee }) => {
  if (callee.type === 'Identifier') {
    return callee.name === 'use' || HookName.test(callee.name);
  }
  return (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.type === 'Identifier' &&
    HookName.test(callee.property.name)
  );
};

const TypeWrappers = new Set([
  'TSAsExpression',
  'TSNonNullExpression',
  'TSSatisfiesExpression',
  'TSTypeAssertion',
]);

const outermostOf = node => {
  let current = node;
  while (TypeWrappers.has(current.parent.type)) {
    current = current.parent;
  }
  return current;
};

const isBinding = node => {
  const { parent } = node;
  switch (parent.type) {
    case 'ArrowFunctionExpression':
      return parent.body === node;
    case 'AssignmentExpression':
      return parent.right === node;
    case 'ExportDefaultDeclaration':
    case 'ExpressionStatement':
    case 'ReturnStatement':
      return true;
    case 'VariableDeclarator':
      return parent.init === node;
    default:
      return false;
  }
};

/**
 * Defines the rule that reports a hook call whose result is consumed inline inside another
 * expression rather than bound first.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const HookResultBindingRule = {
  create: context => ({
    CallExpression: node => {
      if (isHookCall(node) && !isBinding(outermostOf(node))) {
        context.report({ messageId: 'inlineHookResult', node });
      }
    },
  }),
  meta: {
    docs: {
      description: 'Require a hook call to be bound to a variable before its result is used.',
    },
    messages: {
      inlineHookResult:
        "A hook's result is bound to a variable first and used separately, never consumed " +
        'inline inside another expression. See ' +
        'docs/wiki/practices/code-quality/react/custom-hooks/hook-result-binding.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
