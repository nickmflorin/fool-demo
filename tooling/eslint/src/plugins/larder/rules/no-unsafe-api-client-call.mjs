const UnsafeMethodName = '/^__unsafe(Query|Mutate)__$/';

const CalledMember = 'CallExpression > MemberExpression.callee';

const UnsafeApiClientCallSelector = [
  `${CalledMember}[computed=false] > Identifier.property[name=${UnsafeMethodName}]`,
  `${CalledMember}[computed=true] > Literal.property[value=${UnsafeMethodName}]`,
].join(', ');

/**
 * Defines the lint rule that reports a call to the API client's `__unsafeQuery__` or
 * `__unsafeMutate__` method.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoUnsafeApiClientCallRule = {
  create: context => ({
    [UnsafeApiClientCallSelector]: node => {
      context.report({ messageId: 'unsafeApiClientCall', node: node.parent });
    },
  }),
  meta: {
    docs: {
      description: "Forbid calling the API client's __unsafeQuery__ and __unsafeMutate__ methods.",
    },
    messages: {
      unsafeApiClientCall:
        "The API client's __unsafeQuery__ and __unsafeMutate__ type their payload by a claim " +
        'nothing checks. Call the root field through its client method, or pass a typed ' +
        "graphql() document from '@larder/api-contract/graphql' to query or mutate.",
    },
    schema: [],
    type: 'problem',
  },
};
