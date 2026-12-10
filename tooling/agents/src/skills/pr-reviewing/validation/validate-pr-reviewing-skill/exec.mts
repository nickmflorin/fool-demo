/**
 * Checks that the pr-reviewing skill still describes itself accurately: its step numbering against
 * every cross-reference to it, and the phrases its corpus load, its posting interlocks and its
 * focus corpus cannot lose without changing what a review does. The standards a review is written
 * to live in the code-review rule rather than the skill, so the phrases they cannot lose are
 * checked there. A local lens is held to the committed lenses' contract and reported without
 * failing the run.
 *
 * The check skips rather than fails when the skill is absent, because some checkouts exclude the
 * skill per machine, and a validator that fails on a legitimately missing tree is one people turn
 * off.
 *
 * @example
 * yarn workspace @tooling/agents skills:pr-reviewing:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { runValidator } from '@tooling/lib/validator';
import { Repository } from '@tooling/monorepo/model';

import { validate } from './validate.mts';

const { errors, localFindings, skipped } = validate(Repository.current());
if (skipped) {
  stdout.write('the pr-reviewing skill is not present in this checkout — nothing to validate', {
    icon: '◦',
    role: 'muted',
  });
} else {
  process.exitCode = runValidator({
    errors,
    localFindings,
    success: 'the pr-reviewing skill describes itself accurately',
    summary: count => `${count} pr-reviewing skill error(s). Repair the skill.`,
  });
}
