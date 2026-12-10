/**
 * Prints the root-scope input the current branch moved against its fork point with `origin/main`,
 * and exits 0, exits 1 where it moved none or git cannot establish the fork point, and exits 2 with
 * the usage where the check named is not one.
 *
 * A branch that edits one of these inputs selects CI's root lint and every workspace's Prettier
 * check at once, so it can fail CI in a file it never opened.
 *
 * Arguments:
 * - `<lint|format>`: the root-scope check whose inputs are asked about.
 *
 * @example
 * yarn workspace @tooling/agents root-scope lint
 *
 * @example
 * yarn workspace @tooling/agents root-scope format
 */
import { rootScopeAnswer } from '../../root-scope.mts';

const answer = rootScopeAnswer(process.argv[2], process.cwd());
if (answer.stdout !== undefined) {
  process.stdout.write(`${answer.stdout}\n`);
}
if (answer.stderr !== undefined) {
  process.stderr.write(`${answer.stderr}\n`);
}
process.exitCode = answer.code;
