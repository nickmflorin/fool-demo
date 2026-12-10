import { Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import {
  externalReferencesInMarkdown,
  isEngineeringJournalPath,
} from '@tooling/eslint/external-references';
import { runValidator } from '@tooling/lib/validator';
import type { IRepository } from '@tooling/monorepo/model';

const ExternalReferencesCommand = Command.named('validate-external-references');

const ExternalReferencesSuccess =
  'no tracked markdown file outside the engineering journal carries an external reference';

const ExternalReferencesRemedy =
  'State the constraint each reference stood for, or delete a sentence that only pointed at the ' +
  'tracker.';

export const main = (argv: readonly string[], repository: IRepository): number => {
  const { error } = ExternalReferencesCommand.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  return runValidator({
    errors: repository.externalReferences({
      isExemptPath: isEngineeringJournalPath,
      referencesIn: externalReferencesInMarkdown,
    }).defectLines,
    success: ExternalReferencesSuccess,
    summary: count => `\n${count} external reference(s) in markdown. ${ExternalReferencesRemedy}`,
  });
};
