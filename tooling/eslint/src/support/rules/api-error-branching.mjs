import { withGrandfatheredRules } from './grandfather.mjs';

const ApiErrorBranchingSourceFiles = ['app/**/*.ts', 'app/**/*.tsx'];

const ApiErrorBranchingTestFiles = ['**/*.test.*', '**/tests/**'];

const ApiErrorBranchingRuleId = 'larder/no-api-error-branching';

/**
 * Builds the config entries that report branching on an API error's codes or reasons in an app's
 * source, at the grandfathered severity in the files the app still grandfathers.
 */
export const constructApiErrorBranchingConfigs = ({ grandfathered }) => [
  {
    files: ApiErrorBranchingSourceFiles,
    ignores: ApiErrorBranchingTestFiles,
    rules: { [ApiErrorBranchingRuleId]: 'error' },
  },
  ...withGrandfatheredRules(
    [{ files: grandfathered, rules: { [ApiErrorBranchingRuleId]: 'error' } }],
    [ApiErrorBranchingRuleId],
  ),
];
