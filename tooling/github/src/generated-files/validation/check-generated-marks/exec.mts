/**
 * Checks that `.gitattributes` marks every generated file `linguist-generated`.
 *
 * @example
 * yarn generated:marks:check
 */
import { runValidator } from '@tooling/lib/validator';
import { GeneratedMarks } from '@tooling/monorepo/model';

import { workTreeRootOf } from '../../../checkouts/index.mts';
import { GitClient } from '../../../client/index.mts';

const { unmarked } = GeneratedMarks.of({
  git: GitClient.at({ cwd: workTreeRootOf(process.cwd()) }),
});

process.exitCode = runValidator({
  errors:
    unmarked.error === undefined ? unmarked.data.map(({ line }) => line) : [unmarked.error.message],
  success: 'every generated file is marked linguist-generated in .gitattributes',
  summary: count =>
    `\n${count} generated file(s) that .gitattributes does not mark linguist-generated. Mark ` +
    'each one, or exempt a hand-written file in GeneratedHeaderExemptions.',
});
