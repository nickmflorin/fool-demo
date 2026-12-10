import { homedir } from 'node:os';
import { isAbsolute, resolve } from 'node:path';

import type { ShellToken } from './tokens.mts';

import { ShellStatement } from './statement.mts';
import { roughTokensOf, shellScanOf, TokenKind, unclosedQuoteOf } from './tokens.mts';
import { innermostOf } from './wrappers.mts';

const DefaultMaxDepth = 3;

const HomeDirectory = '~';

const PreviousDirectory = '-';

const EndOfOptions = '--';

const CdOptionPattern = /^-[LPe@]+$/;

const VariableReferencePattern = /\$(?:\{[A-Za-z_]\w*\}|[A-Za-z_]\w*)/g;

const ReferenceDelimiterPattern = /[${}]/g;

const NotExpandablePattern = /[$`]/;

const AssignmentPattern = /^([A-Za-z_]\w*)(\+?)=/;

/**
 * Defines the run of text with no whitespace at the end of a string, where the word holding an
 * unclosed quote begins.
 *
 * Bash joins a quote to the characters directly before it into one word, so the unread tail starts
 * at that word rather than at the quote.
 */
const LastWordPattern = /\S*$/;

const AssignmentOperatorPattern = /\+?=$/;

/**
 * Defines the directory a command runs in, and whether the command itself makes it known.
 */
export interface ShellPlacement {
  /**
   * The directory, or a placeholder path resolved from the unexpanded operand where
   * {@link ShellPlacement.placed} is false.
   */
  readonly directory: string;
  /**
   * Whether the directory is known from the command, rather than reached through an operand that
   * cannot be expanded, such as a variable the command never assigns.
   */
  readonly placed: boolean;
}

/**
 * Defines one command a shell command runs, with the directory, assignments and standard input it
 * runs with.
 */
export interface ShellRun extends ShellPlacement {
  readonly assignments: readonly string[];
  readonly depth: number;
  readonly directoryChangedBy: null | string;
  /**
   * The placement an operand naming a directory moves a given placement to, read with the variables
   * assigned before this run, so an option such as git's `-C`, `--work-tree` or `--git-dir`
   * resolves as `cd` would.
   */
  readonly moved: (placement: ShellPlacement, operand: null | string) => ShellPlacement;
  readonly stdin: null | string;
  /**
   * Whether the run comes from a statement cut at the wrapper depth cap, so its words are the ones
   * reached at the cap rather than a command that runs.
   */
  readonly truncated: boolean;
  readonly words: readonly string[];
}

/**
 * Defines where {@link ShellCommand.runs} starts reading a command and how far it unwraps it.
 */
export interface ShellRunsOptions {
  readonly cwd: string;
  /**
   * The number of wrapper and command substitution levels read through, past which a wrapped
   * statement yields one {@link ShellRun.truncated} run rather than none.
   *
   * @default 3
   */
  readonly maxDepth?: number;
}

type ShellVariables = ReadonlyMap<string, null | string>;

interface PlacementMoveOptions {
  readonly operand: null | string;
  readonly variables: ShellVariables;
}

interface RunScope {
  readonly assignments: readonly string[];
  readonly changedBy: null | string;
  readonly depth: number;
  readonly maxDepth: number;
  readonly place: ShellPlacement;
  readonly stdin: null | string;
  readonly variables: ShellVariables;
}

interface DirectoryState {
  changedBy: null | string;
  exported: readonly string[];
  place: ShellPlacement;
  previous: null | ShellPlacement;
  readonly stack: ShellPlacement[];
  readonly variables: Map<string, null | string>;
}

const expandHome = (path: string): string =>
  path === HomeDirectory || path.startsWith(`${HomeDirectory}/`)
    ? `${homedir()}${path.slice(1)}`
    : path;

const expandedOf = (word: string, variables: ShellVariables): null | string => {
  const expanded = word.replace(
    VariableReferencePattern,
    reference => variables.get(reference.replace(ReferenceDelimiterPattern, '')) ?? reference,
  );
  return NotExpandablePattern.test(expanded) ? null : expanded;
};

const StepKind = Object.freeze({
  Close: 'close',
  Open: 'open',
  Statement: 'statement',
} as const);

type ShellStep =
  | {
      readonly kind: typeof StepKind.Close | typeof StepKind.Open;
      readonly piped?: never;
      readonly statement?: never;
    }
  | {
      readonly kind: typeof StepKind.Statement;
      readonly piped: boolean;
      readonly statement: ShellStatement;
    };

const PipeOperator = '|';

const statementStepsOf = (group: readonly ShellToken[], piped: boolean): ShellStep[] => {
  const statement = ShellStatement.of(group);
  return statement.isEmpty ? [] : [{ kind: StepKind.Statement, piped, statement }];
};

const subshellStepsOf = (separator: string): ShellStep[] => {
  if (separator === '(') {
    return [{ kind: StepKind.Open }];
  }
  return separator === ')' ? [{ kind: StepKind.Close }] : [];
};

const stepsIn = (tokens: readonly ShellToken[]): ShellStep[] => {
  const steps: ShellStep[] = [];
  let group: ShellToken[] = [];
  let pipedIn = false;
  for (const token of tokens) {
    if (token.kind !== TokenKind.Separator) {
      group.push(token);
      continue;
    }
    token.kind satisfies typeof TokenKind.Separator;
    const pipedOut = token.text === PipeOperator;
    steps.push(...statementStepsOf(group, pipedIn || pipedOut), ...subshellStepsOf(token.text));
    group = [];
    pipedIn = pipedOut;
  }
  return [...steps, ...statementStepsOf(group, pipedIn)];
};

const snapshotOf = (state: DirectoryState): DirectoryState => ({
  ...state,
  stack: [...state.stack],
  variables: new Map(state.variables),
});

interface StatementContext {
  readonly scope: RunScope;
  readonly state: DirectoryState;
}

interface StepWalk extends StatementContext {
  readonly outerStates: DirectoryState[];
  readonly runs: ShellRun[];
}

const roughLineTokensOf = (text: string): ShellToken[] =>
  text
    .split('\n')
    .flatMap((line, index) =>
      index === 0
        ? roughTokensOf(line)
        : [{ kind: TokenKind.Separator, text: '\n' }, ...roughTokensOf(line)],
    );

/**
 * Splits a command the shell would reject line by line on whitespace, keeping the text from the
 * word holding an unclosed quote onward as one word.
 *
 * A whitespace split alone reads `git commit -m "docs: --no-verify` as a commit passing
 * `--no-verify`, which denies the commit for a flag inside its own message.
 */
const fallbackTokensOf = (text: string): ShellToken[] => {
  const quote = unclosedQuoteOf(text);
  if (quote === null) {
    return roughLineTokensOf(text);
  }
  const wordStart = text.slice(0, quote).search(LastWordPattern);
  return [
    ...roughLineTokensOf(text.slice(0, wordStart)),
    { kind: TokenKind.Word, text: text.slice(wordStart) },
  ];
};

const placementFrom = (
  place: ShellPlacement,
  { operand, variables }: PlacementMoveOptions,
): ShellPlacement => {
  const expanded = operand === null ? null : expandedOf(operand, variables);
  if (expanded === null) {
    return { directory: resolve(place.directory, expandHome(operand ?? '.')), placed: false };
  }
  const target = expandHome(expanded);
  return {
    directory: resolve(place.directory, target),
    placed: place.placed || isAbsolute(target),
  };
};

const locationOf = (
  state: DirectoryState,
): Pick<ShellRun, 'directory' | 'directoryChangedBy' | 'moved' | 'placed'> => {
  const variables = new Map(state.variables);
  return {
    directory: state.place.directory,
    directoryChangedBy: state.changedBy,
    moved: (placement, operand) => placementFrom(placement, { operand, variables }),
    placed: state.place.placed,
  };
};

const persistentAssignmentsOf = (statement: ShellStatement): readonly string[] => {
  switch (statement.name) {
    case 'export':
      return statement.commandWords.slice(1);
    case null:
      return statement.assignments;
    default:
      return statement.commandWords.every(word => AssignmentPattern.test(word))
        ? [...statement.assignments, ...statement.commandWords]
        : [];
  }
};

const recordAssignment = (state: DirectoryState, word: string): void => {
  const match = AssignmentPattern.exec(word);
  if (match === null) {
    return;
  }
  const value = expandedOf(word.slice(match[0].length), state.variables);
  state.variables.set(
    match[0].replace(AssignmentOperatorPattern, ''),
    match.at(2) === '' && value !== null ? expandHome(value) : null,
  );
};

const recordVariables = (state: DirectoryState, statement: ShellStatement): void => {
  if (statement.name === 'unset') {
    for (const name of statement.commandWords.slice(1)) {
      state.variables.delete(name);
    }
    return;
  }
  for (const word of persistentAssignmentsOf(statement)) {
    recordAssignment(state, word);
  }
};

const recordExports = (state: DirectoryState, statement: ShellStatement): void => {
  if (statement.name === 'export') {
    state.exported = [
      ...state.exported,
      ...statement.commandWords.slice(1).filter(word => AssignmentPattern.test(word)),
    ];
  }
};

const pushedPlacement = (state: DirectoryState, target: string | undefined): ShellPlacement => {
  if (target !== undefined) {
    state.stack.push(state.place);
    return placementFrom(state.place, { operand: target, variables: state.variables });
  }
  const top = state.stack.pop();
  if (top === undefined) {
    return state.place;
  }
  state.stack.push(state.place);
  return top;
};

const changedPlacement = (state: DirectoryState, target: string | undefined): ShellPlacement => {
  if (target !== PreviousDirectory) {
    return placementFrom(state.place, {
      operand: target ?? HomeDirectory,
      variables: state.variables,
    });
  }
  return (
    state.previous ?? {
      directory: resolve(state.place.directory, PreviousDirectory),
      placed: false,
    }
  );
};

const cdTargetOf = (operands: readonly string[]): string | undefined => {
  const operand = operands.at(0);
  if (operand === EndOfOptions) {
    return operands.at(1);
  }
  return operand !== undefined && CdOptionPattern.test(operand)
    ? cdTargetOf(operands.slice(1))
    : operand;
};

const movedPlacement = (
  state: DirectoryState,
  statement: ShellStatement,
): null | ShellPlacement => {
  switch (statement.name) {
    case 'cd':
      return changedPlacement(state, cdTargetOf(statement.commandWords.slice(1)));
    case 'popd':
      return state.stack.pop() ?? state.place;
    case 'pushd':
      return pushedPlacement(state, statement.commandWords.at(1));
    default:
      return null;
  }
};

/**
 * Parses a Bash command into the statements it holds and the commands it runs, as the shell would
 * execute them.
 */
export class ShellCommand {
  /**
   * Whether the command parsed as the shell reads it, rather than through the fallback reading
   * {@link ShellCommand.parse} takes.
   */
  public get isExact(): boolean {
    return this.exact;
  }

  /**
   * The statements the command holds, as the same array on every read.
   */
  public get statements(): readonly ShellStatement[] {
    this.parsedStatements ??= this.steps.flatMap(step =>
      step.statement === undefined ? [] : [step.statement],
    );
    return this.parsedStatements;
  }

  public get tokens(): readonly ShellToken[] {
    return this.parsedTokens;
  }

  private readonly exact: boolean;
  private parsedStatements: null | readonly ShellStatement[] = null;
  private parsedSteps: null | readonly ShellStep[] = null;
  private readonly parsedTokens: readonly ShellToken[];

  private get steps(): readonly ShellStep[] {
    this.parsedSteps ??= stepsIn(this.parsedTokens);
    return this.parsedSteps;
  }

  private constructor(tokens: readonly ShellToken[], exact: boolean) {
    this.parsedTokens = tokens;
    this.exact = exact;
  }

  /**
   * Parses a command without throwing, falling back to a line-by-line split on whitespace where the
   * shell itself would reject the text, as on an unclosed quote.
   *
   * In that fallback, a quote still open at the end of the text makes the word it sits in, and
   * everything after it, one word, because bash at the end of the input is still reading that
   * quoted word and runs nothing after it as a separate word or statement.
   *
   * @param {string} text The command as the Bash tool received it.
   *
   * @returns {ShellCommand}
   *   The parsed command, whose {@link ShellCommand.isExact} says which reading it got.
   */
  public static parse(text: string): ShellCommand {
    const tokens = shellScanOf(text);
    return tokens === null
      ? new ShellCommand(fallbackTokensOf(text), false)
      : new ShellCommand(tokens, true);
  }

  private static stateAfter(step: ShellStep, walk: StepWalk): DirectoryState {
    switch (step.kind) {
      case StepKind.Close:
        return walk.outerStates.pop() ?? walk.state;
      case StepKind.Open:
        walk.outerStates.push(snapshotOf(walk.state));
        return walk.state;
      case StepKind.Statement: {
        const outer = snapshotOf(walk.state);
        walk.runs.push(...ShellCommand.statementRuns(step.statement, walk));
        return step.piped ? outer : walk.state;
      }
    }
  }

  private static statementRuns(
    statement: ShellStatement,
    { scope, state }: StatementContext,
  ): ShellRun[] {
    const substitutionRuns = ShellCommand.substitutionRuns(statement, {
      ...scope,
      changedBy: state.changedBy,
      place: state.place,
      variables: new Map(state.variables),
    });
    recordVariables(state, statement);
    recordExports(state, statement);
    const moved = movedPlacement(state, statement);
    if (moved !== null) {
      if (moved.directory !== state.place.directory || moved.placed !== state.place.placed) {
        state.changedBy ??= statement.name;
      }
      state.previous = state.place;
      state.place = moved;
      return substitutionRuns;
    }
    const innermost = innermostOf(statement.commandWords, {
      assignments: [...scope.assignments, ...state.exported, ...statement.assignments],
      depth: scope.depth,
      maxDepth: scope.maxDepth,
    });
    if (innermost.words?.length === 0) {
      return substitutionRuns;
    }
    if (innermost.command === undefined) {
      return [
        ...substitutionRuns,
        {
          assignments: innermost.assignments,
          depth: innermost.depth,
          ...locationOf(state),
          stdin: statement.stdin ?? scope.stdin,
          truncated: innermost.truncated,
          words: innermost.words,
        },
      ];
    }
    return [
      ...substitutionRuns,
      ...ShellCommand.parse(innermost.command).runsFrom({
        assignments: innermost.assignments,
        changedBy: state.changedBy,
        depth: innermost.depth,
        maxDepth: scope.maxDepth,
        place: state.place,
        stdin: statement.stdin ?? scope.stdin,
        variables: new Map<string, null | string>(),
      }),
    ];
  }

  private static substitutionRuns(statement: ShellStatement, scope: RunScope): ShellRun[] {
    if (scope.depth >= scope.maxDepth) {
      return [];
    }
    return statement.substitutions.flatMap(inner =>
      ShellCommand.parse(inner).runsFrom({ ...scope, depth: scope.depth + 1 }),
    );
  }

  /**
   * Resolves the commands the text runs, each in the directory and with the assignments and
   * standard input it runs with, rather than the text as typed.
   *
   * Each statement is read as bash runs it:
   *
   * 1. **A `cd`, `pushd` or `popd`**: moves the later commands of the shell it runs in, and `cd`
   *    skips bash's `-L`, `-P`, `-e` and `-@` options and takes the word after `--` as its target
   * 2. **A wrapper such as `env` or `sh -c`**: is unwrapped to the command it runs, up to
   *    `maxDepth` levels, and one nested past that yields one {@link ShellRun.truncated} run
   *    holding the words reached at the cap
   * 3. **A command substitution**: runs as a command of its own
   * 4. **A reserved word at command position**: introduces the command rather than naming one
   *
   * Variables assigned earlier in the same command are expanded, `cd -` returns to the directory
   * before the last move, and a statement made only of `NAME+=value` words makes `NAME` unknown. An
   * operand that cannot be expanded makes the directory unknown, and nothing reads it from the
   * reading process's environment instead: a hook's environment is not the shell the command runs
   * in, and falling back to the working directory would judge a call in the wrong checkout.
   *
   * Bash runs a parenthesized subshell and each side of a pipe in a child process, which cannot
   * change its parent's directory, so a move inside one reaches no command outside it. A `{ …; }`
   * group runs in the current shell, so a move inside it carries on past it.
   */
  public runs({ cwd, maxDepth = DefaultMaxDepth }: ShellRunsOptions): ShellRun[] {
    return this.runsFrom({
      assignments: [],
      changedBy: null,
      depth: 0,
      maxDepth,
      place: { directory: cwd, placed: true },
      stdin: null,
      variables: new Map<string, null | string>(),
    });
  }

  private runsFrom(scope: RunScope): ShellRun[] {
    const runs: ShellRun[] = [];
    const outerStates: DirectoryState[] = [];
    let state: DirectoryState = {
      changedBy: scope.changedBy,
      exported: [],
      place: scope.place,
      previous: null,
      stack: [],
      variables: new Map(scope.variables),
    };
    for (const step of this.steps) {
      state = ShellCommand.stateAfter(step, { outerStates, runs, scope, state });
    }
    return runs;
  }
}
