import { stdout } from '@larder/node-lib/output/stdout';
import { runValidator } from '@tooling/lib/validator';
import { DocsChecks } from '@tooling/monorepo/config/wiki';
import { Repository } from '@tooling/monorepo/model';

import { CheckSuccesses } from './constants.mts';
import { validateLocal } from './local.mts';
import { isDocsCheck, validate } from './validate.mts';

/* istanbul ignore next -- the CLI shell: it validates the real repository and sets the process's
   exit code, and what it reports is `validate`, `validateLocal` and `runValidator`, each covered
   directly. */
export const main = (): void => {
  const check = process.argv.slice(2).find(argument => !argument.startsWith('--'));
  if (!isDocsCheck(check)) {
    stdout.error(
      `The validate-docs-structure check takes the check to run, one of: ${DocsChecks.join(', ')}`,
    );
    process.exitCode = 2;
    return;
  }
  const verbose = process.argv.includes('--verbose');
  const { errors, notes } = validate(Repository.current().root, { checks: [check] });
  const noted = notes.length > 0 ? ` (${notes.length} note(s) — --verbose to list)` : '';
  process.exitCode = runValidator({
    errors,
    localFindings: validateLocal(Repository.current(), { checks: [check] }),
    notes: verbose ? notes : [],
    success: `${CheckSuccesses[check]}${noted}`,
    summary: count => `\n${count} error(s) from the ${check} check.`,
  });
};
