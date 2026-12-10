import { basename, extname } from 'node:path';

const HookName = /^use[A-Z]/;

const isHookName = name => typeof name === 'string' && HookName.test(name);

const exportedNameOf = specifier => specifier.exported.name ?? specifier.exported.value;

const isIndexFile = filename => basename(filename, extname(filename)) === 'index';

const reexportsFromModule = specifier => Boolean(specifier.parent.source);

const hooksDeclaredBy = ({ declaration }) => {
  if (declaration?.type === 'VariableDeclaration') {
    return declaration.declarations
      .filter(declarator => declarator.id.type === 'Identifier' && isHookName(declarator.id.name))
      .map(declarator => ({ name: declarator.id.name, node: declarator }));
  }
  if (declaration?.type === 'FunctionDeclaration' && isHookName(declaration.id?.name)) {
    return [{ name: declaration.id.name, node: declaration.id }];
  }
  return [];
};

/**
 * Defines the rule that reports every hook a file exports past its first, leaving out what a file
 * named `index` re-exports from another module.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const OneHookPerFileRule = {
  create: context => {
    const isIndex = isIndexFile(context.filename);
    let count = 0;

    const countHook = (node, name) => {
      count += 1;
      if (count > 1) {
        context.report({ data: { name }, messageId: 'multipleHooks', node });
      }
    };
    return {
      "ExportNamedDeclaration[exportKind!='type']": node => {
        for (const hook of hooksDeclaredBy(node)) {
          countHook(hook.node, hook.name);
        }
      },
      "ExportNamedDeclaration[exportKind!='type'] > ExportSpecifier[exportKind!='type']": node => {
        const name = exportedNameOf(node);
        if (isHookName(name) && !(isIndex && reexportsFromModule(node))) {
          countHook(node, name);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Forbid a file from exporting more than one hook.',
    },
    messages: {
      multipleHooks:
        'A file exports at most one hook, so move `{{name}}` to a file of its own. Group related ' +
        'hooks in a folder with one file per hook. See ' +
        'docs/wiki/practices/code-quality/code-organization/hooks/hook-files.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
