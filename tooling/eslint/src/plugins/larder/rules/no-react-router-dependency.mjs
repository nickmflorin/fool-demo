import { packageImportSelectorOf } from '../ast/package-import-selector.mjs';

const RouterSpecifier = '/^react-router(\\/.*)?$/';

/**
 * Defines the esquery selector matching every way a module names `react-router` or any subpath of
 * it: an import, a re-export, a dynamic import, an `import()` type, an `import x = require()` and a
 * `require()` call.
 */
export const ReactRouterImportSelector = packageImportSelectorOf(RouterSpecifier);

/**
 * Defines the rule 'larder/no-react-router-dependency': a module in a workspace that cannot depend
 * on `react-router` never imports it.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoReactRouterDependencyRule = {
  create: context => ({
    [ReactRouterImportSelector]: node => {
      context.report({ messageId: 'routerImport', node });
    },
  }),
  meta: {
    docs: {
      description: 'Forbid importing react-router in a workspace that cannot depend on it.',
    },
    messages: {
      routerImport:
        'This workspace cannot depend on react-router, so it cannot import it. Read the router ' +
        'in the consuming frontend, or in a UI package that depends on it, and pass what it read ' +
        'in as props.',
    },
    schema: [],
    type: 'problem',
  },
};
