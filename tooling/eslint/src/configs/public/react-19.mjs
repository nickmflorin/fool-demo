import { reactCatalogVersion } from '../../support/rules/react-versions.mjs';
import { constructRestrictedSyntaxRule } from '../../support/rules/restricted-syntax.mjs';
import react from '../base/react.mjs';

/**
 * Defines the React version both plugins lint against: the default catalog's react series, derived
 * from '.yarnrc.yml' so a catalog bump moves the settings with it.
 *
 * The version is pinned rather than 'detect' because the legacy plugin's detection path calls
 * 'context.getFilename()', which ESLint 10 removed, so 'detect' throws on the first component rule
 * to load rather than degrading.
 */
const ReactVersion = reactCatalogVersion();

/**
 * Defines the message reported when a context is rendered through its deprecated
 * '<Context.Provider>' form rather than directly as '<Context>'.
 *
 * This backstops '@eslint-react/no-context-provider', which is a naming heuristic: it fires only
 * when the identifier the '.Provider' is accessed on ends in the literal string 'Context'. A
 * context stored under any other name slips past that rule entirely, so the syntactic ban catches
 * every '<X.Provider>' regardless of how the underlying context is named.
 */
const NoContextProviderMessage =
  'In React 19 a context is rendered directly as <Context>; use that instead of the deprecated ' +
  '<Context.Provider> form. This is banned syntactically because ' +
  '@eslint-react/no-context-provider only catches it when the identifier ends in "Context".';

/**
 * Defines the React 19 overlay: the version-neutral React module, the version settings, and the
 * migration rules that only make sense once a workspace is on 19.
 *
 * The whole difference between the two majors is expressed here, and it is deliberately small:
 * three deprecations and the syntactic backstop for one of them. Everything else about linting
 * React is version-neutral and lives in the shared module, so this file should stay thin.
 *
 * Every one of these rules is actively wrong on React 18, where '<Context.Provider>', 'forwardRef'
 * and 'useContext' are the correct and only forms. That is the reason the split exists rather than
 * a single React module with the migration rules folded in.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  ...react,
  {
    rules: {
      '@eslint-react/no-context-provider': 'error',
      '@eslint-react/no-forward-ref': 'error',
      '@eslint-react/no-use-context': 'error',
      'no-restricted-syntax': constructRestrictedSyntaxRule({
        restrictions: [
          {
            message: NoContextProviderMessage,
            selector: "JSXOpeningElement > JSXMemberExpression[property.name='Provider']",
          },
        ],
      }),
    },
    settings: {
      react: {
        version: ReactVersion,
      },
      'react-x': {
        version: ReactVersion,
      },
    },
  },
];
