import { chainRootNameOf } from '../../ast/member-chains.mjs';
import { neverDeclarationInitOf } from '../../ast/never-assertions.mjs';
import { exitsControlFlow, soleStatementOf } from '../../ast/statements.mjs';

import { FiniteSetTypes } from './finite-set-type.mjs';

const EqualityOperators = new Set(['===', '!==', '==', '!=']);

const MembershipMethods = new Set(['includes', 'has']);

const ElementPredicateMethods = new Set([
  'filter',
  'find',
  'findLast',
  'findIndex',
  'findLastIndex',
  'some',
  'every',
]);

const Remedy =
  'so a member added to it later is absorbed silently. Use a `Record<Union, T>` lookup ' +
  '(`as const satisfies Record<Union, T>`) for a value, or, for a branch, a switch that names ' +
  'every member where the value is used, never a function or a `Record<Union, boolean>` that ' +
  'only says which member it is. See ' +
  'docs/wiki/practices/code-quality/typescript/exhaustiveness.md.';

const chainHeadOf = node =>
  node.parent.type === 'IfStatement' && node.parent.alternate === node
    ? chainHeadOf(node.parent)
    : node;

const chainTailOf = node =>
  node.alternate?.type === 'IfStatement' ? chainTailOf(node.alternate) : node.alternate;

const assertNeverArgumentOf = node =>
  node?.type === 'CallExpression' &&
  node.callee.type === 'Identifier' &&
  node.callee.name === 'assertNever' &&
  node.arguments.length === 1
    ? node.arguments[0]
    : undefined;

const neverOperandOf = statement => {
  switch (statement.type) {
    case 'ExpressionStatement':
      return assertNeverArgumentOf(statement.expression);
    case 'ReturnStatement':
      return assertNeverArgumentOf(statement.argument);
    case 'VariableDeclaration':
      return neverDeclarationInitOf(statement);
    default:
      return undefined;
  }
};

const endsInAssertNever = (chain, types) => {
  const tail = chainTailOf(chainHeadOf(chain));
  if (tail === null) {
    return false;
  }
  const operand = neverOperandOf(soleStatementOf([tail]) ?? tail);
  return operand !== undefined && types.isNeverAt(operand);
};

const isGuardOperator = node =>
  (node.type === 'LogicalExpression' && node.operator === '||') ||
  (node.type === 'UnaryExpression' && node.operator === '!');

const guardedIfOf = node => {
  let current = node;
  while (isGuardOperator(current.parent)) {
    current = current.parent;
  }
  return current.parent.type === 'IfStatement' && current.parent.test === current
    ? current.parent
    : null;
};

const isExitingGuard = owner =>
  owner !== null && owner.alternate === null && exitsControlFlow(owner.consequent);

const statementListOf = statement => {
  switch (statement.parent.type) {
    case 'BlockStatement':
    case 'Program':
      return statement.parent.body;
    case 'SwitchCase':
      return statement.parent.consequent;
    default:
      return [];
  }
};

const laterStatementsOf = statement => {
  const statements = statementListOf(statement);
  return statements.slice(statements.indexOf(statement) + 1);
};

const isSingleMemberAnnotation = (node, types) => {
  switch (node.type) {
    case 'TSLiteralType':
    case 'TSNeverKeyword':
    case 'TSNullKeyword':
    case 'TSUndefinedKeyword':
      return true;
    case 'TSTypeQuery':
      return node.exprName.type === 'TSQualifiedName' && !types.isUnionAt(node);
    case 'TSTypeReference':
      return node.typeName.type === 'TSQualifiedName' && !types.isUnionAt(node);
    case 'TSUnionType':
      return node.types.every(member => isSingleMemberAnnotation(member, types));
    default:
      return false;
  }
};

const isNeverPinOf = (statement, operandText, types, sourceCode) => {
  const neverOperand = neverOperandOf(statement);
  return (
    neverOperand !== undefined &&
    sourceCode.getText(neverOperand) === operandText &&
    types.isNeverAt(neverOperand)
  );
};

const isNeverDefault = (switchCase, operandText, types, sourceCode) =>
  switchCase.test === null &&
  switchCase.consequent
    .flatMap(statement => (statement.type === 'BlockStatement' ? statement.body : [statement]))
    .some(statement => isNeverPinOf(statement, operandText, types, sourceCode));

const isPin = (statement, operand, types, sourceCode) => {
  const operandText = sourceCode.getText(operand);
  if (statement.type === 'SwitchStatement') {
    return (
      sourceCode.getText(statement.discriminant) === operandText &&
      statement.cases.some(switchCase => isNeverDefault(switchCase, operandText, types, sourceCode))
    );
  }
  if (
    statement.type === 'ExpressionStatement' &&
    statement.expression.type === 'TSSatisfiesExpression'
  ) {
    return (
      sourceCode.getText(statement.expression.expression) === operandText &&
      isSingleMemberAnnotation(statement.expression.typeAnnotation, types) &&
      types.isUnitSetAt(statement.expression.typeAnnotation)
    );
  }
  return isNeverPinOf(statement, operandText, types, sourceCode);
};

const isPinned = (guard, operand, types, sourceCode) =>
  laterStatementsOf(guard).some(statement => isPin(statement, operand, types, sourceCode));

const isGuardExempt = (owner, operand, types, sourceCode) =>
  owner !== null &&
  (endsInAssertNever(owner, types) ||
    (isExitingGuard(owner) && isPinned(owner, operand, types, sourceCode)));

const selectionReceiverOf = callback => {
  const call = callback.parent;
  return call.type === 'CallExpression' &&
    call.arguments[0] === callback &&
    call.callee.type === 'MemberExpression' &&
    !call.callee.computed &&
    call.callee.property.type === 'Identifier' &&
    ElementPredicateMethods.has(call.callee.property.name)
    ? call.callee.object
    : null;
};

const isWithin = (inner, outer) =>
  inner.range[0] >= outer.range[0] && inner.range[1] <= outer.range[1];

const readsElement = (sourceCode, callback, operand) => {
  const [element] = callback.params;
  if (element?.type === 'Identifier') {
    return chainRootNameOf(operand) === element.name;
  }
  return (
    element?.type === 'ObjectPattern' &&
    operand.type === 'Identifier' &&
    sourceCode
      .getDeclaredVariables(callback)
      .some(
        variable =>
          variable.name === operand.name &&
          variable.identifiers.some(identifier => isWithin(identifier, element)),
      )
  );
};

const isElementSelectionTest = (node, operand, types, sourceCode) => {
  const callback = node.parent;
  if (
    (node.operator !== '===' && node.operator !== '!==') ||
    callback.type !== 'ArrowFunctionExpression' ||
    callback.body !== node
  ) {
    return false;
  }
  const receiver = selectionReceiverOf(callback);
  return (
    receiver !== null &&
    types.isCollectionAt(receiver) &&
    readsElement(sourceCode, callback, operand)
  );
};

const StrictEqualityOperators = new Set(['===', '!==']);

const FunctionTypes = new Set([
  'ArrowFunctionExpression',
  'FunctionDeclaration',
  'FunctionExpression',
]);

const namedValueOf = parent => {
  switch (parent.type) {
    case 'MethodDefinition':
    case 'Property':
    case 'PropertyDefinition':
      return parent.value;
    case 'VariableDeclarator':
      return parent.init;
    default:
      return null;
  }
};

const isReassignable = parent =>
  parent.type === 'VariableDeclarator' && parent.parent.kind !== 'const';

const namesItsValue = (parent, child) => namedValueOf(parent) === child && !isReassignable(parent);

const isNamedFunction = owner =>
  owner.type === 'FunctionDeclaration' || namesItsValue(owner.parent, owner);

const functionReturning = node => {
  if (node.parent.type === 'ArrowFunctionExpression') {
    return node.parent;
  }
  const body = node.parent.parent;
  return node.parent.type === 'ReturnStatement' &&
    body.type === 'BlockStatement' &&
    body.body.length === 1 &&
    FunctionTypes.has(body.parent.type)
    ? body.parent
    : null;
};

const namesBoolean = node => {
  if (!StrictEqualityOperators.has(node.operator)) {
    return false;
  }
  if (namesItsValue(node.parent, node)) {
    return true;
  }
  const owner = functionReturning(node);
  return owner !== null && isNamedFunction(owner);
};

const CastTypes = new Set(['TSAsExpression', 'TSTypeAssertion']);

const isTypeofOperand = node => node.type === 'UnaryExpression' && node.operator === 'typeof';

const membershipReceiverOf = node =>
  node.callee.type === 'MemberExpression' &&
  !node.callee.computed &&
  node.callee.property.type === 'Identifier' &&
  MembershipMethods.has(node.callee.property.name) &&
  node.arguments.length > 0 &&
  node.arguments[0].type !== 'SpreadElement'
    ? node.callee.object
    : null;

const isWrittenArrayLiteral = node =>
  node?.type === 'ArrayExpression' &&
  node.elements.length > 0 &&
  node.elements.every(element => element?.type !== 'SpreadElement');

const isFixedMemberListLiteral = node =>
  isWrittenArrayLiteral(node) ||
  (node.type === 'NewExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'Set' &&
    isWrittenArrayLiteral(node.arguments[0]));

const InitializerWrapperTypes = new Set([
  'TSAsExpression',
  'TSNonNullExpression',
  'TSSatisfiesExpression',
]);

const unwrapInitializer = node =>
  InitializerWrapperTypes.has(node.type) ? unwrapInitializer(node.expression) : node;

const constInitializerOf = (receiver, scope) => {
  const definition = scope.references.find(reference => reference.identifier === receiver)?.resolved
    ?.defs[0];
  return definition?.type === 'Variable' &&
    definition.parent.kind === 'const' &&
    definition.node.id.type === 'Identifier' &&
    definition.node.init !== null
    ? unwrapInitializer(definition.node.init)
    : null;
};

const isNamedFixedMemberList = (receiver, scope) => {
  if (receiver.type !== 'Identifier') {
    return false;
  }
  const initializer = constInitializerOf(receiver, scope);
  return initializer !== null && isFixedMemberListLiteral(initializer);
};

const isFixedMemberList = (receiver, types, scope) =>
  isFixedMemberListLiteral(receiver) ||
  isNamedFixedMemberList(receiver, scope) ||
  types.isTupleAt(receiver);

/**
 * Defines the `larder/no-finite-set-branching` rule, which reports a comparison, or a `.includes`
 * or `.has` membership test on a fixed member list, that chooses on a value from a finite set. A
 * fixed member list is an array literal, a `new Set` over one, a `const` bound to either, or a
 * value typed as a fixed-length tuple. A list whose members are not written in the source, as one
 * built from received values is, stays allowed for a membership test. A
 * comparison against one member of the set counts, and so does one against `null` or `undefined`
 * where the other side's set has exactly one literal member.
 *
 * The rule leaves out a comparison in an if/else-if chain ending in an `assertNever` call or a
 * `never`-typed `const`, and one that tests a guard clause where a later statement in the same
 * statement list pins the compared operand. A guard clause with no such pin is reported under a
 * message of its own. A later statement pins the operand in one of three forms:
 *
 * 1. **A `satisfies` statement** over the operand, only where every constituent of its annotation
 *    names a single member: a literal type, `null`, `undefined`, `never`, an enum or frozen-object
 *    member, or `typeof X.Member`. A `satisfies` over the whole set is not a pin.
 * 2. **A never pin**: an `assertNever` call on the operand, or a `never`-typed `const` over it.
 * 3. **A `switch` over the operand**, only where its `default` holds a never pin over the same
 *    operand.
 *
 * The rule also leaves out a `===` or `!==` comparison that is the whole expression body of the
 * arrow callback passed first to `.filter`, `.find`, `.findLast`, `.findIndex`, `.findLastIndex`,
 * `.some` or `.every` on a collection, where the compared operand is read off the callback's own
 * first parameter, as a member of it or as a name its object pattern declares. Nor does it report
 * a strict `===` or `!==` comparison against exactly one member that names a boolean: a `const`
 * initializer, an object-literal or class-field value, or the whole body of a named function,
 * method or getter.
 *
 * A callback that tests elements by one named member, whether to keep them, skip them, or ask if
 * some or every element is that member, is selecting rather than dispatching, so a member added
 * later is not silently absorbed into a catch-all. A boolean named for one member likewise names
 * that member and asks nothing about the others, so a member added later is not absorbed into an
 * answer meant for another one.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoFiniteSetBranchingRule = {
  create: context => {
    const types = FiniteSetTypes.of(context);
    if (!types) {
      return {};
    }

    const drivesChoice = operand =>
      !isTypeofOperand(operand) &&
      types.isFiniteSet(operand) &&
      !types.isDiscriminantProperty(operand);

    const namesMember = (member, operand) =>
      types.isUnitMemberReference(member) ||
      (types.isNullishReference(member) && types.hasSoleLiteralMember(operand));

    const finiteOperandOf = node => {
      if (namesMember(node.right, node.left) && drivesChoice(node.left)) {
        return node.left;
      }
      if (namesMember(node.left, node.right) && drivesChoice(node.right)) {
        return node.right;
      }
      return null;
    };
    return {
      BinaryExpression: node => {
        if (!EqualityOperators.has(node.operator) || namesBoolean(node)) {
          return;
        }
        const operand = finiteOperandOf(node);
        if (operand === null) {
          return;
        }
        const owner = guardedIfOf(node);
        if (
          isGuardExempt(owner, operand, types, context.sourceCode) ||
          isElementSelectionTest(node, operand, types, context.sourceCode)
        ) {
          return;
        }
        context.report({ messageId: isExitingGuard(owner) ? 'guard' : 'comparison', node });
      },
      CallExpression: node => {
        const receiver = membershipReceiverOf(node);
        if (
          receiver !== null &&
          isFixedMemberList(receiver, types, context.sourceCode.getScope(node)) &&
          !CastTypes.has(node.arguments[0].type) &&
          drivesChoice(node.arguments[0])
        ) {
          context.report({ messageId: 'membership', node });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        'Forbid choosing on a value from a finite set by comparison or membership test instead ' +
        'of a record lookup or a switch.',
      requiresTypeChecking: true,
    },
    messages: {
      comparison: `A value from a finite set is dispatched by comparison, ${Remedy}`,
      guard:
        'A guard clause over a finite set exits for the member it names and leaves the rest ' +
        'unpinned, so a member added later joins the rest silently. After the guard, pin what is ' +
        'left with `value satisfies <the remaining members>`, an `assertNever` call or a ' +
        '`switch` over the value. See ' +
        'docs/wiki/practices/code-quality/typescript/exhaustiveness.md.',
      membership: `A value from a finite set is dispatched by a membership test, ${Remedy}`,
    },
    schema: [],
    type: 'problem',
  },
};
