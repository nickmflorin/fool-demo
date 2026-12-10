const Assertion = ':matches(TSAsExpression, TSTypeAssertion)';

const UnknownType = "[typeAnnotation.type='TSUnknownKeyword']";

const UnknownAssertion = `${Assertion}${UnknownType}`;

const KnownTypeAssertion = `${Assertion}:not(${UnknownType})`;

const ChainedAssertion = `${KnownTypeAssertion}:has(> ${KnownTypeAssertion})`;

/**
 * Builds a rule that reports every assertion to `unknown`, and every assertion whose operand is an
 * assertion to a known type, so each chain is reported once.
 *
 * @param {{ description: string, message: string }} options
 *
 * @returns {import('eslint').Rule.RuleModule}
 */
export const unknownDowncastingRule = ({ description, message }) => ({
  create: context => {
    const report = node => {
      context.report({ messageId: 'unknownDowncast', node });
    };
    return { [ChainedAssertion]: report, [UnknownAssertion]: report };
  },
  meta: {
    docs: { description },
    messages: { unknownDowncast: message },
    schema: [],
    type: 'problem',
  },
});
