/**
 * Configures commitlint for every commit message, at the commit-msg hook and in CI.
 *
 * The header's length and its subject's case are left unchecked. A subject here routinely opens on
 * an identifier or an acronym, which `subject-case` rejects as sentence case, and a squash merge
 * appends the pull request's number to a header already written to say what the change did. Body
 * and footer lines are unbounded because a squash body carries every commit header on the branch.
 */
import { isIgnoredMessage, noAiCoAuthor, NoAiCoAuthorRule } from '@tooling/github/commits';
import { CommitTypes } from '@tooling/monorepo/config/commits';

export default {
  defaultIgnores: false,
  extends: ['@commitlint/config-conventional'],
  ignores: [isIgnoredMessage],
  plugins: [{ rules: { [NoAiCoAuthorRule]: noAiCoAuthor } }],
  rules: {
    'body-max-line-length': [0, 'always'],
    'footer-max-line-length': [0, 'always'],
    'header-max-length': [0, 'always'],
    [NoAiCoAuthorRule]: [2, 'always'],
    'subject-case': [0, 'always'],
    'type-enum': [2, 'always', [...CommitTypes]],
  },
};
