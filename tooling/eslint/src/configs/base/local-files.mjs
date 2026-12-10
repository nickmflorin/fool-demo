import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';

import jsonPlugin from 'eslint-plugin-json';

import { LocalFilePatterns } from '../../constants.mjs';

/**
 * Defines the extensions the composition lints, which a marker pattern is qualified with.
 *
 * A `files` pattern that is not `*` and does not end in `/*` or `/**` makes every file it matches
 * lintable, so a bare `*.local.*` would hand ESLint a `.prettierignore.local` or a
 * `notes.local.txt` to parse as JavaScript, and every such run would fail on the parse.
 */
const LintableExtensions = '{js,jsx,mjs,cjs,ts,tsx,mts,cts,json,jsonc,yml,yaml}';

/**
 * @param {readonly string[]} patterns The marker patterns.
 *
 * @returns {string[]} The patterns, each selecting only lintable files.
 */
const lintablePatternsOf = patterns =>
  patterns.flatMap(pattern => {
    if (pattern.endsWith('/**')) {
      return [pattern];
    }
    return pattern.endsWith('.*') ? [`${pattern.slice(0, -1)}${LintableExtensions}`] : [];
  });

const LintableLocalFilePatterns = lintablePatternsOf(LocalFilePatterns);

/**
 * Resolves the nearest directory at or above a path that exists on disk, which is where git is
 * asked about the path: an editor lints a file that may not be saved yet, under a directory that
 * may not exist yet, and git cannot be started in a directory that is not there.
 *
 * @param {string} path The path, absolute.
 *
 * @returns {string} The nearest existing ancestor directory.
 */
const existingAncestorOf = path => {
  let directory = dirname(path);
  while (!existsSync(directory) && dirname(directory) !== directory) {
    directory = dirname(directory);
  }
  return directory;
};

/**
 * Answers whether git ignores and does not track a file, asked once per file and remembered.
 *
 * The patterns match the marker alone, and a tracked file can carry it; its findings stay at
 * error, because what is on a branch can fail a pull request and the processor exists for what is
 * on none.
 *
 * @param {string} filename The file's absolute path.
 *
 * @returns {boolean} Whether the file is ignored and untracked.
 */
const isIgnoredByGit = (() => {
  const answers = new Map();
  return filename => {
    const known = answers.get(filename);
    if (known !== undefined) {
      return known;
    }
    const answer =
      spawnSync('git', ['check-ignore', '--quiet', '--', filename], {
        cwd: existingAncestorOf(filename),
        stdio: 'ignore',
      }).status === 0;
    answers.set(filename, answer);
    return answer;
  };
})();

/**
 * @param {import('eslint').Linter.LintMessage[]} messages The messages a file was linted to.
 *
 * @returns {import('eslint').Linter.LintMessage[]} The same messages, none above a warning.
 */
const asWarnings = messages =>
  messages.map(message =>
    message.severity === 2 && message.fatal !== true ? { ...message, severity: 1 } : message,
  );

/**
 * Wraps the JSON files' own processor rather than replacing it, because a file takes one processor.
 *
 * @param {import('eslint').Linter.Processor} [inner] The processor the file type already takes.
 *
 * @returns {import('eslint').Linter.Processor} A processor reporting nothing above a warning in an
 *   ignored file.
 */
const warningProcessor = ({
  postprocess = messages => messages.flat(),
  preprocess = text => [text],
} = {}) => ({
  meta: { name: 'larder/local-files' },
  postprocess: (messages, filename) => {
    const reported = postprocess(messages, filename);
    return isIgnoredByGit(filename) ? asWarnings(reported) : reported;
  },
  preprocess,
  supportsAutofix: true,
});

/**
 * Defines the configuration that reports every finding in a local file as a warning, so the editor
 * and a direct ESLint run mark a local file without failing on it.
 *
 * A local file is on no branch, so nothing in it can fail a pull request.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    files: [...LintableLocalFilePatterns],
    processor: warningProcessor(),
  },
  {
    files: LintableLocalFilePatterns.flatMap(pattern => [
      [pattern, '**/*.json'],
      [pattern, '**/*.jsonc'],
    ]),
    processor: warningProcessor(jsonPlugin.processors.json),
  },
];
