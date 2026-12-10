import { basename } from 'node:path';

export const IndexModuleFile = /^index\.[cm]?tsx?$/;

/**
 * Defines the esquery selector matching a top-level statement of an index module that is not a
 * re-export: anything but an `export … from`, an `export * from` and the empty `export {}` that
 * marks a file as a module.
 */
export const NonReExportSelector =
  'Program > :not(ExportNamedDeclaration[source], ExportAllDeclaration, ' +
  'ExportNamedDeclaration[declaration=null][specifiers.length=0])';

/**
 * Defines the rule 'larder/barrel-exports-only': an index module re-exports the files beside it
 * and holds nothing of its own, and a subject with nothing to re-export is a file named for itself.
 *
 * A declaration in an index is found only by opening the folder's surface, and a module whose
 * surface and implementation are one file cannot say what it keeps internal. The rule reads the
 * file name rather than being scoped by a glob, so it is assigned once in the shared base; an entry
 * point whose `index` name a framework fixes turns it off for that one file.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const BarrelExportsOnlyRule = {
  create: context =>
    IndexModuleFile.test(basename(context.filename))
      ? {
          [NonReExportSelector]: node => {
            context.report({ messageId: 'notReExport', node });
          },
        }
      : {},
  meta: {
    docs: {
      description:
        'Require an index module to hold re-exports of the files beside it and nothing else.',
    },
    messages: {
      notReExport:
        'An index module only re-exports the files beside it: move this into a file of its own ' +
        'and re-export it, or name the module for its subject instead of index — see ' +
        'docs/wiki/practices/code-quality/code-organization/modularization.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
