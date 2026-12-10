/**
 * Defines the esquery selector matching a read of the process environment: a member access, a
 * computed access, and either through `globalThis`.
 */
export const ProcessEnvAccessSelector =
  "MemberExpression:matches([computed=false][property.name='env'], " +
  "[computed=true][property.value='env'])" +
  ":matches([object.type='Identifier'][object.name='process'], " +
  "[object.type='MemberExpression'][object.property.name='process'])";

export const ProcessEnvDestructureSelector =
  "VariableDeclarator[init.type='Identifier'][init.name='process'] > ObjectPattern > " +
  "Property[key.name='env']";

/**
 * Defines the esquery selector matching `env` imported by name from the `process` module, under
 * either of its specifiers and whatever local name it is bound to.
 */
export const ProcessEnvImportSelector =
  'ImportDeclaration[source.value=/^(node:)?process$/] > ' + "ImportSpecifier[imported.name='env']";

/**
 * Defines the one variable the rule admits a direct read of.
 *
 * Every bundler the repository builds with replaces `process.env.NODE_ENV` with a literal at build
 * time, and libraries key their development-only behavior on it, so it names the build's mode
 * rather than configuration a deployment supplies, and no environment declaration can stand in for
 * it.
 */
const BuildModeVariable = 'NODE_ENV';

/**
 * @param {import('estree').MemberExpression & import('eslint').Rule.NodeParentExtension} node
 *   The `process.env` expression.
 *
 * @returns {boolean} Whether the read is of the build mode alone.
 */
const readsBuildMode = node => {
  const { parent } = node;
  if (parent.type !== 'MemberExpression' || parent.object !== node) {
    return false;
  }
  const { property } = parent;
  return parent.computed
    ? property.type === 'Literal' && property.value === BuildModeVariable
    : property.type === 'Identifier' && property.name === BuildModeVariable;
};

/**
 * Defines the rule 'larder/no-process-env': production code reads the environment through the
 * declaration `createEnvironment` returns, and `process.env` is read only in the one module that
 * hands it to that declaration, apart from a member read of the build mode.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoProcessEnvRule = {
  create: context => {
    const report = node => {
      context.report({ messageId: 'processEnv', node });
    };
    return {
      [ProcessEnvAccessSelector]: node => {
        if (!readsBuildMode(node)) {
          report(node);
        }
      },
      [ProcessEnvDestructureSelector]: report,
      [ProcessEnvImportSelector]: report,
    };
  },
  meta: {
    docs: {
      description: 'Require the environment to be read through its declaration, not process.env.',
    },
    messages: {
      processEnv:
        'Read the environment through the declaration createEnvironment returns, never through ' +
        'process.env — see docs/wiki/practices/code-quality/environment-variables.md.',
    },
    schema: [],
    type: 'problem',
  },
};
