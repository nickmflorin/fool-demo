import { everyStringListeners, externalReferencesRule } from './factory.mjs';

/**
 * Defines the rule that reports an issue or pull request number, a GH id and a tracker URL in a
 * comment, a string and a test title.
 *
 * A reference goes stale with no change in the tree, so nothing else reports it. Prose standing in
 * for a reference is out of the rule's reach, and
 * `docs/wiki/practices/code-quality/external-references.md` holds that case.
 */
export const NoExternalReferencesRule = externalReferencesRule({
  description:
    'Disallow an issue or pull request number, a GH id and a GitHub issue, pull request or ' +
    'review-thread URL in a comment, a string and a test title. Prose standing in for a ' +
    'reference, such as "per the review", is out of its reach.',
  stringListenersOf: everyStringListeners,
});
