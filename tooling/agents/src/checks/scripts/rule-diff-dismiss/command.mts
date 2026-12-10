import { stdout } from '@larder/node-lib/output/stdout';
import { Checkout } from '@tooling/github/checkouts';
import { RuleCorpus } from '@tooling/monorepo/config/rules';
import type { IRepository } from '@tooling/monorepo/model';

export interface DismissRuleDiffFindingOptions {
  readonly at: string;
  readonly repository: Pick<IRepository, 'library' | 'root' | 'ruleDiffDismissals'>;
}

const Usage = "Usage: yarn rules:diff:dismiss <file> <rule stem> '<requirement>'";

/**
 * Records the dismissal of a rule-diff finding from the command's arguments, a file, a rule stem
 * and the requirement the finding quotes, and returns the command's exit status.
 *
 * The dismissal holds until the file is committed.
 */
export const dismissRuleDiffFinding = (
  argv: readonly string[],
  { at, repository }: DismissRuleDiffFindingOptions,
): 0 | 1 => {
  const path = argv.at(0);
  const rule = argv.at(1);
  const requirement = argv.slice(2).join(' ');
  if (path === undefined || rule === undefined || requirement.trim() === '') {
    stdout.error(Usage);
    return 1;
  }
  const { rules } = repository.library(RuleCorpus.Committed);
  const found = rules.find(entry => entry.stem === rule);
  if (found === undefined) {
    stdout.error(`No rule has the stem ${rule}.`);
    return 1;
  }
  const dismissed = repository.ruleDiffDismissals.dismiss({
    at,
    heads: Checkout.at(repository.root),
    path,
    requirement,
    requirements: found.card.requirements,
    rule,
  });
  if (dismissed.error !== undefined) {
    stdout.error(dismissed.error.message);
    return 1;
  }
  stdout.log(
    `Dismissed until the file is committed: ${dismissed.data.path}: ${dismissed.data.rule}`,
  );
  stdout.log(`Requirement: ${dismissed.data.requirement}`);
  return 0;
};
