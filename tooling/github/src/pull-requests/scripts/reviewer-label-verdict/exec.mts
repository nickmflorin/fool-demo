/**
 * Prints what one comment means for the reviewer chip `.github/workflows/pr-reviewer-labels.yml`
 * carries: whether its author claims the review, gives it up, or says something that is neither.
 *
 * The script reads the comment from `BODY` and its GitHub event from `EVENT`, and writes one line,
 * the verdict and the reason that produced it separated by a space: `claim /reviewing`,
 * `release withdrawal phrase`, `ignore negated claim`.
 *
 * The workflow runs this script by path from a sparse checkout with no install, so the script
 * imports nothing outside `node:*`.
 *
 * @example
 * BODY="$COMMENT" EVENT=issue_comment \
 *   node tooling/github/src/pull-requests/scripts/reviewer-label-verdict/exec.mts
 *
 * @example
 * BODY='/reviewing' EVENT=issue_comment yarn workspace @tooling/github reviewer-label:verdict
 */
import { main } from './main.mts';

main(process.env);
