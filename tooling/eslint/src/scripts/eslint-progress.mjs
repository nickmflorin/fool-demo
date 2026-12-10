/**
 * Runs the ESLint CLI while printing each file as ESLint lints or fixes it, and after a `--fix`
 * pass lists the files the pass rewrote. ESLint's own output and exit code pass through unchanged.
 *
 * ESLint exposes no public per-file progress hook, so the feed is read from its internal
 * `eslint:linter` debug log. That is not a documented API, which is why this is for local
 * development and never for CI.
 *
 * The feed's verb comes from `ESLINT_PROGRESS_LABEL`, `linting` when unset; its window from
 * `ESLINT_PROGRESS_MAX_LINES`, 10 when unset; and `ESLINT_PROGRESS_QUIET=1` suppresses it, leaving
 * only the rewritten-file summary.
 *
 * Arguments:
 * - `<eslint argument>…`: forwarded to ESLint verbatim; positional paths are the files to lint,
 *   and `.` when none is named.
 * - `--type-aware`: keeps the auto-fixable type-aware rules in a format-only config.
 * - `--scope <tier>`: prints the rules the tier `edit-safe`, `program-free` or `type-aware` runs
 *   for the workspace, instead of running ESLint.
 *
 * @example
 * yarn workspace api eslint:format:fast src/app.module.ts src/main.ts
 *
 * @example
 * yarn workspace api eslint:format:fast --type-aware
 *
 * @example
 * yarn workspace api eslint:format:fast --scope program-free
 */
import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

import { RuleTiers } from '../agents/rule-scope.mts';
import { collectRuleMeta, enabledRules, requiresProgram } from '../support/dev/rule-meta.mts';
import { tierPostures, toTierConfig } from '../support/dev/tier-config.mts';

const LintingMarker = 'eslint:linter Linting code for ';

/**
 * Defines the verb shown in front of each file in the progress feed, set by the consuming script so
 * a formatting pass reads differently from a linting pass.
 */
const ProgressLabel = process.env.ESLINT_PROGRESS_LABEL ?? 'linting';

const BoldYellow = '[1;33m';
const ResetStyle = '[0m';

const BoldDarkGray = '[1;90m';

const GreenCheckMark = '✅';

/**
 * Defines the progress label rendered in bold yellow, applied only when stderr is an interactive
 * terminal and 'NO_COLOR' is unset so piped or redirected output stays plain text.
 */
const StyledLabel =
  process.stderr.isTTY && !process.env.NO_COLOR
    ? `${BoldYellow}${ProgressLabel}${ResetStyle}`
    : ProgressLabel;

/**
 * Defines the maximum number of recently processed files shown in the live progress window when
 * stderr is an interactive terminal. Older entries scroll out of the window so the terminal does
 * not grow without bound during a large pass.
 */
const MaxVisibleFiles = Number.parseInt(process.env.ESLINT_PROGRESS_MAX_LINES ?? '', 10) || 10;

/**
 * Defines whether the progress feed is rendered as an in-place window that rewrites itself, which
 * requires stderr to be an interactive terminal. When stderr is piped or redirected, each file is
 * instead appended on its own line so the captured output remains a complete, scrollable log.
 */
const RendersInPlaceWindow = process.stderr.isTTY === true;

/**
 * Defines whether the per-file progress feed is suppressed entirely, leaving only passthrough
 * stderr and the end-of-run changed-file summary. A non-interactive caller (an agent, a script
 * capturing output) that only needs the outcome sets 'ESLINT_PROGRESS_QUIET=1', because the feed
 * exists to prove liveness to a human watching a terminal, and in a captured log it buries the
 * summary under one line per file processed.
 */
const IsQuiet = process.env.ESLINT_PROGRESS_QUIET === '1';

const ClearToScreenEnd = '[0J';

/**
 * Defines the wrapper-only flag that opts a formatting run into type-aware mode. It is not an
 * ESLint flag, so the wrapper strips it from the forwarded arguments.
 */
const TypeAwareFlag = '--type-aware';

const IsTypeAware = process.argv.slice(2).includes(TypeAwareFlag);

/**
 * Defines the wrapper-only flag that prints the rules a tier runs for the workspace the wrapper is
 * invoked in, instead of running ESLint. It takes one of the rule-scope tiers as its value and
 * reads the workspace's own `eslint.config.mjs`, so the listing is the derivation the check runner
 * performs rather than a copy of it.
 */
const ScopeFlag = '--scope';

/**
 * Defines the tier named after {@link ScopeFlag}, or null when the flag is absent.
 */
const ScopeTier = (() => {
  const args = process.argv.slice(2);
  const index = args.indexOf(ScopeFlag);
  if (index === -1) {
    return null;
  }
  const tier = args[index + 1];
  if (!RuleTiers.includes(tier)) {
    process.stderr.write(`${ScopeFlag} takes one of: ${RuleTiers.join(', ')}\n`);
    process.exit(2);
  }
  return tier;
})();

/**
 * Defines the ESLint options that consume the argument after them, so that argument is never
 * mistaken for a positional path. An option written in its `--option=value` form carries its value
 * inline and needs no entry.
 */
const ValueOptions = [
  '-c',
  '--config',
  '--ext',
  '--global',
  '--parser',
  '--parser-options',
  '--plugin',
  '--rule',
  '--fix-type',
  '--ignore-pattern',
  '--stdin-filename',
  '--max-warnings',
  '-o',
  '--output-file',
  '-f',
  '--format',
  '--report-unused-disable-directives-severity',
  '--report-unused-inline-configs',
  '--cache-file',
  '--cache-location',
  '--cache-strategy',
  '--suppress-rule',
  '--suppressions-location',
  '--print-config',
  '--flag',
  '--concurrency',
];

/**
 * @param {string[]} args The arguments being forwarded to ESLint.
 *
 * @returns {boolean} Whether a path is among them.
 */
const hasPositionalPath = args =>
  args.some(
    (arg, index) =>
      !arg.startsWith('-') && (index === 0 || !ValueOptions.includes(args[index - 1])),
  );

/**
 * @param {string[]} args The arguments being forwarded to ESLint.
 *
 * @returns {string[]} The arguments, with '.' appended where nothing else names a target.
 */
const withDefaultTarget = args => (hasPositionalPath(args) ? args : [...args, '.']);

/**
 * A type-aware run keeps its own cache file, because the two modes resolve different
 * configurations, and ESLint discards a cached result whenever the configuration that produced it
 * changes, so sharing one cache file would have each mode wipe out the other's cache every time
 * the flag is toggled.
 *
 * @param {string[]} args The arguments being forwarded to ESLint.
 *
 * @returns {string[]} The arguments with any '--cache-location' value suffixed.
 */
const withTypeAwareCacheLocation = args =>
  args.map((arg, index) => {
    if (args[index - 1] === '--cache-location' || arg.startsWith('--cache-location=')) {
      return `${arg}.type-aware`;
    }
    return arg;
  });

const ForwardedArgs = withDefaultTarget(
  IsTypeAware
    ? withTypeAwareCacheLocation(process.argv.slice(2).filter(arg => arg !== TypeAwareFlag))
    : process.argv.slice(2),
);

/**
 * @param {import('../agents/rule-scope.mts').RuleTier} tier The tier to list.
 */
const printScope = async tier => {
  const { default: config } = await import(pathToFileURL(resolve('eslint.config.mjs')).href);
  const source = enabledRules(config);
  const tierRules = enabledRules(toTierConfig(config, tier));
  const postures = tierPostures(config, tier);
  const metaById = collectRuleMeta(config);
  const deferred = [...source].filter(
    ruleId => !tierRules.has(ruleId) && requiresProgram(metaById.get(ruleId)),
  );
  process.stdout.write(`${tier}: ${tierRules.size} rule(s), no type program\n`);
  for (const ruleId of [...tierRules].sort()) {
    process.stdout.write(`  ${postures.get(ruleId) ?? 'report'}  ${ruleId}\n`);
  }
  if (deferred.length > 0) {
    process.stdout.write('\nleft to a request, because they need a program:\n');
    for (const ruleId of deferred.sort()) {
      process.stdout.write(`  ${ruleId}\n`);
    }
  }
};

if (ScopeTier !== null) {
  await printScope(ScopeTier);
  process.exit(0);
}

/**
 * Defines the ESLint child process, launched through 'yarn exec' so the binary resolves exactly as
 * the package scripts resolve it, from whichever workspace this wrapper is invoked in. Only the
 * 'eslint:linter' debug namespace is enabled, to keep the stream limited to the per-file markers
 * this wrapper rewrites.
 */
const child = spawn('yarn', ['exec', 'eslint', ...ForwardedArgs], {
  env: Object.assign(
    {},
    process.env,
    { DEBUG: 'eslint:linter' },
    IsTypeAware ? { ESLINT_FORMAT_TYPE_AWARE: '1' } : {},
  ),
  stdio: ['inherit', 'inherit', 'pipe'],
});

/**
 * Defines whether the wrapper tracks the files rewritten by the run, which is only meaningful when
 * ESLint is invoked with '--fix'. For a lint-only pass nothing is written, so the tracking and its
 * per-file 'statSync' calls are skipped entirely.
 */
const CollectsChangedFiles = ForwardedArgs.includes('--fix');

/**
 * Defines the 'mtime:size' signature of each file ESLint has processed, by absolute path, captured
 * the first time the file was seen so it predates ESLint's end-of-run '--fix' write.
 */
const fileSnapshots = new Map();

const recentPaths = [];
let renderedLineCount = 0;
let lastReportedPath = null;

const snapshotFile = absolutePath => {
  if (!CollectsChangedFiles || fileSnapshots.has(absolutePath)) {
    return;
  }
  try {
    const stats = statSync(absolutePath);
    fileSnapshots.set(absolutePath, `${stats.mtimeMs}:${stats.size}`);
  } catch {
    // A path ESLint reports may be virtual or removed mid-run and so cannot be compared; skip it.
  }
};

/**
 * A changed signature is a precise signal of a rewrite, because ESLint writes a file only when its
 * fixed content differs from the original.
 *
 * @returns {string[]} The repository-relative paths of the rewritten files, sorted alphabetically.
 */
const collectChangedFiles = () => {
  const changed = [];
  for (const [absolutePath, signature] of fileSnapshots) {
    try {
      const stats = statSync(absolutePath);
      if (`${stats.mtimeMs}:${stats.size}` !== signature) {
        changed.push(relative(process.cwd(), absolutePath));
      }
    } catch {
      // A file present at snapshot time but unreadable now cannot be reported as changed; skip it.
    }
  }
  return changed.sort();
};

/**
 * A fix pass that changed nothing still prints its zero-change line, so "the pass converged" and
 * "the pass never ran" are distinguishable from the output alone, which is the signal a caller
 * polling for convergence needs.
 */
const writeChangedSummary = () => {
  if (!CollectsChangedFiles) {
    return;
  }
  const changed = collectChangedFiles();
  const heading =
    changed.length === 0
      ? `no files changed from ${ProgressLabel}`
      : `(${changed.length}) files changed from ${ProgressLabel}`;
  const styledHeading =
    process.stderr.isTTY && !process.env.NO_COLOR
      ? `${BoldDarkGray}${heading}${ResetStyle}`
      : heading;
  if (changed.length === 0) {
    process.stderr.write(`\n${GreenCheckMark} ${styledHeading}\n`);
    return;
  }
  const list = changed.map((path, index) => `  ${index + 1}. ${path}`).join('\n');
  process.stderr.write(`\n${GreenCheckMark} ${styledHeading}\n${list}\n`);
};

/**
 * The rendered '<label> <path>' line must fit within the terminal width on a single physical row,
 * which keeps the cursor arithmetic in {@link renderProgressWindow} correct when a path would
 * otherwise wrap onto a second row. The leading portion is replaced with an ellipsis so the file
 * name, the most useful part, stays visible.
 *
 * @param {string} relativePath The repository-relative path to fit.
 *
 * @returns {string} The path, truncated from the left with an ellipsis when it would overflow.
 */
const fitPathToWidth = relativePath => {
  const available = (process.stderr.columns ?? 80) - ProgressLabel.length - 1;
  if (available <= 1 || relativePath.length <= available) {
    return relativePath;
  }
  return `…${relativePath.slice(relativePath.length - available + 1)}`;
};

const renderProgressWindow = () => {
  const moveToWindowStart = renderedLineCount > 0 ? `[${renderedLineCount}A` : '';
  const lines = recentPaths.map(path => `${StyledLabel} ${fitPathToWidth(path)}`).join('\n');
  process.stderr.write(`${moveToWindowStart}${ClearToScreenEnd}${lines}\n`);
  renderedLineCount = recentPaths.length;
};

const clearProgressWindow = () => {
  if (renderedLineCount > 0) {
    process.stderr.write(`[${renderedLineCount}A${ClearToScreenEnd}`);
    renderedLineCount = 0;
  }
};

/**
 * @param {string} relativePath The repository-relative path of the file ESLint just processed.
 */
const reportFile = relativePath => {
  if (IsQuiet) {
    return;
  }
  if (!RendersInPlaceWindow) {
    process.stderr.write(`${StyledLabel} ${relativePath}\n`);
    return;
  }
  recentPaths.push(relativePath);
  if (recentPaths.length > MaxVisibleFiles) {
    recentPaths.shift();
  }
  renderProgressWindow();
};

const stderrLines = createInterface({ input: child.stderr });
stderrLines.on('line', line => {
  const markerIndex = line.indexOf(LintingMarker);
  if (markerIndex !== -1) {
    const filePath = line.slice(markerIndex + LintingMarker.length).replace(/ \(pass \d+\)$/, '');
    snapshotFile(filePath);
    if (filePath !== lastReportedPath) {
      lastReportedPath = filePath;
      reportFile(relative(process.cwd(), filePath));
    }
    return;
  }
  if (line.includes('eslint:linter')) {
    return;
  }
  clearProgressWindow();
  process.stderr.write(`${line}\n`);
});

/**
 * Defines ESLint's exit code, captured on the child's 'close' event but not acted on until stderr
 * has also fully drained. ESLint prints a fatal error (exit code 2) to stderr immediately before it
 * exits, so exiting the moment the child closes would race that output: any stderr still buffered
 * in the pipe and not yet emitted as a 'line' would be discarded, leaving a bare exit 2 with no
 * error shown.
 *
 * A child killed by a signal closes with a null code; that maps to failure, because a run that
 * never finished (an OOM kill of the type-aware program being the realistic case) has verified
 * nothing and must not read as a clean pass.
 */
let childExitCode = null;
let isStderrDrained = false;

/**
 * Sets {@link process.exitCode} rather than calling {@link process.exit}, so buffered stdout/stderr
 * writes flush before the process exits instead of being truncated.
 */
const finalize = () => {
  if (childExitCode === null || !isStderrDrained) {
    return;
  }
  writeChangedSummary();
  process.exitCode = childExitCode;
};

stderrLines.on('close', () => {
  isStderrDrained = true;
  finalize();
});

child.on('error', error => {
  process.stderr.write(`Failed to run ESLint: ${error.message}\n`, () => process.exit(1));
});
child.on('close', code => {
  childExitCode = code ?? 1;
  finalize();
});
