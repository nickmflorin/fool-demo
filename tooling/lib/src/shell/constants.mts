/**
 * Defines the programs that search file contents, each as the words that invoke it and the cluster
 * of short flags that take no value under it.
 *
 * The same letter takes a value in one program and none in another: `-r` is `rg --replace` but
 * `grep`'s recursive flag. Each program therefore carries its own cluster, which leaves out every
 * letter whose next word would be that letter's value rather than the pattern.
 *
 * A letter `git grep` does not know, such as `-s` or `-x`, only makes it fail, so the letter stays
 * in its cluster.
 */
export const SearchPrograms = [
  // cspell:disable-next-line
  { valuelessCluster: /^-[.0FHILNPSUabchilnopqsuvwxz]+$/, words: ['rg'] },
  // cspell:disable-next-line
  { valuelessCluster: /^-[EFHLRchilnrsvwx]+$/, words: ['grep'] },
  // cspell:disable-next-line
  { valuelessCluster: /^-[EFHLchilnrsvwx]+$/, words: ['git', 'grep'] },
] as const satisfies readonly {
  readonly valuelessCluster: RegExp;
  readonly words: readonly string[];
}[];

/**
 * Defines the flags that make the word after them a search pattern.
 */
export const SearchPatternFlags: ReadonlySet<string> = new Set(['-e', '--regexp']);

/**
 * Defines the flags under which a search takes no pattern operand, because it reads its patterns
 * from a file or lists files instead of searching them.
 */
export const FileReadingSearchFlags: ReadonlySet<string> = new Set(['-f', '--file', '--files']);

/**
 * Defines a long flag written with its value attached, as `--name=value`.
 *
 * Such a flag already has its value, so a `-e` after it is a flag of its own rather than that
 * value.
 */
export const LongFlagWithAttachedValue = /^--[^=]+=/;

/**
 * Defines a word written as one quoted string that runs no command substitution.
 */
export const LiteralQuotedWord = /^(?:'[^']*'|"(?:\\[\s\S]|\$(?!\()|[^"\\`$])*")$/;

/**
 * Defines one part of a shell word as the shell reads it, where a quoted string or a backslash
 * escape counts as a single part.
 */
export const ShellWordPart = /\\[\s\S]?|'[^']*'?|"(?:\\[\s\S]|[^"\\])*"?|[\s\S]/g;

/**
 * Defines a backslash escape inside the text of a double-quoted string.
 */
export const DoubleQuotedEscape = /\\[\s\S]/g;

/**
 * Defines a backtick or a `$` that may start an expansion inside the text of a double-quoted
 * string.
 *
 * A `$` at the end of that text is not one, because the shell reads a `$` just before the closing
 * quote as a literal, as it reads the regex anchor in `"a$"`.
 */
export const DoubleQuotedExpansion = /`|\$(?!$)/;

/**
 * Defines the start of a glob that may expand into a word read as a flag.
 *
 * A glob that opens with `-` or another glob character can match a file name starting with `-`,
 * which the program it is passed to reads as a flag. A glob that opens with literal text, such as
 * `src/*.ts`, cannot.
 */
export const OptionProneGlobLead = /^[-*?[]/;
