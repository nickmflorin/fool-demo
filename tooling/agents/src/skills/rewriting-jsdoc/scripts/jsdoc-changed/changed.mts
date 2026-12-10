import { stdout } from '@larder/node-lib/output/stdout';
import { baseOf } from '@tooling/github/git';
import type { IRepository } from '@tooling/monorepo/model';

import { changedBlocksSince, JsdocGuidance, shapeFindingsOf } from '../../../../jsdoc/index.mts';

/**
 * Checks the JSDoc blocks a branch changed, printing one line per finding.
 *
 * @param {readonly string[]} args The arguments after the command's name.
 * @param {IRepository} repository The checkout the branch is read in.
 *
 * @returns {number} The exit status: 1 where a changed block has a finding, otherwise 0.
 */
export const jsdocChanged = (args: readonly string[], repository: IRepository): number => {
  const baseIndex = args.indexOf('--base');
  const flag = baseIndex === -1 ? undefined : args.at(baseIndex + 1);
  const { ref: base } = baseOf(repository.root, flag === undefined ? {} : { ref: flag });
  const blocks = changedBlocksSince({ base, root: repository.root });
  const findings = blocks.flatMap(({ block, file }) =>
    shapeFindingsOf(block).map(finding => `${file}:${String(block.line)} ${finding}`),
  );
  if (findings.length === 0) {
    process.stderr.write(
      `jsdoc-changed: ${String(blocks.length)} changed block(s) since ${base}, each one fits\n`,
    );
    return 0;
  }
  stdout.write(`${findings.join('\n')}\n\n${JsdocGuidance}`);
  return 1;
};
