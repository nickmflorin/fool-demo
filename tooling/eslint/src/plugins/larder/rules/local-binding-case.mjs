import { CamelCasePattern, isRenameCandidate, reactUseOf } from '../ast/local-bindings.mjs';
import { areScopesNested } from '../ast/react.mjs';
import { camelCaseOf, isNameFreeFor, renameFixesOf } from '../ast/renames.mjs';

const isAmbient = variable =>
  variable.defs.some(
    definition => definition.node.declare === true || definition.parent?.declare === true,
  );

const isContested = (variable, namesakes) =>
  namesakes.some(
    other => other.variable !== variable && areScopesNested(other.variable.scope, variable.scope),
  );

/**
 * Defines the rule that requires a binding declared inside a function or a block to be camelCase,
 * reporting it only where the camelCase form differs from its name, and renaming it where that form
 * is free.
 *
 * A function that renders JSX or calls a hook is exempt under any name outside camelCase, because
 * eslint-plugin-react-hooks recognizes a component by its PascalCase name. A PascalCase local the
 * file uses as a component or a class is exempt as well.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const LocalBindingCaseRule = {
  create: context => {
    const reactUse = reactUseOf(context);

    const reportBinding = ({ suggested, variable }, namesakes) => {
      context.report({
        data: { name: variable.name, suggested },
        fix:
          CamelCasePattern.test(suggested) &&
          !isAmbient(variable) &&
          !isContested(variable, namesakes) &&
          isNameFreeFor(variable, suggested)
            ? fixer => renameFixesOf({ fixer, name: suggested, variable })
            : null,
        messageId: 'localCase',
        node: variable.defs[0].name,
      });
    };
    return {
      ...reactUse.visitors,
      'Program:exit': () => {
        const bindingsBySuggestion = Map.groupBy(
          context.sourceCode.scopeManager.scopes.flatMap(scope =>
            scope.variables.flatMap(variable =>
              isRenameCandidate(variable) && !reactUse.isExempt(variable)
                ? [{ suggested: camelCaseOf(variable.name), variable }]
                : [],
            ),
          ),
          binding => binding.suggested,
        );
        for (const namesakes of bindingsBySuggestion.values()) {
          for (const binding of namesakes) {
            reportBinding(binding, namesakes);
          }
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a binding declared inside a function or a block to be camelCase.',
    },
    fixable: 'code',
    messages: {
      localCase:
        'Name the local `{{name}}` in camelCase, as `{{suggested}}`. See ' +
        'docs/wiki/practices/code-quality/style/variable-naming.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
