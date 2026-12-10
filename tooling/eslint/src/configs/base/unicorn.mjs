import unicornPlugin from 'eslint-plugin-unicorn';

/**
 * Defines a curated handful of modern-JavaScript rules rather than the plugin's 'recommended'
 * preset, several of whose opinions conflict with conventions established elsewhere in this
 * configuration.
 *
 * One of them is load-bearing for the entire disable policy: 'no-abusive-eslint-disable' is what
 * forces a suppression to name the rule it suppresses, without which a blanket disable silently
 * suppresses rules nobody chose to suppress, including ones added later.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    plugins: {
      unicorn: unicornPlugin,
    },
    rules: {
      'unicorn/error-message': 'error',
      'unicorn/no-abusive-eslint-disable': 'error',
      'unicorn/no-immediate-mutation': 'error',
      'unicorn/no-manually-wrapped-comments': 'error',
      /* Enabled in place of the core 'no-negated-condition' because this implementation is
         auto-fixable; the core rule is off in 'core'. */
      'unicorn/no-negated-condition': 'error',
    },
  },
];
