import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { isLocalPath } from '@tooling/github/git';
import { LocalFindingsHeading } from '@tooling/lib/local-files';

import type { Linter } from 'eslint';

export interface LintFlags {
  readonly cache: boolean;
  readonly fix: boolean;
  /**
   * The formatter the committed files' results are written with.
   */
  readonly format: string;
  /**
   * The file the committed files' results are written to, or null to print them.
   */
  readonly outputFile: null | string;
  /**
   * Whether only errors are reported, and only rules set to `error` run.
   */
  readonly quiet: boolean;
}

const Switches = ['--cache', '--fix', '--quiet'] as const;

const ValueFlags = ['--format', '--output-file'] as const;

const IsErrorSeverity = {
  0: false,
  1: false,
  2: true,
} as const satisfies Record<Linter.Severity, boolean>;

/**
 * Defines the formatter a lint command writes the committed files' results with where no
 * `--format` is given, by absolute path.
 *
 * ESLint's formatter loader reads a name holding a `/` but no scope as a path, and rewrites a
 * scoped package name to `@scope/eslint-formatter-…`, so the default is an absolute path rather
 * than a package name.
 */
const DigestFormatterPath = fileURLToPath(
  new URL('../../formatter/formatter.mts', import.meta.url),
);

const isSwitch = (arg: string): arg is (typeof Switches)[number] =>
  Switches.includes(arg as (typeof Switches)[number]);

const isValueFlag = (arg: string): arg is (typeof ValueFlags)[number] =>
  ValueFlags.includes(arg as (typeof ValueFlags)[number]);

/**
 * Reads a lint command's arguments into the behavior they turn on.
 *
 * @throws {TypeError}
 *   If an argument is not one of the accepted flags, or a flag taking a value ends the line.
 *
 * @returns {LintFlags} The behavior the arguments turn on, every flag left out at its default.
 */
export const parseLintArguments = (args: readonly string[]): LintFlags => {
  const switches = new Set<string>();
  const values = new Map<string, string>();
  let pending: null | string = null;
  for (const arg of args) {
    if (pending !== null) {
      values.set(pending, arg);
      pending = null;
    } else if (isSwitch(arg)) {
      switches.add(arg);
    } else if (isValueFlag(arg)) {
      pending = arg;
    } else {
      const accepted = [...Switches, ...ValueFlags].join(', ');
      throw new TypeError(`Unknown argument '${arg}'; the flags are ${accepted}.`);
    }
  }
  if (pending !== null) {
    throw new TypeError(`${pending} takes a value, and none followed it.`);
  }
  return {
    cache: switches.has('--cache'),
    fix: switches.has('--fix'),
    format: values.get('--format') ?? DigestFormatterPath,
    outputFile: values.get('--output-file') ?? null,
    quiet: switches.has('--quiet'),
  };
};

export interface RunLintOptions extends LintFlags {
  /**
   * The directory the patterns resolve against, whose configuration ESLint loads.
   */
  readonly cwd: string;
  readonly patterns: readonly string[];
}

/**
 * Lints the patterns and reports the results, the local files' findings printed under a heading of
 * their own.
 *
 * A local file is on no branch, so nothing found in it can fail a pull request, and it never fails
 * the command either.
 *
 * An errors-only run keeps its own cache file: `--quiet` reaches ESLint as a rule filter, which is
 * no part of ESLint's cache key, so a quiet run and a full run sharing one file would replay each
 * other's results.
 *
 * @returns {Promise<number>} The exit status: 1 where a committed file has an error, otherwise 0.
 */
export const runLint = async ({
  cache,
  cwd,
  fix,
  format,
  outputFile,
  patterns,
  quiet,
}: RunLintOptions): Promise<number> => {
  const eslint = new ESLint({
    cache,
    cacheLocation: quiet ? '.eslintcache.errors' : '.eslintcache',
    cacheStrategy: 'content',
    cwd,
    errorOnUnmatchedPattern: false,
    fix,
    ruleFilter: ({ severity }) => !quiet || IsErrorSeverity[severity],
    warnIgnored: false,
  });
  const results = await eslint.lintFiles([...patterns]);
  if (fix) {
    await ESLint.outputFixes(results);
  }
  const root = workTreeRootOf(cwd);
  const isLocal = (result: ESLint.LintResult): boolean =>
    isLocalPath(relative(root, result.filePath), { cwd: root });
  const shown = quiet ? ESLint.getErrorResults(results) : results;
  const committed = shown.filter(result => !isLocal(result));
  const local = shown.filter(result => isLocal(result));
  const report = await (await eslint.loadFormatter(format)).format(committed);
  if (outputFile === null) {
    process.stdout.write(report);
  } else {
    const target = resolve(cwd, outputFile);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, report);
  }
  if (local.some(result => result.messages.length > 0)) {
    const localReport = await (await eslint.loadFormatter('stylish')).format(local);
    process.stdout.write(`\n${LocalFindingsHeading}\n${localReport}`);
  }
  return committed.some(result => result.errorCount > 0) ? 1 : 0;
};
