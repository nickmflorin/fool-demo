import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { isMarkdownPath } from '@tooling/monorepo/config/extensions';
import { writeInCheckout } from '@tooling/prettier/prettier-write';

import type { CheckOutcome, CheckRun } from './outcome.mts';

import { couldNotRun, EmptyOutcome } from './outcome.mts';

const ConflictMarker = /^(?:<{7}|>{7})(?: |$)/m;

/**
 * Answers whether a file still holds a merge conflict marker, which Prettier cannot parse.
 *
 * A file mid-rebase would be reported as unparsable on every edit of it, a note that says nothing
 * the rebase does not already say, so the after-edit pass leaves it alone until the markers go.
 *
 * @returns {boolean} Whether the file exists and holds a marker.
 */
const hasConflictMarkers = (file: string): boolean => {
  try {
    return ConflictMarker.test(readFileSync(file, 'utf8'));
  } catch {
    return false;
  }
};

/**
 * Selects the files an after-edit pass formats: everything but markdown and a file still holding a
 * merge conflict marker.
 *
 * The Prettier config sets `proseWrap: always` at `printWidth: 100`, so inserting a few words into
 * a paragraph re-wraps every line of it, and formatting at the moment of the change rewrites the
 * file underneath the agent still working in it: the next edit into that paragraph no longer
 * matches the text it was written against. Markdown is therefore formatted at `Stop` and at a
 * commit instead, once the edits into it are done.
 */
export const afterEditTargets = (files: readonly string[]): string[] =>
  files.filter(file => !isMarkdownPath(file) && !hasConflictMarkers(file));

/**
 * Defines the parts of {@link runPrettier} that a caller may replace.
 */
export interface RunPrettierOptions {
  /**
   * The writer that formats the files, used in place of {@link writeInCheckout} when supplied.
   */
  readonly write?: typeof writeInCheckout;
}

/**
 * Formats the files with the root Prettier, from inside their own checkout, and reports a Prettier
 * failure as a note in a session and as a finding at a commit or a push.
 *
 * @see {@link writeInCheckout} for why the run is made from the file's own checkout.
 *
 * @param {CheckRun} run The files, checkout and trigger.
 * @param {RunPrettierOptions} [options={}] The parts of the run to replace.
 *
 * @returns {Promise<CheckOutcome>}
 *   The files rewritten, the files Prettier processed as the only ones that pass, and where the
 *   pass could not run, the reason.
 */
export const runPrettier = async (
  run: CheckRun,
  options: RunPrettierOptions = {},
): Promise<CheckOutcome> => {
  const targets = run.trigger === 'after-edit' ? afterEditTargets(run.files) : run.files;
  if (targets.length === 0) {
    return EmptyOutcome;
  }
  const result = await (options.write ?? writeInCheckout)({
    fallbackRoot: run.launchRoot,
    files: targets,
    honorsLocalIgnore: run.trigger !== 'at-commit',
    root: run.root,
  });
  switch (result.status) {
    case 'failed':
      return couldNotRun(run, `prettier could not format: ${result.stderr}`, {
        passed: result.processed.map(path => join(run.root, path)),
        rewrote: result.rewrote,
      });
    case 'no-binary':
      return couldNotRun(run, 'prettier skipped: no binary in either checkout');
    case 'written':
      return {
        ...EmptyOutcome,
        passed: result.processed.map(path => join(run.root, path)),
        rewrote: result.rewrote,
      };
  }
};
