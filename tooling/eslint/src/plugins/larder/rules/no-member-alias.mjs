import { chainRootNameOf } from '../ast/member-chains.mjs';
import { someScopeAbove } from '../ast/scopes.mjs';

const LongChainSegments = 3;

const MaxLabelledReads = 2;

const MutatingMethods = new Set([
  'assign',
  'defineProperties',
  'defineProperty',
  'setPrototypeOf',
  'spyOn',
]);

const isPlainChain = node => {
  if (node.type === 'Identifier' || node.type === 'ThisExpression') {
    return true;
  }
  return (
    node.type === 'MemberExpression' &&
    !node.computed &&
    !node.optional &&
    isPlainChain(node.object)
  );
};

const segmentsOf = node => (node.type === 'MemberExpression' ? 1 + segmentsOf(node.object) : 1);

const isLoopHead = declaration => {
  const { parent } = declaration;
  return parent.type === 'ForStatement' && parent.init === declaration;
};

const isModuleLevel = variable =>
  variable.scope.variableScope.type === 'module' || variable.scope.variableScope.type === 'global';

const readsOf = variable => variable.references.filter(ref => !ref.init && ref.isRead());

const isExportedLater = variable =>
  variable.references.some(
    ref =>
      ref.identifier.parent.type === 'ExportSpecifier' ||
      ref.identifier.parent.type === 'ExportDefaultDeclaration',
  );

const isDeclaredInFile = (scope, name) =>
  someScopeAbove(scope, candidate => {
    const found = candidate.set.get(name);
    return found !== undefined && found.defs.length > 0;
  });

const isAmbientRoot = (variable, init) => {
  const name = chainRootNameOf(init);
  return name !== null && !isDeclaredInFile(variable.scope, name);
};

const isReportable = (declarator, variable) => {
  const reads = readsOf(variable);
  if (reads.length === 0 || !isModuleLevel(variable) || isExportedLater(variable)) {
    return false;
  }
  if (declarator.init.property.name === 'default' || isAmbientRoot(variable, declarator.init)) {
    return false;
  }
  return !(segmentsOf(declarator.init) >= LongChainSegments && reads.length > MaxLabelledReads);
};

const targetRootsOf = target => {
  const name = chainRootNameOf(target);
  return name === null ? [] : [name];
};

const callRootsOf = call => {
  const { callee } = call;
  if (callee.type !== 'MemberExpression' || callee.computed) {
    return [];
  }
  if (callee.property.type !== 'Identifier') {
    return [];
  }
  const method = callee.property.name;
  const receiverRoots = targetRootsOf(callee.object);
  if (method === 'stubGlobal') {
    return [...receiverRoots, 'globalThis', 'window'];
  }
  if (method === 'stubEnv') {
    return [...receiverRoots, 'process'];
  }
  if (!MutatingMethods.has(method) || call.arguments.length === 0) {
    return receiverRoots;
  }
  return [...receiverRoots, ...targetRootsOf(call.arguments[0])];
};

const isCandidate = declarator => {
  const declaration = declarator.parent;
  return (
    declaration.kind === 'const' &&
    declarator.id.type === 'Identifier' &&
    declarator.init !== null &&
    declarator.init.type === 'MemberExpression' &&
    isPlainChain(declarator.init) &&
    !isLoopHead(declaration) &&
    declaration.parent.type !== 'ExportNamedDeclaration'
  );
};

/**
 * Defines the rule that reports a module-scope `const` that only renames a member-access chain.
 *
 * The rule leaves out six cases:
 *
 * 1. A const exported in its own declaration.
 * 2. An alias exported later by an export specifier or `export default`.
 * 3. A chain of three or more segments read more than twice.
 * 4. A chain whose last property is `default`.
 * 5. A chain rooted in an unresolved global such as `window` or `process`, whose members a test
 *    can overwrite, so the alias is a snapshot.
 * 6. A chain whose root object the file can change elsewhere, by an assignment, `delete`,
 *    `Object.defineProperty`, `Object.assign`, a spy or a call of any method on the root, so the
 *    alias is a snapshot taken before the change.
 *
 * A chain's root is found through optional chaining, non-null and type assertions, and `typeof`, so
 * a change written through one of them counts as a change to the root.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoMemberAliasRule = {
  create: context => {
    const candidates = [];
    const mutatedRoots = new Set();

    const noteMutation = roots => {
      for (const name of roots) {
        mutatedRoots.add(name);
      }
    };
    return {
      AssignmentExpression: node => noteMutation(targetRootsOf(node.left)),
      CallExpression: node => noteMutation(callRootsOf(node)),
      'Program:exit': () => {
        for (const declarator of candidates) {
          if (mutatedRoots.has(chainRootNameOf(declarator.init))) {
            continue;
          }
          context.report({
            data: {
              name: declarator.id.name,
              source: context.sourceCode.getText(declarator.init),
            },
            messageId: 'memberAlias',
            node: declarator,
          });
        }
      },
      UnaryExpression: node => {
        if (node.operator === 'delete') {
          noteMutation(targetRootsOf(node.argument));
        }
      },
      UpdateExpression: node => noteMutation(targetRootsOf(node.argument)),
      VariableDeclarator: declarator => {
        if (!isCandidate(declarator)) {
          return;
        }
        const [variable] = context.sourceCode.getDeclaredVariables(declarator);
        if (variable !== undefined && isReportable(declarator, variable)) {
          candidates.push(declarator);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Forbid a local binding that only renames a member-access chain.',
    },
    messages: {
      memberAlias:
        'Read `{{source}}` where it is used instead of binding it to `{{name}}`: a binding that ' +
        'only renames a member the scope can already reach adds a second name for one value. See ' +
        'docs/wiki/practices/code-quality/variable-economy.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
