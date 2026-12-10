/**
 * Defines the rule that reports, as one written by hand, every enum declaration whose name its
 * `allowed` option does not list.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoHandWrittenContractEnumRule = {
  create: context => {
    const { allowed = [] } = context.options.at(0) ?? {};
    return {
      TSEnumDeclaration: node => {
        if (!allowed.includes(node.id.name)) {
          context.report({ messageId: 'handWrittenEnum', node });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Forbid declaring an enum by hand in the contract package.',
    },
    messages: {
      handWrittenEnum:
        'An enum a consumer reads is declared in the api and generated into ' +
        '`@larder/api-contract/enums`, so it is not declared by hand here. See ' +
        'docs/wiki/practices/architecture/data-exchange/generated-enums.md.',
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          allowed: { items: { type: 'string' }, type: 'array', uniqueItems: true },
        },
        type: 'object',
      },
    ],
    type: 'problem',
  },
};
