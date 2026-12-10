import ymlPlugin from 'eslint-plugin-yml';

/**
 * Defines the YAML version the files under `deploy/` are linted as.
 *
 * Kubernetes parses a manifest as YAML 1.1, where a bare `on`, `off`, `yes` or `no` is a boolean,
 * so an environment value written that way is not a string. The Cloud Build and Skaffold files in
 * the same folder are held to the same reading.
 */
const DeployYamlVersion = {
  files: ['deploy/**/*.yml', 'deploy/**/*.yaml'],
  languageOptions: { parserOptions: { defaultYAMLVersion: '1.1' } },
};

/**
 * Lints YAML for correctness and convention: duplicate keys, empty mapping values, quoting and
 * indentation conventions. Prettier still owns YAML layout, which is why 'flat/prettier' switches
 * off whatever would fight its output, mirroring the code-side compatibility layer.
 *
 * Pinned to the plugin's v1 line deliberately: v3 registers YAML through ESLint's languages API,
 * under which every unscoped rule in the composition hard-errors on .yml files ("do not support the
 * language"), where v1's parser-based approach coexists silently. Revisit when the whole
 * composition scopes by language.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  ...ymlPlugin.configs['flat/standard'],
  ...ymlPlugin.configs['flat/prettier'],
  {
    files: ['**/*.yml', '**/*.yaml'],
    rules: {
      'yml/indent': ['error', 2],
      'yml/quotes': ['error', { avoidEscape: true, prefer: 'single' }],
      'yml/spaced-comment': ['error'],
    },
  },
  DeployYamlVersion,
];
