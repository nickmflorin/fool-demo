import { packageImportSelectorOf } from '../ast/package-import-selector.mjs';

const IntlayerSpecifier = '/^((react-)?intlayer(\\/.*)?|@intlayer\\/.*)$/';

const IntlayerImportSelector = packageImportSelectorOf(IntlayerSpecifier);

/**
 * Defines the rule that reports an import of the localization library.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoIntlayerDependencyRule = {
  create: context => ({
    [IntlayerImportSelector]: node => {
      context.report({ messageId: 'intlayerImport', node });
    },
  }),
  meta: {
    docs: {
      description:
        'Forbid importing the localization library in a workspace that stays free of it.',
    },
    messages: {
      intlayerImport:
        'This workspace cannot depend on the localization library, so it cannot import it. Read ' +
        'the copy in the consuming frontend, or in a UI package that depends on it, and pass the ' +
        'copy and the locale in as props.',
    },
    schema: [],
    type: 'problem',
  },
};
