import jsonPlugin from 'eslint-plugin-json';

/**
 * Lints JSON files at the syntax level: a malformed .json fails lint rather than whichever tool
 * consumes it next. Prettier still owns their formatting, and this module contributes correctness
 * only, which is why the two coexist without an ownership conflict.
 *
 * The file package.json is exempt because yarn owns its shape end to end, and the lockfile-adjacent
 * churn would drown the signal. Editor settings files are JSONC by convention, so comments are
 * allowed there and in .jsonc files.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    files: ['**/*.json'],
    ignores: ['**/package.json', '**/.vscode/*.json', '**/tsconfig*.json'],
    ...jsonPlugin.configs.recommended,
  },
  {
    files: ['**/*.jsonc', '**/.vscode/*.json', '**/tsconfig*.json'],
    ...jsonPlugin.configs.recommended,
    rules: {
      'json/*': ['error', { allowComments: true }],
    },
  },
];
