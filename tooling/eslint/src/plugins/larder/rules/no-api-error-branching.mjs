const HasReasonCallSelector = "CallExpression[callee.property.name='hasReason']";

const HasCodeCallSelector = "CallExpression[callee.property.name='hasCode']";

const ReasonsReadSelector =
  "MemberExpression[property.name='reasons'][object.name=/^(error|refusal)$/], " +
  "MemberExpression[property.name='reasons'][object.property.name='error']";

const ErrorCodesReadSelector =
  "MemberExpression[property.name='errorCodes'], " +
  "ObjectPattern > Property[key.name='errorCodes']";

/**
 * Defines the rule that reports branching on an API error's codes or reasons, through a call to
 * `hasCode` or `hasReason` or a read of `reasons` or `errorCodes`, where a failure is to be read
 * from the result's refusal.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoApiErrorBranchingRule = {
  create: context => {
    const reportOf = subject => node => {
      context.report({ data: { subject }, messageId: 'branching', node });
    };
    return {
      [ErrorCodesReadSelector]: reportOf('errorCodes'),
      [HasCodeCallSelector]: reportOf('error.hasCode'),
      [HasReasonCallSelector]: reportOf('error.hasReason'),
      [ReasonsReadSelector]: reportOf('error.reasons'),
    };
  },
  meta: {
    docs: {
      description: "Require a failure to be read from the result's refusal, not its error codes.",
    },
    messages: {
      branching:
        "Read a failure the app decides on from the result's `refusal`, never from " +
        '`{{subject}}`. See ' +
        'docs/wiki/practices/architecture/data-exchange/refusals-and-standard-errors.md.',
    },
    schema: [],
    type: 'problem',
  },
};
