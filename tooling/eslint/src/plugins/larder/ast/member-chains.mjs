/**
 * Defines the TypeScript expression types that wrap a value in a type and leave the value as it is.
 */
export const TypeWrapperTypes = new Set([
  'TSAsExpression',
  'TSInstantiationExpression',
  'TSNonNullExpression',
  'TSSatisfiesExpression',
  'TSTypeAssertion',
]);

/**
 * Strips every TypeScript type wrapper from an expression, down to the value it wraps.
 */
export const withoutTypeWrappers = node =>
  TypeWrapperTypes.has(node.type) ? withoutTypeWrappers(node.expression) : node;

const readWrappedRoot = node => chainRootNameOf(node.expression);

const RootNameReaders = {
  ChainExpression: readWrappedRoot,
  Identifier: node => node.name,
  MemberExpression: node => chainRootNameOf(node.object),
  TSAsExpression: readWrappedRoot,
  TSNonNullExpression: readWrappedRoot,
  TSTypeAssertion: readWrappedRoot,
  UnaryExpression: node => (node.operator === 'typeof' ? chainRootNameOf(node.argument) : null),
};

/**
 * Finds the name of the identifier a member chain starts from, seeing through optional chaining,
 * non-null and type assertions, and `typeof`.
 *
 * @param {{ type: string }} node The expression whose chain is read.
 *
 * @returns {null | string}
 *   The root identifier's name, or null where the expression is not such a chain.
 */
export const chainRootNameOf = node => {
  if (!Object.hasOwn(RootNameReaders, node.type)) {
    return null;
  }
  return RootNameReaders[node.type](node);
};
