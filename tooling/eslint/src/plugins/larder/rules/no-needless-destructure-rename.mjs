import { ReservedWords } from '../ast/reserved-words.mjs';
import { someScopeAbove } from '../ast/scopes.mjs';

const boundNameOf = value => {
  if (value.type === 'Identifier') {
    return value.name;
  }
  if (value.type === 'AssignmentPattern' && value.left.type === 'Identifier') {
    return value.left.name;
  }
  return null;
};

const rootPatternOf = pattern => {
  if (pattern.parent.type === 'Property' && pattern.parent.value === pattern) {
    return rootPatternOf(pattern.parent.parent);
  }
  if (
    (pattern.parent.type === 'AssignmentPattern' && pattern.parent.left === pattern) ||
    pattern.parent.type === 'ArrayPattern' ||
    pattern.parent.type === 'RestElement'
  ) {
    return rootPatternOf(pattern.parent);
  }
  return pattern;
};

const declaresBindings = pattern => {
  const root = rootPatternOf(pattern);
  return (
    (root.parent.type === 'VariableDeclarator' && root.parent.id === root) ||
    (Array.isArray(root.parent.params) && root.parent.params.includes(root))
  );
};

const bindsValue = (scope, name) => {
  const variable = scope.set.get(name);
  return variable !== undefined && variable.defs.length > 0 && variable.isValueVariable !== false;
};

const bindsAbove = (scope, name) => someScopeAbove(scope, candidate => bindsValue(candidate, name));

const bindsWithin = (scope, name) =>
  bindsValue(scope, name) || scope.childScopes.some(child => bindsWithin(child, name));

/**
 * Defines the rule that reports a rename in a destructuring declaration or parameter unless the
 * property's name is bound as a value in the same, an enclosing or a nested scope, leaving out a
 * `_`-prefixed binding and a reserved-word key.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoNeedlessDestructureRenameRule = {
  create: context => ({
    Property: node => {
      if (
        node.parent.type !== 'ObjectPattern' ||
        node.computed ||
        node.shorthand ||
        node.key.type !== 'Identifier' ||
        ReservedWords.has(node.key.name)
      ) {
        return;
      }
      const boundName = boundNameOf(node.value);
      if (boundName === null || boundName === node.key.name || boundName.startsWith('_')) {
        return;
      }
      if (!declaresBindings(node.parent)) {
        return;
      }
      const scope = context.sourceCode.getScope(node);
      if (bindsAbove(scope, node.key.name) || bindsWithin(scope, node.key.name)) {
        return;
      }
      context.report({
        data: { bound: boundName, key: node.key.name },
        messageId: 'needlessRename',
        node,
      });
    },
  }),
  meta: {
    docs: {
      description: 'Forbid renaming a destructured property where no other binding collides.',
    },
    messages: {
      needlessRename:
        'Keep `{{key}}` under its own name instead of renaming it to `{{bound}}`. Rename a ' +
        'destructured property only where another binding of `{{key}}` would collide. See ' +
        'docs/wiki/practices/code-quality/style/destructuring/destructuring-renames.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
