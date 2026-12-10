import { externalReferencesRule, testTitleListeners } from './factory.mjs';

/**
 * Defines the variant of {@link NoExternalReferencesRule} for a spec, which reads comments and test
 * titles and leaves every other string alone.
 *
 * A spec's other strings are fixture data.
 */
export const NoExternalReferencesInSpecsRule = externalReferencesRule({
  description:
    'Disallow an issue or pull request number, a GH id and a GitHub issue, pull request or ' +
    'review-thread URL in a comment and a test title of a spec. Prose standing in for a ' +
    'reference, such as "per the review", is out of its reach.',
  stringListenersOf: testTitleListeners,
});
