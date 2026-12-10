const FactoryTypes = new Set(['ArrowFunctionExpression', 'FunctionExpression']);

const WrapperTypes = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression']);

const unwrap = node => (WrapperTypes.has(node.type) ? unwrap(node.expression) : node);

const returnedExpressionOf = factory => {
  if (factory.body.type !== 'BlockStatement') {
    return factory.body;
  }
  const returnStatement = factory.body.body.find(statement => statement.type === 'ReturnStatement');
  return returnStatement?.argument ?? null;
};

const isViMockCall = node =>
  node.callee.type === 'MemberExpression' &&
  !node.callee.computed &&
  node.callee.object.type === 'Identifier' &&
  node.callee.object.name === 'vi' &&
  node.callee.property.type === 'Identifier' &&
  node.callee.property.name === 'mock';

const isWholesaleFactory = factory => {
  if (!FactoryTypes.has(factory.type)) {
    return false;
  }
  const returned = returnedExpressionOf(factory);
  if (returned === null) {
    return false;
  }
  const unwrapped = unwrap(returned);
  return (
    unwrapped.type === 'ObjectExpression' &&
    !unwrapped.properties.some(property => property.type === 'SpreadElement')
  );
};

/**
 * Defines the rule that reports a `vi.mock` factory returning an object literal with no spread.
 *
 * A one-argument automock, `vi.doMock` and a factory returning anything but an object literal pass.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoWholesaleModuleMocksRule = {
  create: context => ({
    CallExpression: node => {
      const [, factory] = node.arguments;
      if (isViMockCall(node) && factory !== undefined && isWholesaleFactory(factory)) {
        context.report({ messageId: 'wholesaleMock', node: factory });
      }
    },
  }),
  meta: {
    docs: {
      description:
        'Disallow a vi.mock factory that returns an object literal without spreading the ' +
        'original module.',
    },
    messages: {
      wholesaleMock:
        'This factory replaces the whole module, so any member the test does not list is ' +
        'undefined for every other importer: spread `await importOriginal()` and override only ' +
        'what the test replaces — see ' +
        'docs/wiki/practices/code-quality/testing/partial-module-mocks.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
