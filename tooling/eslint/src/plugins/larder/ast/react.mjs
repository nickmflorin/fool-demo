import { someScopeAbove } from './scopes.mjs';

const HookNamePattern = /^use[A-Z0-9]/;

/**
 * Checks whether a call expression calls a function named as a React hook.
 */
export const isHookCall = ({ callee }) => {
  if (callee.type === 'Identifier') {
    return callee.name === 'use' || HookNamePattern.test(callee.name);
  }
  return (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.type === 'Identifier' &&
    HookNamePattern.test(callee.property.name)
  );
};

/**
 * Resolves the identifier a JSX element name starts from, or the namespace of a namespaced name.
 */
export const jsxRootOf = elementName => {
  switch (elementName.type) {
    case 'JSXMemberExpression':
      return jsxRootOf(elementName.object);
    case 'JSXNamespacedName':
      return elementName.namespace;
    default:
      return elementName;
  }
};

const isScopeWithin = (scope, outer) => someScopeAbove(scope, candidate => candidate === outer);

/**
 * Checks whether either of two scopes encloses the other.
 */
export const areScopesNested = (first, second) =>
  isScopeWithin(first, second) || isScopeWithin(second, first);
