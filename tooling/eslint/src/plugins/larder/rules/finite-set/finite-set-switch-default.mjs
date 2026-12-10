import { neverDeclarationInitOf } from '../../ast/never-assertions.mjs';
import { soleStatementOf } from '../../ast/statements.mjs';

import { FiniteSetTypes } from './finite-set-type.mjs';

const Guidance =
  'A `default` over a finite set only proves exhaustiveness. See ' +
  'docs/wiki/practices/code-quality/typescript/exhaustiveness.md.';

const assertedCallOf = statement => {
  if (statement.type === 'ReturnStatement') {
    return statement.argument;
  }
  if (statement.type === 'ExpressionStatement') {
    return statement.expression;
  }
  return undefined;
};

/**
 * Defines the `larder/finite-set-switch-default` rule, which reports a `default` over a finite
 * set unless it only proves that the discriminant, or an object the discriminant is read through,
 * is `never`.
 *
 * The object counts because TypeScript narrows it to `never` once every case is handled, and a
 * property read on `never` does not compile, so asserting the object is then the only assertion
 * that compiles.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const FiniteSetSwitchDefaultRule = {
  create: context => {
    const types = FiniteSetTypes.of(context);
    if (!types) {
      return {};
    }
    const { sourceCode } = context;

    const chainOf = node =>
      node.type === 'MemberExpression' ? [node, ...chainOf(node.object)] : [node];

    const isOnChain = (operand, discriminant) =>
      chainOf(discriminant).some(link => sourceCode.getText(link) === sourceCode.getText(operand));

    const isNeverCallOf = (call, discriminant) =>
      call?.type === 'CallExpression' &&
      call.arguments.length === 1 &&
      call.arguments[0].type !== 'SpreadElement' &&
      isOnChain(call.arguments[0], discriminant) &&
      types.isNeverAt(call);

    const assertedOperandOf = (statement, discriminant) => {
      const call = assertedCallOf(statement);
      if (isNeverCallOf(call, discriminant)) {
        return call.arguments[0];
      }
      const init = neverDeclarationInitOf(statement);
      const matches = init && isOnChain(init, discriminant);
      return matches ? init : undefined;
    };
    return {
      SwitchStatement: node => {
        const defaultCase = node.cases.find(switchCase => switchCase.test === null);
        if (!defaultCase || !types.isFiniteSet(node.discriminant)) {
          return;
        }
        const statement = soleStatementOf(defaultCase.consequent);
        const operand = statement && assertedOperandOf(statement, node.discriminant);
        if (!operand) {
          context.report({ messageId: 'defaultNotNever', node: defaultCase });
        } else if (!types.isNeverAt(operand)) {
          context.report({ messageId: 'missingCase', node: defaultCase });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        'Require a `default` over a finite set to do nothing but assert the discriminant is ' +
        '`never`.',
      requiresTypeChecking: true,
    },
    messages: {
      defaultNotNever: `This \`default\` does something other than assert \`never\`. ${Guidance}`,
      missingCase:
        'This `default` asserts `never`, but the discriminant is not `never` here, so a member ' +
        `has no case. ${Guidance}`,
    },
    schema: [],
    type: 'problem',
  },
};
