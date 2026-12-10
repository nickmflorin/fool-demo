import { isRenameCandidate, reactUseOf } from '../ast/local-bindings.mjs';
import { TypeWrapperTypes, withoutTypeWrappers } from '../ast/member-chains.mjs';
import { areScopesNested } from '../ast/react.mjs';
import { camelCaseOf, isNameFreeFor, renameFixesOf } from '../ast/renames.mjs';

const UsingKinds = new Set(['await using', 'using']);

const AssignmentTargetTypes = new Set(['ArrayPattern', 'Identifier', 'ObjectPattern']);

const CapitalizedPattern = /^[A-Z]/;

const ModuleStatementTypes = new Set(['ExportNamedDeclaration', 'Program']);

const ResultRootTypes = new Set([
  'CallExpression',
  'ImportExpression',
  'NewExpression',
  'TaggedTemplateExpression',
]);

const isCallRoot = node =>
  node.type === 'CallExpression' ||
  (node.type === 'AwaitExpression' && withoutTypeWrappers(node.argument).type === 'CallExpression');

const isResultRoot = node =>
  node.type === 'AwaitExpression'
    ? isResultRoot(withoutTypeWrappers(node.argument))
    : ResultRootTypes.has(node.type);

const chainOf = (node, links = []) => {
  if (TypeWrapperTypes.has(node.type)) {
    return chainOf(node.expression, links);
  }
  if (node.type === 'MemberExpression') {
    return chainOf(node.object, [node, ...links]);
  }
  return { links, root: node };
};

const isTypeWrapped = node => {
  if (TypeWrapperTypes.has(node.type)) {
    return true;
  }
  if (node.type === 'MemberExpression') {
    return isTypeWrapped(node.object);
  }
  return node.type === 'AwaitExpression' && isTypeWrapped(node.argument);
};

const resultChainOf = node => {
  const chain = chainOf(node);
  if (chain.links.length > 0) {
    return isResultRoot(chain.root) ? chain : null;
  }
  return chain.root.type === 'AwaitExpression' ? resultChainOf(chain.root.argument) : null;
};

const isLiteralComputedLink = ({ computed, property }) => computed && property.type === 'Literal';

const decidableChainOf = node => {
  const chain = resultChainOf(node);
  return chain === null || isTypeWrapped(node) || chain.links.some(isLiteralComputedLink)
    ? null
    : chain;
};

const innerPatternsOf = pattern => {
  switch (pattern.type) {
    case 'ArrayPattern':
      return pattern.elements.filter(element => element !== null);
    case 'AssignmentPattern':
      return [pattern.left];
    case 'ObjectPattern':
      return pattern.properties.map(property =>
        property.type === 'RestElement' ? property.argument : property.value,
      );
    case 'RestElement':
      return [pattern.argument];
    default:
      return [];
  }
};

const carriesComputedKey = pattern =>
  (pattern.type === 'ObjectPattern' && pattern.properties.some(property => property.computed)) ||
  innerPatternsOf(pattern).some(carriesComputedKey);

const isLengthLink = ({ property }) => property.type === 'Identifier' && property.name === 'length';

const isAllowedLengthRead = ({ links, patterns, value }) =>
  isLengthLink(links.at(-1)) &&
  chainOf(value).root.type !== 'AwaitExpression' &&
  !links.some(link => link.computed) &&
  !patterns.some(carriesComputedKey);

const unbindableMessageIdOf = ({ links, pattern }) => {
  if (links.some(link => link.computed) || carriesComputedKey(pattern)) {
    return 'computedOffCall';
  }
  return isLengthLink(links.at(-1)) ? 'lengthOffCall' : null;
};

const boundMessageIdOf = value =>
  value.type === 'AwaitExpression' && value.argument.type === 'MemberExpression'
    ? 'awaitedMemberOffCall'
    : 'boundOffCall';

const fieldMessageIdOf = ({ chain, node }) => {
  if (chain.links.some(link => link.computed)) {
    return 'computedOffCall';
  }
  return node.static ? 'staticFieldOffCall' : 'fieldOffCall';
};

const isRenamedModuleConstant = ({ declarator: { id, parent }, links }) =>
  ModuleStatementTypes.has(parent.parent.type) &&
  id.type === 'Identifier' &&
  CapitalizedPattern.test(id.name) &&
  !links.some(link => link.computed) &&
  links.at(-1).property.name !== id.name;

const isWithin = ([start, end], [outerStart, outerEnd]) => start >= outerStart && end <= outerEnd;

const isAnnotated = binding => binding.typeAnnotation !== undefined;

const pendingCaseRenamesOf = ({ isExempt, scopeManager }) =>
  scopeManager.scopes.flatMap(scope =>
    scope.variables.flatMap(variable =>
      isRenameCandidate(variable) && !isExempt(variable)
        ? [{ name: camelCaseOf(variable.name), variable }]
        : [],
    ),
  );

/**
 * Defines the rule that reports a member read off the result of a call, a construction, a tagged
 * template or a dynamic import and bound to a name, and a member picked by a computed key, where
 * the binding should read the member through a pattern or a bound parent. A `length` read that
 * ends a chain off a result that is not awaited, picked by no computed key, is not reported, as in
 * `const openCount = orders.filter(isOpen).length;`, while a `length` read off an awaited call is.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoBoundMemberOffCallRule = {
  create: context => {
    const reactUse = reactUseOf(context);
    const boundChains = [];

    const isClaimed = ({ claims, name, variable }) =>
      claims.some(
        claim =>
          claim.variable !== variable &&
          claim.name === name &&
          areScopesNested(claim.variable.scope, variable.scope),
      );

    const isRenamable = (declarator, variable) =>
      variable.scope.type !== 'global' &&
      !(variable.scope.type === 'module' && camelCaseOf(variable.name) !== variable.name) &&
      variable.defs.length === 1 &&
      !reactUse.jsxElementNames.has(variable.name) &&
      variable.references.every(
        ({ identifier }) =>
          identifier.parent.type !== 'ExportSpecifier' &&
          (identifier.range[0] === declarator.id.range[0] ||
            !isWithin(identifier.range, declarator.range)),
      );

    const losesComment = (declarator, keptNodes) => {
      const keptComments = new Set(
        keptNodes.flatMap(kept => context.sourceCode.getCommentsInside(kept)),
      );
      return context.sourceCode
        .getCommentsInside(declarator)
        .some(comment => !keptComments.has(comment));
    };

    const fixOf = ({ chain: { links, root }, claims, declarator }) => {
      const isPattern = declarator.id.type !== 'Identifier';
      if (
        declarator.parent.parent.type === 'ExportNamedDeclaration' ||
        links.some(link => link.property.type === 'PrivateIdentifier') ||
        losesComment(declarator, isPattern ? [root, declarator.id] : [root])
      ) {
        return null;
      }
      const keys = links.map(link => context.sourceCode.getText(link.property));
      const key = keys.at(-1);
      const {
        property: { name },
      } = links.at(-1);

      const replacementOf = (fixer, leaf) => {
        const nested = keys
          .slice(0, -1)
          .reduceRight((inner, outerKey) => `${outerKey}: { ${inner} }`, leaf);
        return fixer.replaceText(declarator, `{ ${nested} } = ${context.sourceCode.getText(root)}`);
      };

      if (isPattern) {
        return fixer =>
          replacementOf(fixer, `${key}: ${context.sourceCode.getText(declarator.id)}`);
      }
      if (declarator.id.name === name) {
        return fixer => replacementOf(fixer, key);
      }
      const [variable] = context.sourceCode.getDeclaredVariables(declarator);
      if (declarator.id.name.startsWith('_')) {
        return fixer => replacementOf(fixer, `${key}: ${declarator.id.name}`);
      }
      if (
        !isNameFreeFor(variable, name) ||
        !isRenamable(declarator, variable) ||
        isClaimed({ claims, name, variable })
      ) {
        return null;
      }
      claims.push({ name, variable });
      return fixer => [
        replacementOf(fixer, key),
        ...renameFixesOf({ fixer, name, variable }).filter(
          fix => !isWithin(fix.range, declarator.range),
        ),
      ];
    };

    const reportField = node => {
      const chain = node.value === null ? null : decidableChainOf(node.value);
      if (
        chain === null ||
        isAllowedLengthRead({ links: chain.links, patterns: [], value: node.value })
      ) {
        return;
      }
      context.report({ messageId: fieldMessageIdOf({ chain, node }), node });
    };
    return {
      AccessorProperty: reportField,
      AssignmentExpression: node => {
        if (node.operator !== '=' || !AssignmentTargetTypes.has(node.left.type)) {
          return;
        }
        const callChain = chainOf(node.right);
        if (callChain.links.length === 0 && isCallRoot(callChain.root)) {
          if (innerPatternsOf(node.left).some(carriesComputedKey)) {
            context.report({ messageId: 'computedOffCall', node });
          }
          return;
        }
        const chain = decidableChainOf(node.right);
        if (
          chain === null ||
          isAllowedLengthRead({ links: chain.links, patterns: [node.left], value: node.right })
        ) {
          return;
        }
        context.report({
          messageId:
            unbindableMessageIdOf({ links: chain.links, pattern: node.left }) ??
            boundMessageIdOf(node.right),
          node,
        });
      },
      ...reactUse.visitors,
      'Program:exit': () => {
        if (boundChains.length === 0) {
          return;
        }
        const claims = pendingCaseRenamesOf({
          isExempt: reactUse.isExempt,
          scopeManager: context.sourceCode.scopeManager,
        });
        for (const { chain, declarator } of boundChains) {
          context.report({
            fix: fixOf({ chain, claims, declarator }),
            messageId: 'boundOffCall',
            node: declarator,
          });
        }
      },
      PropertyDefinition: reportField,
      VariableDeclarator: node => {
        if (
          node.init === null ||
          (node.parent.type === 'VariableDeclaration' && UsingKinds.has(node.parent.kind))
        ) {
          return;
        }
        const chain = chainOf(node.init);
        if (chain.links.length === 0 && isCallRoot(chain.root)) {
          if (innerPatternsOf(node.id).some(carriesComputedKey)) {
            context.report({ messageId: 'computedOffCall', node });
          }
          return;
        }
        const read = decidableChainOf(node.init);
        if (
          read === null ||
          isAnnotated(node.id) ||
          isRenamedModuleConstant({ declarator: node, links: read.links }) ||
          isAllowedLengthRead({ links: read.links, patterns: [node.id], value: node.init })
        ) {
          return;
        }
        const messageId = unbindableMessageIdOf({ links: read.links, pattern: node.id });
        if (messageId === null && isCallRoot(chain.root)) {
          boundChains.push({ chain, declarator: node });
          return;
        }
        context.report({ messageId: messageId ?? boundMessageIdOf(node.init), node });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a member bound to a name to be destructured from the call.',
    },
    fixable: 'code',
    messages: {
      awaitedMemberOffCall:
        'Destructure the call result without an await, then await the member, as in ' +
        '`const { detail } = load(); await detail`. See ' +
        'docs/wiki/practices/code-quality/style/destructuring/destructuring-member-reads.md.',
      boundOffCall:
        'Destructure the member from the call, nesting the pattern where the member is nested, ' +
        'instead of chaining it off the call. See ' +
        'docs/wiki/practices/code-quality/style/destructuring/destructuring-member-reads.md.',
      computedOffCall:
        "Bind the computed key's parent with the pattern, and read the key off that binding. See " +
        'docs/wiki/practices/code-quality/style/destructuring/destructuring-member-reads.md.',
      fieldOffCall:
        'A class field takes no pattern, so destructure the call in the constructor and assign ' +
        'the field there. See ' +
        'docs/wiki/practices/code-quality/style/destructuring/destructuring-member-reads.md.',
      lengthOffCall:
        'Await the call into a name of its own, and read `length` off that name. See ' +
        'docs/wiki/practices/code-quality/style/destructuring/destructuring-member-reads.md.',
      staticFieldOffCall:
        'A static field takes no pattern, so destructure the call in a `static {}` block and ' +
        'assign the field there. See ' +
        'docs/wiki/practices/code-quality/style/destructuring/destructuring-member-reads.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
