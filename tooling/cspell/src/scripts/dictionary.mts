/**
 * Checks that every CSpell project dictionary is sorted, deduplicated and lowercased, with one word
 * per line and `#` comments and blank lines allowed anywhere, so an addition is a one-line diff at
 * a predictable position.
 *
 * Lowercase is load-bearing: CSpell matches case-insensitively, so one lowercase entry covers every
 * casing, and a cased entry is a second spelling of a word the file may already hold.
 *
 * Arguments:
 * - `--fix`: rewrites each file sorted, deduplicated and lowercased first, then reports what fixing
 *   could not resolve.
 * - `--audit`: also runs CSpell over the whole tree with the project dictionaries emptied and
 *   reports every entry no finding needs any more, removing none and failing on none. It is slow,
 *   and a family file keeps its source's whole roster on purpose so it stays checkable against
 *   that source.
 * - `--help`: prints the help text and exits 0 without checking.
 *
 * @example
 * yarn dictionary:check
 *
 * @example
 * yarn dictionary:fix
 *
 * @example
 * yarn dictionary:audit
 *
 * @example
 * yarn dictionary:check --help
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { RepoRoot } from '@tooling/lib/constants';

import { DictionaryDir } from '../dictionaries/project-dictionaries.mts';
import { runProbe } from '../probe.mts';
import { findOrphans, fixFormat, listDictionaries } from '../util.mts';
import { validate } from '../validate.mts';

/**
 * Defines what one run of the command reads.
 */
export interface DictionaryRun {
  /**
   * The command-line flags, `--fix` and `--audit` among them.
   */
  readonly argv: readonly string[];
  /**
   * The directory holding the dictionaries to check.
   */
  readonly directory: string;
  /**
   * The full-repo CSpell pass an audit compares every entry against.
   */
  readonly probe: () => Set<string>;
}

const CommandName = 'dictionary';

const DictionaryCommand = Command.named(CommandName)
  .option('--fix', 'rewrite each dictionary sorted, deduplicated and lowercased first')
  .option('--audit', 'report every entry no CSpell finding needs any more');

const fixDictionaries = (directory: string, names: readonly string[]): void => {
  for (const name of names) {
    const path = join(directory, name);
    const outcome = fixFormat(readFileSync(path, 'utf8'));
    if ('error' in outcome) {
      stdout.error(`${name}: cannot auto-fix — ${outcome.error}`);
    } else if (outcome.changed) {
      writeFileSync(path, outcome.content, 'utf8');
      stdout.log(`🔧 ${name} sorted, deduplicated and lowercased`);
    }
  }
};

interface OrphanAudit extends Pick<DictionaryRun, 'probe'> {
  readonly results: readonly { readonly name: string; readonly words: string[] }[];
}

const reportOrphans = ({ probe, results }: OrphanAudit): number => {
  stdout.log('Running a full-repo CSpell pass with the project dictionaries emptied…\n');
  const probeFindings = probe();
  return results.reduce((count, result) => {
    const orphans = findOrphans(result.words, probeFindings);
    stdout.warnings(orphans.map(word => `${result.name}: "${word}" matches no current finding`));
    return count + orphans.length;
  }, 0);
};

/**
 * Runs the check, fixing first under `--fix` and auditing after under `--audit`.
 *
 * @returns {number}
 *   The exit code: 2 for invalid arguments, 1 when any dictionary still breaks the invariant, else
 *   0, which is also the code after printing help.
 */
export const main = ({ argv, directory, probe }: DictionaryRun): number => {
  const { data, error } = DictionaryCommand.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const shouldAudit = data.options.audit === true;
  const names = listDictionaries(directory);

  if (data.options.fix === true) {
    fixDictionaries(directory, names);
  }

  const results = names.map(name => ({
    name,
    ...validate(readFileSync(join(directory, name), 'utf8')),
  }));

  const failed = results.filter(result => result.errors.length > 0);
  failed.forEach(result => {
    stdout.errors(result.errors.map(detail => `${result.name} ${detail}`));
  });

  const orphanCount = shouldAudit ? reportOrphans({ probe, results }) : 0;

  if (failed.length > 0) {
    const total = failed.reduce((count, result) => count + result.errors.length, 0);
    stdout.error(
      `\n${total} dictionary error(s). Every dictionary is sorted, deduplicated, one lowercase ` +
        'word per line, with `#` comments and blank lines allowed anywhere. Run with --fix to ' +
        'resolve what can be fixed automatically.',
    );
    return 1;
  }

  results.forEach(result => {
    stdout.success(`${result.name} intact — ${result.words.length} entries`);
  });

  if (shouldAudit) {
    stdout.log(
      orphanCount > 0
        ? `\n${orphanCount} candidate(s) for removal. A zero-finding word is not automatically ` +
            'dead — review each before removing it, the way a family file keeps its full roster ' +
            'on purpose.'
        : '\nEvery entry in every dictionary is load-bearing.',
    );
  }
  return 0;
};

/* istanbul ignore next -- the guard holds only when Node runs this file as the command. */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main({
    argv: process.argv.slice(2),
    directory: DictionaryDir,
    probe: () => runProbe(RepoRoot),
  });
}
