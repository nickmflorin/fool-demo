import stylisticPlugin from '@stylistic/eslint-plugin';

import { IgnoreMaxLengthRegexPattern } from '../../constants.mjs';

/**
 * Defines a glob allowing a component to be suffixed '_Deprecated', so a deprecated variant can
 * coexist with its replacement without a name collision.
 */
const JsxPascalCaseIgnore = ['*_Deprecated'];

/**
 * Defines the layout rules that must survive the Prettier compatibility layer, which is why this
 * module comes last in the composition. They are the things Prettier does not decide: line length
 * over the constructs it will not wrap, the blank lines it preserves but never makes, and comment
 * placement and shape, which it reflows only incidentally.
 *
 * Eleven rules deliberately do not appear here, because Prettier already guarantees what they check
 * and one owner per surface is the rule:
 *
 * 1. '@stylistic/quotes'
 * 2. '@stylistic/semi'
 * 3. '@stylistic/object-curly-spacing'
 * 4. '@stylistic/function-call-argument-newline'
 * 5. '@stylistic/no-extra-semi'
 * 6. '@stylistic/no-multi-spaces'
 * 7. '@stylistic/object-property-newline'
 * 8. '@stylistic/semi-spacing'
 * 9. '@stylistic/no-mixed-spaces-and-tabs'
 * 10. '@stylistic/jsx-max-props-per-line'
 * 11. '@stylistic/jsx-wrap-multilines'
 *
 * Keeping any would mean two tools with an opinion about the same character. Absent is the whole
 * mechanism: all eleven are in eslint-config-prettier's own conflict set, and the compatibility
 * bundle composes before this module, so each already resolves to 'off' by the time the base is
 * assembled. Declaring one here, even as 'off', would only restate what the bundle decided.
 *
 * This module also takes sole ownership of the three JSX rules that were double-defined against the
 * 'react/*' namespace, which is switched off for all three in the React module.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    plugins: {
      '@stylistic': stylisticPlugin,
    },
    rules: {
      '@stylistic/jsx-curly-brace-presence': ['error', { children: 'never', props: 'never' }],
      /* In the compatibility preset's list, kept deliberately: Prettier preserves a blank line
         between JSX siblings but never produces one, so removing them cannot oscillate. */
      '@stylistic/jsx-newline': ['error', { prevent: true }],
      '@stylistic/jsx-pascal-case': ['error', { ignore: JsxPascalCaseIgnore }],
      '@stylistic/line-comment-position': ['error', { position: 'above' }],
      '@stylistic/lines-between-class-members': [
        'error',
        {
          enforce: [
            { blankLine: 'always', next: 'method', prev: '*' },
            { blankLine: 'never', next: 'field', prev: 'field' },
          ],
        },
      ],
      /* The backstop that keeps everything inside the width, including the comments and string
         literals Prettier will not wrap. */
      '@stylistic/max-len': [
        'error',
        {
          code: 100,
          comments: 100,
          ignorePattern: IgnoreMaxLengthRegexPattern,
          ignoreRegExpLiterals: true,
          ignoreTemplateLiterals: false,
          ignoreUrls: true,
          tabWidth: 2,
        },
      ],
      '@stylistic/multiline-comment-style': ['error', 'bare-block'],
      /* In the compatibility preset's list, kept deliberately: indentation tabs never survive
         Prettier, so the remaining coverage is tabs inside strings and comments, which Prettier
         preserves: the same division of labor as max-len. */
      '@stylistic/no-tabs': 'error',
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'never', next: 'return', prev: '*' },
      ],
      '@stylistic/spaced-comment': [
        'error',
        'always',
        {
          block: {
            balanced: true,
            exceptions: ['*', '-', '~'],
            markers: ['!'],
          },
          line: {
            exceptions: ['*', '-', '~'],
            markers: ['/'],
          },
        },
      ],
    },
  },
  {
    files: ['**/*.yml', '**/*.yaml'],
    rules: {
      /* Both misfire on YAML: max-len flags long single-line flow scalars Prettier keeps, and
         spaced-comment fights YAML's directive comments. The yml module carries its own
         spaced-comment. */
      '@stylistic/max-len': 'off',
      '@stylistic/spaced-comment': 'off',
    },
  },
];
