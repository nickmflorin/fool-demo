import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { RuleCorpus } from '@tooling/monorepo/config/rules';
import { LibraryRule } from '@tooling/monorepo/model';

/**
 * Rewrites a rule's pin to its current digest on the page that argues it.
 *
 * @param {string} repoRoot The repository root.
 * @param {string} stem The rule's stem.
 *
 * @throws {Error} If the page does not exist, or carries no pin for the rule.
 *
 * @returns {string} The digest the page now pins.
 */
export const repinStem = (repoRoot: string, stem: string): string => {
  const { digest, wiki } = LibraryRule.at(repoRoot, { corpus: RuleCorpus.Committed, stem });
  const { markdown, path } = wiki.repinned();
  writeFileSync(join(repoRoot, path), markdown);
  return digest;
};

/**
 * Repins the pages of the stems it is given and prints each digest.
 *
 * @param {string} repoRoot The repository root.
 * @param {readonly string[]} stems The stems to repin.
 *
 * @returns {number} The exit status: 1 where no stem is given.
 */
export const runRepin = (repoRoot: string, stems: readonly string[]): number => {
  if (stems.length === 0) {
    stdout.error('Name at least one rule stem, such as workflow/subagent-dispatch.');
    return 1;
  }
  for (const stem of stems) {
    stdout.log(`${stem} ${repinStem(repoRoot, stem)}`);
  }
  return 0;
};
