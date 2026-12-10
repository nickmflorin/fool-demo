import { withoutTypeWrappers } from './member-chains.mjs';
import { isHookCall, jsxRootOf } from './react.mjs';
import { camelCaseOf, isShorthandValue } from './renames.mjs';

/**
 * Defines the camelCase shape a local binding's name takes, after any leading sigils.
 */
export const CamelCasePattern = /^[_$]*[a-z][A-Za-z0-9]*$/;

const SigilsOnlyPattern = /^[_$]+$/;

const PascalCasePattern = /^[_$]*[A-Z](?=[A-Za-z0-9]*[a-z])[A-Za-z0-9]*$/;

const LocalDefinitionTypes = new Set(['CatchClause', 'FunctionName', 'Parameter', 'Variable']);

const UnreadScopeTypes = new Set(['function-expression-name', 'tsModule']);

/**
 * Defines the node types of a function written as an expression rather than declared.
 */
export const FunctionValueTypes = new Set(['ArrowFunctionExpression', 'FunctionExpression']);

const FunctionTypes = new Set([...FunctionValueTypes, 'FunctionDeclaration']);

/**
 * Defines the keys under which a value passed is taken as a component.
 *
 * React Router reads a route's components, and Testing Library its render wrapper, from these keys,
 * so a PascalCase local passed under one of them is a component rather than a value.
 */
const ComponentSlotNames = new Set(['Component', 'ErrorBoundary', 'HydrateFallback', 'wrapper']);

const ComponentWrapperNames = new Set(['forwardRef', 'lazy', 'memo']);

const isParameterProperty = identifier => {
  const parameter = identifier.parent.type === 'AssignmentPattern' ? identifier.parent : identifier;
  return parameter.parent.type === 'TSParameterProperty';
};

const isSignatureParameter = definition => definition.type === 'Parameter' && !definition.node.body;

const isLocalDefinition = definition =>
  LocalDefinitionTypes.has(definition.type) &&
  !isSignatureParameter(definition) &&
  !isParameterProperty(definition.name);

const isLocalBinding = variable =>
  variable.scope.block.type !== 'Program' &&
  !UnreadScopeTypes.has(variable.scope.type) &&
  variable.defs.length > 0 &&
  variable.defs.every(isLocalDefinition);

/**
 * Resolves the value a binding's identifier is initialized with, by its declarator or its default,
 * or `null` where it has neither.
 */
export const initializerOf = identifier => {
  if (identifier.parent.type === 'VariableDeclarator' && identifier.parent.id === identifier) {
    return identifier.parent.init;
  }
  return identifier.parent.type === 'AssignmentPattern' && identifier.parent.left === identifier
    ? identifier.parent.right
    : null;
};

const calledNameOf = callee =>
  callee.type === 'MemberExpression' && !callee.computed ? callee.property.name : callee.name;

const isClassExpressionBinding = identifier =>
  initializerOf(identifier)?.type === 'ClassExpression';

const isConstructed = variable =>
  variable.references.some(
    ({ identifier }) =>
      identifier.parent.type === 'NewExpression' && identifier.parent.callee === identifier,
  );

const isComponentSlotValue = ({ parent }) => {
  if (parent.type === 'JSXExpressionContainer') {
    return parent.parent.type === 'JSXAttribute' && ComponentSlotNames.has(parent.parent.name.name);
  }
  return (
    parent.type === 'Property' &&
    parent.parent.type === 'ObjectExpression' &&
    !parent.computed &&
    ComponentSlotNames.has(parent.key.name ?? parent.key.value)
  );
};

const isCreatedElementType = identifier =>
  identifier.parent.type === 'CallExpression' &&
  identifier.parent.arguments[0] === identifier &&
  calledNameOf(identifier.parent.callee) === 'createElement';

const isUsedAsClass = identifier =>
  identifier.parent.superClass === identifier ||
  (identifier.parent.type === 'BinaryExpression' &&
    identifier.parent.operator === 'instanceof' &&
    identifier.parent.right === identifier);

const isWrappedComponent = identifier => {
  const initializer = initializerOf(identifier);
  if (!initializer) {
    return false;
  }
  const value = withoutTypeWrappers(initializer);
  return value.type === 'CallExpression' && ComponentWrapperNames.has(calledNameOf(value.callee));
};

const isNullLiteral = node => node?.type === 'Literal' && node.raw === 'null';

const isNullBody = body =>
  body.type === 'BlockStatement'
    ? body.body.length === 1 &&
      body.body[0].type === 'ReturnStatement' &&
      isNullLiteral(body.body[0].argument)
    : isNullLiteral(body);

const isEmptyComponent = definition => {
  const component =
    definition.type === 'FunctionName' ? definition.node : initializerOf(definition.name);
  return FunctionTypes.has(component?.type) && isNullBody(component.body);
};

const isPascalCaseComponentOrClass = variable =>
  PascalCasePattern.test(variable.name) &&
  (variable.references.some(
    ({ identifier }) =>
      isComponentSlotValue(identifier) ||
      isCreatedElementType(identifier) ||
      isUsedAsClass(identifier),
  ) ||
    variable.defs.some(
      definition => isWrappedComponent(definition.name) || isEmptyComponent(definition),
    ));

const isOutsideCamelCase = variable =>
  !CamelCasePattern.test(variable.name) && !SigilsOnlyPattern.test(variable.name);

const isExempt = variable =>
  isConstructed(variable) ||
  isPascalCaseComponentOrClass(variable) ||
  variable.defs.some(
    definition => isShorthandValue(definition.name) || isClassExpressionBinding(definition.name),
  );

/**
 * Tests whether a variable is a local binding named outside camelCase, whose camelCase form differs
 * from its name, that no exemption keeps from a rename.
 */
export const isRenameCandidate = variable =>
  isLocalBinding(variable) &&
  isOutsideCamelCase(variable) &&
  camelCaseOf(variable.name) !== variable.name &&
  !isExempt(variable);

const isReactFunctionBinding = (definition, reactAncestors) => {
  if (definition.type === 'FunctionName') {
    return reactAncestors.has(definition.node);
  }
  const initializer = initializerOf(definition.name);
  return FunctionValueTypes.has(initializer?.type) && reactAncestors.has(initializer);
};

/**
 * Tracks which functions in a file render JSX or call a hook, and which names the file renders as
 * JSX elements, so a rule can exempt those bindings from a rename.
 *
 * @param {import('eslint').Rule.RuleContext} context The context of the rule the tracker serves.
 *
 * @returns {{
 *   isExempt: (variable: import('eslint').Scope.Variable) => boolean,
 *   jsxElementNames: Set<string>,
 *   visitors: import('eslint').Rule.RuleListener,
 * }}
 *   The `isExempt` test for a variable, the set of rendered element names, and the visitors the
 *   rule registers to fill both.
 */
export const reactUseOf = context => {
  /** @type {Set<string>} */
  const jsxElementNames = new Set();
  const reactAncestors = new Set();

  const noteReactUse = node => {
    for (const ancestor of context.sourceCode.getAncestors(node)) {
      reactAncestors.add(ancestor);
    }
  };
  return {
    isExempt: variable =>
      jsxElementNames.has(variable.name) ||
      variable.defs.some(definition => isReactFunctionBinding(definition, reactAncestors)),
    jsxElementNames,
    visitors: {
      CallExpression: node => {
        if (isHookCall(node)) {
          noteReactUse(node);
        }
      },
      JSXFragment: noteReactUse,
      JSXOpeningElement: node => {
        noteReactUse(node);
        jsxElementNames.add(jsxRootOf(node.name).name);
      },
    },
  };
};
