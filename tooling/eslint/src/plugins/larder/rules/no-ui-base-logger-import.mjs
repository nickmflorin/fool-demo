import { dirname } from 'node:path';

import { importerOf } from './import-boundaries/workspaces.mjs';

const LoggerSpecifier = '/^@\\/logger(\\/.*)?$/';

const LoggerOwner = '@ui/base';

const LoggerConsumerSubtypes = new Set(['frontend', 'ui']);

/**
 * Defines the esquery selector matching every way a module names `@/logger` or any subpath of it:
 * an import, a re-export, a dynamic import, an `import()` type, an `import x = require()` and a
 * `require()` call.
 */
export const UiBaseLoggerImportSelector = [
  ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ' +
    `ImportExpression)[source.value=${LoggerSpecifier}]`,
  `TSImportType[argument.literal.value=${LoggerSpecifier}]`,
  `TSImportType[source.literal.value=${LoggerSpecifier}]`,
  `TSExternalModuleReference > Literal[value=${LoggerSpecifier}]`,
  "CallExpression[callee.type='Identifier'][callee.name='require'] > " +
    `Literal.arguments[value=${LoggerSpecifier}]`,
].join(', ');

/**
 * Defines the rule 'larder/no-ui-base-logger-import': a module in a frontend, or in a UI package
 * other than the shared UI package itself, never imports the shared UI package's internal logger.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoUiBaseLoggerImportRule = {
  create: context => {
    const importer = importerOf(dirname(context.physicalFilename));
    if (
      importer === null ||
      importer.workspace.name === LoggerOwner ||
      importer.workspace.subtype === null ||
      !LoggerConsumerSubtypes.has(importer.workspace.subtype)
    ) {
      return {};
    }
    return {
      [UiBaseLoggerImportSelector]: node => {
        context.report({ messageId: 'uiBaseLoggerImport', node });
      },
    };
  },
  meta: {
    docs: {
      description: "Forbid importing the shared UI package's internal logger through the @/ alias.",
    },
    messages: {
      uiBaseLoggerImport:
        "The shared UI package's logger is internal to it, so a frontend never imports it. Log " +
        "through the application's own logger, or through useLogger from " +
        "'@ui/base/components/logging' in a UI package.",
    },
    schema: [],
    type: 'problem',
  },
};
