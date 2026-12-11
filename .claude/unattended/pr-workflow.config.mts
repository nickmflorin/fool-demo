// <--- DEMO ONLY ---> unattended run: the workflow policies a clone running the backlog unattended copies in
/**
 * Defines the pull request workflow policies an unattended run changes: a session that runs with
 * nobody to ask addresses another author's review feedback where the committed policy leaves it.
 *
 * A dedicated clone copies this file to `pr-workflow.config.local.mts` at its root.
 */
export default {
  afterPush: {
    feedback: { 'peer-review': 'auto' },
  },
};
