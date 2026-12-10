/**
 * Generates the Copilot mirror of the rule library, one
 * `.github/instructions/<stem>.instructions.md` per library file, and the requirements card of each
 * rule that holds writes, for the committed corpus and the local one.
 *
 * Arguments:
 * - `--check`: writes nothing, and fails when the committed mirror, a committed card file or a card
 *   bundle differs from what would be generated, or when a card bundle names a rule it cannot
 *   carry. A stale local mirror or card file is reported and does not fail the run.
 *
 * @example
 * yarn rules:build
 *
 * @example
 * yarn rules:build:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { runValidator } from '@tooling/lib/validator';
import { RuleCorpora, RuleCorpus } from '@tooling/monorepo/config/rules';
import { Repository } from '@tooling/monorepo/model';

import { build, check } from './build.mts';

if (process.argv.includes('--check')) {
  const [errors, localFindings] = await Promise.all([
    check(Repository.current(), RuleCorpus.Committed),
    check(Repository.current(), RuleCorpus.Local),
  ]);
  const code = runValidator({
    errors,
    localFindings,
    success:
      'the Copilot mirror, the requirements cards and the card bundles match the rule library',
    summary: count =>
      `\n${count} mirror, card or card bundle finding(s). Where a bundle carries no card for a ` +
      'named stem, first correct the stem or its rule, as the finding says. Run `yarn ' +
      'rules:build`, list each bundle in the `skills:` of an agent that preloads it, and commit ' +
      'the result.',
  });
  if (code !== 0) {
    process.exit(code);
  }
} else {
  for (const corpus of RuleCorpora) {
    const { bundlesRemoved, bundlesWritten, cardsRemoved, cardsWritten, removed, written } =
      await build(Repository.current(), corpus);
    for (const path of [...written, ...cardsWritten, ...bundlesWritten]) {
      stdout.log(`wrote ${path}`);
    }
    for (const path of [...removed, ...cardsRemoved, ...bundlesRemoved]) {
      stdout.log(`removed ${path}`);
    }
    stdout.success(
      `${
        corpus === RuleCorpus.Local
          ? 'the local mirrors, index links and requirements cards are'
          : 'the Copilot mirror and the requirements cards are'
      } ` +
        `current (${written.length + cardsWritten.length} written, ` +
        `${removed.length + cardsRemoved.length} removed)`,
    );
    if (corpus === RuleCorpus.Committed) {
      stdout.success(
        `the card bundle skills are current (${bundlesWritten.length} written, ` +
          `${bundlesRemoved.length} removed)`,
      );
    }
  }
}
