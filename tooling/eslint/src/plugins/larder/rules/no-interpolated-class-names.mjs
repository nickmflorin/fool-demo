const ClassNameCallees = new Set([
  'cn',
  'clsx',
  'classnames',
  'classNames',
  'twMerge',
  'twJoin',
  'cva',
  'tv',
]);

const VariantCallees = new Set(['cva', 'tv']);

const TransparentParentTypes = new Set([
  'ConditionalExpression',
  'LogicalExpression',
  'ArrayExpression',
  'SpreadElement',
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
]);

const ContainerParentTypes = new Set([
  'ObjectExpression',
  'ArrayExpression',
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
]);

const ClassNamePattern = /class_?names?$/i;

const ClassesSuffixPattern = /Classes$/;

const EndsInWhitespacePattern = /\s$/;

const StartsWithWhitespacePattern = /^\s/;

const isClassNameLike = name =>
  name === 'class' || ClassNamePattern.test(name) || ClassesSuffixPattern.test(name);

const hasAdjacentInterpolations = template =>
  template.quasis.slice(1, -1).some(between => between.value.cooked === '');

const hasFragmentInterpolation = template =>
  hasAdjacentInterpolations(template) ||
  template.quasis.slice(0, -1).some((before, index) => {
    const textBefore = before.value.cooked;
    const textAfter = template.quasis[index + 1].value.cooked;
    return (
      (textBefore !== '' && !EndsInWhitespacePattern.test(textBefore)) ||
      (textAfter !== '' && !StartsWithWhitespacePattern.test(textAfter))
    );
  });

const isTestOperand = node =>
  (node.parent.type === 'ConditionalExpression' && node.parent.test === node) ||
  (node.parent.type === 'LogicalExpression' &&
    node.parent.operator === '&&' &&
    node.parent.left === node);

const isTransparentLink = node =>
  TransparentParentTypes.has(node.parent.type) && !isTestOperand(node);

const isJoinedArray = node =>
  node.type === 'ArrayExpression' &&
  node.parent.type === 'MemberExpression' &&
  !node.parent.computed &&
  node.parent.property.name === 'join' &&
  node.parent.parent.type === 'CallExpression' &&
  node.parent.parent.callee === node.parent;

const climbTransparentParents = node => {
  if (isTransparentLink(node)) {
    return climbTransparentParents(node.parent);
  }

  if (isJoinedArray(node)) {
    return climbTransparentParents(node.parent.parent);
  }
  return node;
};

const isContainerLink = node =>
  ContainerParentTypes.has(node.parent.type) ||
  (node.parent.type === 'Property' && node.parent.value === node);

const climbContainerParents = node =>
  isContainerLink(node) ? climbContainerParents(node.parent) : node;

const nameOfReference = target => {
  if (target.type === 'Identifier') {
    return target.name;
  }
  return target.type === 'MemberExpression' && !target.computed ? target.property.name : '';
};

const isCallTo = (call, names) =>
  call.type === 'CallExpression' && names.has(nameOfReference(call.callee));

const keyNameOf = property => {
  if (property.computed) {
    return '';
  }

  if (property.key.type === 'Literal') {
    return typeof property.key.value === 'string' ? property.key.value : '';
  }
  return property.key.name;
};

const isClassNameProperty = node => {
  if (node.parent.value === node) {
    return isClassNameLike(keyNameOf(node.parent));
  }

  const object = node.parent.parent;
  return (
    node.parent.computed &&
    node.parent.key === node &&
    object.type === 'ObjectExpression' &&
    isCallTo(object.parent, ClassNameCallees)
  );
};

const isClassNameJsxAttribute = node => {
  const attribute = node.parent.parent;
  return (
    attribute.type === 'JSXAttribute' &&
    attribute.name.type === 'JSXIdentifier' &&
    isClassNameLike(attribute.name.name)
  );
};

const isClassNameCallArgument = node => isCallTo(node.parent, ClassNameCallees);

const isClassNameField = node =>
  node.parent.value === node && isClassNameLike(keyNameOf(node.parent));

const isClassNameVariable = declarator =>
  declarator.id.type === 'Identifier' && isClassNameLike(declarator.id.name);

const isClassNameDeclarator = node => isClassNameVariable(node.parent);

const isClassNameAssignment = node => isClassNameLike(nameOfReference(node.parent.left));

const PositionChecks = new Map([
  ['CallExpression', isClassNameCallArgument],
  ['Property', isClassNameProperty],
  ['JSXExpressionContainer', isClassNameJsxAttribute],
  ['PropertyDefinition', isClassNameField],
  ['VariableDeclarator', isClassNameDeclarator],
  ['AssignmentExpression', isClassNameAssignment],
  ['AssignmentPattern', isClassNameAssignment],
]);

const isInClassMap = template => {
  const { parent } = climbContainerParents(template);
  return (
    isCallTo(parent, VariantCallees) ||
    (parent.type === 'VariableDeclarator' && isClassNameVariable(parent))
  );
};

const isInClassNamePosition = template => {
  const node = climbTransparentParents(template);
  const check = PositionChecks.get(node.parent.type);
  return (check ? check(node) : false) || isInClassMap(template);
};

/**
 * Defines the rule 'larder/no-interpolated-class-names': a class name never splices a value into
 * part of a class token.
 *
 * Tailwind generates a class only from a complete string in the source, so an interpolated fragment
 * such as `bg-${color}` produces no CSS rule and the class silently does nothing.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoInterpolatedClassNamesRule = {
  create: context => ({
    TemplateLiteral: node => {
      if (hasFragmentInterpolation(node) && isInClassNamePosition(node)) {
        context.report({ messageId: 'interpolatedClassName', node });
      }
    },
  }),
  meta: {
    docs: {
      description:
        'Disallow interpolating into a class token, which Tailwind cannot see in the source.',
    },
    messages: {
      interpolatedClassName:
        'A class name built by interpolating into a class token is invisible to Tailwind, ' +
        'which generates a class only from a complete string in the source. Write each class ' +
        'out whole and choose between them with a lookup record or a conditional. ' +
        'See the larder/no-interpolated-class-names note in ' +
        'docs/wiki/practices/code-quality/guardrails/eslint.md.',
    },
    schema: [],
    type: 'problem',
  },
};
