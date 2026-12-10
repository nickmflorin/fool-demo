import { format, inspect } from 'node:util';

import type { StyleRole } from './styles.mts';

import { isIconRole, RoleIcons, styled } from './styles.mts';

/**
 * Defines the stream each role writes to.
 *
 * The roles follow `console`, where `console.error` and `console.warn` write to `stderr` and
 * everything else to `stdout`. A diagnostic on stdout is swallowed the moment a caller pipes a
 * script's output to a file, which is exactly when a warning matters most.
 */
const RoleStreams = {
  emphasis: process.stdout,
  error: process.stderr,
  heading: process.stdout,
  muted: process.stdout,
  success: process.stdout,
  warning: process.stderr,
} as const satisfies Record<StyleRole, NodeJS.WriteStream>;

/**
 * Renders a value as the text of a line.
 *
 * The value goes through `inspect` rather than `format`, because `format` reads its first argument
 * as a template and would treat the `% o` of a message like `'100% of the budget'` as a
 * substitution.
 *
 * Colors stay off because `styleText` owns the escape codes here, and `inspect`'s own would nest
 * inside a role's, leaving the reset sequences interleaved.
 */
const toText = (content: unknown): string =>
  typeof content === 'string' ? content : inspect(content, { colors: false, depth: null });

/**
 * Defines how a line is decorated before it is written.
 */
export interface WriteOptions {
  /**
   * The error printed beneath the message, in the same marked block.
   */
  readonly cause?: unknown;
  /**
   * The icon to mark the line with: a string to use that glyph, `false` to suppress it, `true` to
   * use whatever the role declares.
   *
   * A role with no icon of its own ignores the option, so passing `true` is always safe.
   *
   * @default true
   */
  readonly icon?: boolean | string;
  readonly role?: StyleRole;
  /**
   * Whether a newline ends the written line.
   *
   * @default true
   */
  readonly trailingNewline?: boolean;
}

/**
 * Defines the options a role-bound method accepts, which leave out the role because the method
 * supplies it.
 */
export type RoleWriteOptions = Omit<WriteOptions, 'role'>;

/**
 * Defines the options a method whose role carries no icon accepts.
 */
export type PlainWriteOptions = Omit<WriteOptions, 'cause' | 'icon' | 'role'>;

/**
 * Writes the CLI's output, styling and marking each line by the role it is written for.
 *
 * Content is `unknown` rather than a primitive: a script reporting a parsed config or a failed
 * payload has an object to show, and refusing it would push every such call to {@link log}, where
 * it loses its role and its marker precisely when it is a failure worth marking.
 */
class ScriptsStdout {
  public error(content: unknown, options?: RoleWriteOptions): void {
    this.emit(content, { ...options, role: 'error' });
  }

  /**
   * Writes each value as its own error line, decorated identically.
   *
   * A caller reporting a collection has one decision to make about the whole collection, and the
   * loop it would otherwise write puts that decision on every element. A hand-written loop drifts,
   * since one call site marking half its lines is a change nothing reports.
   */
  public errors(contents: readonly unknown[], options?: RoleWriteOptions): void {
    for (const content of contents) {
      this.error(content, options);
    }
  }

  public heading(content: unknown, options?: PlainWriteOptions): void {
    this.emit(content, { ...options, role: 'heading' });
  }

  /**
   * Writes arbitrary values in the manner of `console.log`, unstyled and unmarked.
   *
   * Unlike the role-bound methods, the method accepts several arguments and reads a format string,
   * applying `%s` and `%d` substitution as `console.log` does. A single value that needs a role or
   * a marker goes to a role-bound method instead.
   */
  public log(...args: readonly unknown[]): void {
    this.emit(format(...args), {});
  }

  public muted(content: unknown, options?: PlainWriteOptions): void {
    this.emit(content, { ...options, role: 'muted' });
  }

  public success(content: unknown, options?: RoleWriteOptions): void {
    this.emit(content, { ...options, role: 'success' });
  }

  public warn(content: unknown, options?: RoleWriteOptions): void {
    this.emit(content, { ...options, role: 'warning' });
  }

  /**
   * Writes each value as its own warning line, decorated identically.
   *
   */
  public warnings(contents: readonly unknown[], options?: RoleWriteOptions): void {
    for (const content of contents) {
      this.warn(content, options);
    }
  }

  public write(content: unknown, options?: WriteOptions): void {
    this.emit(content, options ?? {});
  }

  private emit(
    content: unknown,
    { cause, icon, role, trailingNewline = true }: WriteOptions,
  ): void {
    const text = cause === undefined ? toText(content) : `${toText(content)}\n${toText(cause)}`;
    const marked = this.marked(text, this.iconFor(role, icon));
    const stream = role === undefined ? process.stdout : RoleStreams[role];
    stream.write(
      `${role === undefined ? marked : styled(role, marked)}${trailingNewline ? '\n' : ''}`,
    );
  }

  /**
   * Resolves what a line is marked with, or `null` when it is marked with nothing.
   *
   * A role that declares no icon yields `null` whatever the caller asked for, which is what lets
   * every method pass its options through unexamined rather than each one knowing whether its own
   * role is decorated.
   */
  private iconFor(role: StyleRole | undefined, icon: boolean | string | undefined): null | string {
    if (typeof icon === 'string') {
      return icon;
    }
    if (icon === false || role === undefined || !isIconRole(role)) {
      return null;
    }
    return RoleIcons[role];
  }

  /**
   * Attaches the icon to the text, on the same line or above it.
   *
   * A glyph prefixing a single line marks that line. A glyph prefixing a block marks only its first
   * line and leaves the rest hanging unattached, so a block takes the icon on a line of its own.
   * The test is how many lines the text has, not what the content was: an inspected object and a
   * message with a newline in it break identically, and only one of those is a non-primitive.
   */
  private marked(text: string, glyph: null | string): string {
    if (glyph === null) {
      return text;
    }
    return text.includes('\n') ? `${glyph}\n${text}` : `${glyph} ${text}`;
  }
}

export const stdout = new ScriptsStdout();
