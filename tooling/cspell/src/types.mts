/**
 * Defines the shape of a single dictionary entry: lowercase letters and digits, nothing else.
 *
 * The pattern allows no spaces (one word per line), no uppercase (matching is case-insensitive, so
 * casing variants are duplicates), and no punctuation, because a term that needs a hyphen or an
 * apostrophe is two words CSpell already checks separately, and a pattern family belongs in the
 * config's `ignoreRegExpList` rather than enumerated here.
 */
export const EntryPattern = /^[\p{Ll}\p{Mn}0-9]+$/u;

/**
 * Defines the lines CSpell itself ignores when it loads a word list: a `#` comment and a blank
 * separator.
 *
 * Ignoring them lets a dictionary file document itself with a header naming the family and citing
 * the source it can be checked against. That is the whole reason the vocabulary lives in files here
 * rather than in a `words` array in `cspell.config.mts`, where nothing says what a word is.
 */
export const IgnoredLinePattern = /^\s*(?:#.*)?$/;

/**
 * Defines one line of a dictionary file, kept with the line number it came from so a violation can
 * point at the line a reader has to open rather than at its index among the entries.
 */
export interface DictionaryLine {
  readonly line: number;
  readonly text: string;
}

/**
 * Defines what {@link validate} returns: the parsed entries and every violation found.
 */
export interface ValidateResult {
  readonly errors: string[];
  readonly words: string[];
}

/**
 * Defines what {@link fixFormat} returns: the fixed text, or the reason fixing was refused.
 */
export type FixOutcome =
  | { readonly changed: boolean; readonly content: string }
  | { readonly error: string };
