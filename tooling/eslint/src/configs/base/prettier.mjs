import prettierPlugin from 'eslint-plugin-prettier/recommended';

/**
 * Defines the structural rules restored after 'eslint-config-prettier' has switched them off, each
 * at the setting the 'core' module gives it.
 *
 * Braces, an arrow body's shape and a callback's form are structure rather than layout. Prettier
 * reformats whichever form ESLint settles on and never converts between them, so none of the three
 * carries a formatting disagreement for the bundle to resolve.
 *
 * What the bundle guards against in the latter two is an autofix collision rather than a formatting
 * one, and it is reachable only because this module runs Prettier as a lint rule. The README
 * of eslint-plugin-prettier describes it under "arrow-body-style and prefer-arrow-callback issue":
 *
 * "If you use arrow-body-style or prefer-arrow-callback together with the prettier/prettier rule
 * from this plugin, you can in some cases end up with invalid code due to a bug in ESLint's
 * autofix. [...] You can still use these rules together with this plugin if you want, because the
 * bug does not occur all the time. But if you do, you need to keep in mind that you might end up
 * with invalid code, where you manually have to insert a missing closing parenthesis to get going
 * again."
 *
 * Both rules stay on. The collision is a rare edge case, and when it does land it fails loudly
 * rather than silently: the emitted source does not parse, so the lint run, the type checker and
 * the editor each report it immediately. A '// prettier-ignore' above the offending node clears it,
 * by taking that node out of the Prettier fixer's reach.
 *
 * @type {import('eslint').Linter.RulesRecord}
 */
const StructuralRules = {
  'arrow-body-style': ['error', 'as-needed'],
  curly: ['error', 'all'],
  'prefer-arrow-callback': 'error',
};

/**
 * Defines the layout engine running inside the linter, plus the compatibility layer.
 *
 * The module sits second-to-last in the composition because 'eslint-config-prettier' has to see
 * whatever the earlier modules enabled before it switches off every rule that would fight the
 * layout output.
 *
 * The blanket switch-off over-reaches on rules that govern structure rather than layout, and
 * {@link StructuralRules} restores those immediately after it. Prettier never re-decides a brace's
 * presence, an arrow body's shape or a callback's form, so ESLint stays the source of truth for all
 * three.
 *
 * Three further rules the bundle disables are handed to Prettier outright rather than re-enabled,
 * which is why they appear in no module of this configuration:
 *
 * 1. 'object-curly-newline': where a multi-property object breaks is pure layout, and Prettier
 *    already breaks it identically for every author.
 * 2. 'no-multiple-empty-lines': Prettier collapses runs of blank lines on its own.
 * 3. 'no-unexpected-multiline': the automatic-semicolon-insertion hazard it reports cannot survive
 *    a formatter configured with 'semi: true', so the rule has nothing left to catch and the bundle
 *    disables it precisely because Prettier's own output can trip it.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  prettierPlugin,
  {
    rules: StructuralRules,
  },
];
