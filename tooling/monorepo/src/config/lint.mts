/**
 * Defines the ESLint rules whose warnings never fail a check for falling on a line the change
 * touched, while an error from one of them still does.
 */
export const ChangedLineExemptRules = [
  'larder/no-deprecated-imports',
  'larder/no-retired-ui-imports',
] as const;
