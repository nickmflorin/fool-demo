import { spawnSync } from 'node:child_process';

import { Command } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';

import type { ILibraryCompilation, IRepository } from '../../../model/index.mts';

import {
  FastLibraryCompileCommand,
  LibraryCompileCommand,
  LibraryCompileMode,
  LibraryCompileReasonLabels,
  OnlyLibraryCompileFlag,
  WorkspaceCompileScript,
} from '../../../model/index.mts';

/**
 * Defines the part of an {@link IRepository} that the library compile uses, the checkout root
 * included.
 */
export interface CompileRepository extends Pick<IRepository, 'root'> {
  readonly libraries: Pick<ILibraryCompilation, 'compile' | 'selection'>;
}

/**
 * Defines the runner that executes one compile command in a directory and answers with the
 * command's exit status.
 */
export type CompileRunner = (
  command: readonly string[],
  options: { readonly cwd: string },
) => number;

/**
 * Defines the library compile's command line, as {@link parseCompileArguments} reads it.
 */
export interface CompileArguments {
  readonly fast: boolean;
  readonly list: boolean;
  readonly mode: LibraryCompileMode;
  readonly scopes: readonly string[];
}

/**
 * Defines what {@link main} runs against: the repository, the clock, and the runner a caller may
 * replace.
 */
export interface CompileCollaborators {
  readonly now: () => number;
  readonly repository: CompileRepository;
  readonly runner?: CompileRunner;
}

/**
 * Runs a compile command as a child process whose output goes straight to this process's own, and
 * returns its exit status, or 1 where the child was killed by a signal or never started.
 */
export const spawnCompileRunner: CompileRunner = ([program, ...args], { cwd }) =>
  spawnSync(program, args, { cwd, stdio: 'inherit' }).status ?? 1;

/**
 * Defines the command-line flags of the library compile.
 */
export const CompileOption = Object.freeze({
  All: '--all',
  Fast: '--fast',
  List: '--list',
  Only: OnlyLibraryCompileFlag,
} as const);

export type CompileOption = (typeof CompileOption)[keyof typeof CompileOption];

const CommandName = 'libs:compile';

const CompileLibsCommand = Command.named(CommandName)
  .argument('[scopes...]', 'the workspaces whose libraries are in scope')
  .option(CompileOption.Fast, 'run the fast compile script of each library')
  .option(CompileOption.All, 'compile every library in scope, built ones included')
  .option(CompileOption.List, 'print the libraries in scope and compile nothing')
  .option(CompileOption.Only, 'compile the named libraries alone, built ones included')
  .helpOption(false)
  .allowUnknownOption();

const OptionsUsage = Object.values(CompileOption)
  .map(option => `[${option}]`)
  .join(' ');

const Usage = `Usage: ${OptionsUsage} [<workspace>...]`;

interface CompileModeFlags {
  readonly all: boolean;
  readonly list: boolean;
  readonly only: boolean;
}

const compileModeOf = ({ all, list, only }: CompileModeFlags): LibraryCompileMode => {
  if (only) {
    return LibraryCompileMode.Only;
  }
  if (all || list) {
    return LibraryCompileMode.All;
  }
  return LibraryCompileMode.Planned;
};

/**
 * Parses the library compile's command line, or returns the usage message where it names an option
 * other than `--fast`, `--all`, `--list` and `--only`, or combines `--all` with `--only`.
 */
export const parseCompileArguments = (argv: readonly string[]): CompileArguments | string => {
  const { data, error } = CompileLibsCommand.parseArguments(argv);
  /* istanbul ignore if -- with help off and unknown options allowed, commander reports no error */
  if (error !== undefined) {
    return error.message;
  }
  const unknown = data.positionals[0].find(argument => argument.startsWith('-'));
  if (unknown !== undefined) {
    return `Unknown option ${unknown}. ${Usage}`;
  }
  if (data.options.all === true && data.options.only === true) {
    return `${CompileOption.All} and ${CompileOption.Only} cannot be combined. ${Usage}`;
  }
  const list = data.options.list === true;
  return {
    fast: data.options.fast === true,
    list,
    mode: compileModeOf({ all: data.options.all === true, list, only: data.options.only === true }),
    scopes: data.positionals[0],
  };
};

/**
 * Compiles the libraries in scope that are unbuilt or stale and every one with a compiled
 * dependency that the same run recompiles or whose emit changed after it was compiled, or every
 * library in scope with `--all`, or exactly the named libraries, built or not, with `--only`, in
 * dependency order, stopping at the first compile that fails. Each compile that succeeds stamps the
 * library's emit. With `--list` it prints the name of every library in scope on one line and
 * compiles nothing, and `--only` narrows those names to the named libraries.
 *
 * Under `--only` it compiles nothing where a compiled dependency of a named library is not named
 * and not built from current sources: it names those dependencies and the command that compiles
 * them. `--list` is not held back by them.
 *
 * A library selected only for a dependency or a stale one has its build-info deleted first, so its
 * compile is a full rebuild, and so has one with a compiled dependency the run has already
 * compiled, except under `--only`, where a current named library is rebuilt in full only where the
 * plan over its dependency closure would rebuild it. Each library it compiles first has the
 * compiled modules, declarations and source maps that no current source produces deleted, and
 * where it held any, its build-info too.
 *
 * Except under `--all`, it first prints one line, `<name>: <reason>`, for each library it compiles,
 * apart from a current library under `--only`. Outside `--only`, a muted count of the libraries in
 * scope that are already built from current sources follows. A heading precedes each compile. Where
 * no library is selected it prints a single success line.
 *
 * The leftover output is deleted before every compile because `tsc -b` never removes it and skips a
 * project it finds up to date, so a checkout already holding leftovers would otherwise keep them.
 *
 * @returns {number}
 *   The exit status: 1 where the command line is invalid, a scope names no workspace, a scope
 *   under `--only` names a workspace that compiles nothing, a compiled dependency under `--only`
 *   is neither named nor built from current sources, a selected library declares no compile script
 *   or a compile fails, otherwise 0, with `--list` included.
 */
export const main = (
  argv: readonly string[],
  { now, repository, runner = spawnCompileRunner }: CompileCollaborators,
): number => {
  const parsed = parseCompileArguments(argv);
  if (typeof parsed === 'string') {
    stdout.error(parsed);
    return 1;
  }
  const selection = repository.libraries.selection({ mode: parsed.mode, scopes: parsed.scopes });
  if (selection.error !== undefined) {
    stdout.error(selection.error.message);
    return 1;
  }
  if (parsed.list) {
    stdout.write(selection.data.inScope.map(library => library.name).join(' '));
    return 0;
  }
  const script = parsed.fast ? WorkspaceCompileScript.CompileFast : WorkspaceCompileScript.Compile;

  const missing = selection.data.steps.flatMap(({ library }) =>
    library.scripts.has(script) ? [] : [library.name],
  );
  if (missing.length > 0) {
    stdout.error(
      `Cannot compile: ${missing.join(', ')} ` +
        `declare${missing.length === 1 ? 's' : ''} no "${script}" script.`,
    );
    return 1;
  }
  const outdated = selection.data.outdatedDependencies.map(library => library.name);
  if (outdated.length > 0) {
    const command = [parsed.fast ? FastLibraryCompileCommand : LibraryCompileCommand, ...outdated];
    stdout.error(
      `Cannot compile: ${OnlyLibraryCompileFlag} does not compile ${outdated.join(', ')}, ` +
        `which ${outdated.length === 1 ? 'is' : 'are'} not built from current sources. ` +
        `Compile ${outdated.length === 1 ? 'it' : 'them'} with: ${command.join(' ')}`,
    );
    return 1;
  }
  if (selection.data.steps.length === 0) {
    stdout.success('Every compiled library in scope is built from its current sources');
    return 0;
  }

  for (const { library, reason } of selection.data.steps) {
    if (reason !== null) {
      stdout.write(`${library.name}: ${LibraryCompileReasonLabels[reason]}`);
    }
  }
  const current = selection.data.inScope.length - selection.data.steps.length;
  if (current > 0) {
    stdout.muted(
      `Already built from current sources: ${current} ${current === 1 ? 'library' : 'libraries'}`,
    );
  }

  for (const [index, step] of selection.data.steps.entries()) {
    stdout.heading(`Compiling ${step.library.name} (${index + 1}/${selection.data.steps.length})`);
    const status = repository.libraries.compile(step, {
      now,
      run: () => runner(step.library.compileCommand(script), { cwd: repository.root }),
    });
    if (status !== 0) {
      const remaining = selection.data.steps.slice(index + 1).map(pending => pending.library.name);
      stdout.error(
        `Compile of ${step.library.name} failed (exit ${status}); ` +
          (remaining.length === 0
            ? 'nothing else was pending'
            : `not compiled: ${remaining.join(', ')}`),
      );
      return 1;
    }
  }
  return 0;
};
