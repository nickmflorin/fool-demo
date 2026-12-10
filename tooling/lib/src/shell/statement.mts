import type { ShellToken } from './tokens.mts';

import { TokenKind } from './tokens.mts';
import { assignmentCountOf, commandNameOf } from './wrappers.mts';

const LeadingReservedWords = new Set([
  '!',
  '{',
  'do',
  'elif',
  'else',
  'if',
  'then',
  'until',
  'while',
]);

const IsWordKind = {
  [TokenKind.Redirect]: false,
  [TokenKind.Separator]: false,
  [TokenKind.Stdin]: false,
  [TokenKind.Word]: true,
} as const satisfies Record<TokenKind, boolean>;

const IsRedirectKind = {
  [TokenKind.Redirect]: true,
  [TokenKind.Separator]: false,
  [TokenKind.Stdin]: false,
  [TokenKind.Word]: false,
} as const satisfies Record<TokenKind, boolean>;

const CommandlessReservedWords = new Set(['}', 'done', 'esac', 'fi', 'for']);

const commandBodyOf = (words: readonly string[]): readonly string[] => {
  const start = words.findIndex(word => !LeadingReservedWords.has(word));
  const body = start === -1 ? [] : words.slice(start);
  return CommandlessReservedWords.has(body.at(0) ?? '') ? [] : body;
};

interface ShellStatementParts {
  readonly stdin: null | string;
  readonly substitutions: readonly string[];
  readonly words: readonly string[];
}

/**
 * Models one statement of a shell command, the text between two separators.
 */
export class ShellStatement {
  public readonly stdin: null | string;
  /**
   * The inner text of every command substitution in the statement, those in assignment values and
   * redirect targets included, since the shell runs them even where the word carrying them is not
   * an argument.
   */
  public readonly substitutions: readonly string[];
  /**
   * The statement's words, with every redirect operator and its target removed.
   */
  public readonly words: readonly string[];

  public get assignments(): readonly string[] {
    return this.body.slice(0, assignmentCountOf(this.body));
  }

  /**
   * The command and its arguments, past any leading assignments.
   *
   * A leading reserved word such as `if`, `while`, `!` or `{` introduces a compound command rather
   * than naming one, so the command is the word after it. A closer such as `fi`, `done` or `}` runs
   * nothing, and the words of a `for` list are data, so a statement opening on either has no
   * command words.
   */
  public get commandWords(): readonly string[] {
    return this.body.slice(assignmentCountOf(this.body));
  }

  public get isEmpty(): boolean {
    return this.words.length === 0 && this.substitutions.length === 0;
  }

  public get name(): null | string {
    const head = this.commandWords.at(0);
    return head === undefined ? null : commandNameOf(head);
  }

  private readonly body: readonly string[];

  private constructor({ stdin, substitutions, words }: ShellStatementParts) {
    this.stdin = stdin;
    this.substitutions = substitutions;
    this.words = words;
    this.body = commandBodyOf(words);
  }

  public static of(tokens: readonly ShellToken[]): ShellStatement {
    const predecessors = [undefined, ...tokens];
    return new ShellStatement({
      stdin: tokens.filter(token => token.kind === TokenKind.Stdin).at(-1)?.text ?? null,
      substitutions: tokens.flatMap(token => token.substitutions ?? []),
      words: tokens
        .filter((token, position) => {
          const predecessor = predecessors.at(position);
          return (
            IsWordKind[token.kind] &&
            (predecessor === undefined || !IsRedirectKind[predecessor.kind])
          );
        })
        .map(token => token.text),
    });
  }
}
