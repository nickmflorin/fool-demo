import { existsSync, readFileSync } from 'node:fs';

import type { Result } from './errors/index.mts';

import { FileNotFoundError, InvalidFileError, UnreadableFileError } from './errors/index.mts';

const TrailingComma = /,(\s*[}\]])/g;

/**
 * Defines the schema a JSON file is checked against, which a zod schema satisfies.
 *
 * @template T The data a file that matches the schema holds.
 */
export interface JsonSchema<T> {
  readonly safeParse: (
    value: unknown,
  ) =>
    | { readonly data: T; readonly success: true }
    | { readonly error: JsonSchemaError; readonly success: false };
}

/**
 * Describes a schema's refusal of a value, which a zod error satisfies.
 */
export interface JsonSchemaError {
  readonly issues: readonly JsonSchemaIssue[];
}

/**
 * Describes one reason a schema refused a value: what is wrong, and where in the value.
 */
export interface JsonSchemaIssue {
  readonly message: string;
  readonly path: readonly PropertyKey[];
}

const issueLineOf = ({ message, path }: JsonSchemaIssue): string =>
  path.length === 0 ? message : `${path.map(String).join('.')}: ${message}`;

/**
 * Defines how {@link readJsonFile} reads, beyond the path.
 *
 * @template T The data a file that matches the schema holds.
 */
export interface ReadJsonFileOptions<T> {
  /**
   * Whether a comma before a closing brace or bracket is dropped before parsing, for a file format
   * that is JSON in all but that.
   *
   * The drop is lexical: it reads the raw text, so a string value holding a comma before a closing
   * brace or bracket loses that comma too.
   *
   * @default false
   */
  readonly allowTrailingCommas?: boolean;
  /**
   * Whether a file that does not exist is an error rather than absent data.
   *
   * @default false
   */
  readonly requireExistence?: boolean;
  /**
   * The schema the parsed file is checked against, absent where the parsed JSON is returned as it
   * is.
   */
  readonly schema?: JsonSchema<T>;
}

export function readJsonFile<T>(
  path: string,
  options: ReadJsonFileOptions<T> & {
    readonly requireExistence: true;
    readonly schema: JsonSchema<T>;
  },
): Result<T, FileNotFoundError | InvalidFileError | UnreadableFileError>;
export function readJsonFile<T>(
  path: string,
  options: ReadJsonFileOptions<T> & {
    readonly requireExistence?: false;
    readonly schema: JsonSchema<T>;
  },
): Result<null | T, InvalidFileError | UnreadableFileError>;
export function readJsonFile(
  path: string,
  options: ReadJsonFileOptions<never> & {
    readonly requireExistence: true;
    readonly schema?: undefined;
  },
): Result<unknown, FileNotFoundError | UnreadableFileError>;
export function readJsonFile(
  path: string,
  options?: ReadJsonFileOptions<never> & {
    readonly requireExistence?: false;
    readonly schema?: undefined;
  },
): Result<unknown, UnreadableFileError>;
/**
 * Reads a JSON file, and checks it against a schema where one is given.
 *
 * A file that does not exist reads as `null` data, so a caller can tell an absent file from an
 * empty one, unless `requireExistence` is set, which makes it a {@link FileNotFoundError}. A syntax
 * error or any failure to read the file is an {@link UnreadableFileError}, and a refusal by the
 * schema is an {@link InvalidFileError}, so a caller handles at most those and never catches a
 * `SyntaxError` or a zod error itself.
 *
 * @template T The data a file that matches the schema holds.
 *
 * @param {string} path The absolute or working-directory-relative location of the JSON file.
 * @param {ReadJsonFileOptions<T>} [options]
 *   Whether the file is required, whether trailing commas are tolerated, and the schema it is
 *   checked against.
 *
 * @returns {Result<unknown, FileNotFoundError | InvalidFileError | UnreadableFileError>}
 *   The data, or the one error the read produced.
 */
export function readJsonFile<T>(
  path: string,
  options: ReadJsonFileOptions<T> = {},
): Result<unknown, FileNotFoundError | InvalidFileError | UnreadableFileError> {
  if (!existsSync(path)) {
    return options.requireExistence === true
      ? { error: new FileNotFoundError({ format: 'JSON', path }) }
      : { data: null };
  }
  let parsed: unknown;
  try {
    const text = readFileSync(path, 'utf8');
    parsed = JSON.parse(
      options.allowTrailingCommas === true ? text.replaceAll(TrailingComma, '$1') : text,
    );
  } catch (error) {
    return { error: new UnreadableFileError({ cause: error, format: 'JSON', path }) };
  }
  if (options.schema === undefined) {
    return { data: parsed };
  }
  const checked = options.schema.safeParse(parsed);
  return checked.success
    ? { data: checked.data }
    : {
        error: new InvalidFileError({
          cause: checked.error,
          format: 'JSON',
          issues: checked.error.issues.map(issueLineOf),
          path,
        }),
      };
}

const jsonObjectOf = (text: string): null | Readonly<Record<string, unknown>> => {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/**
 * Lists the top-level keys whose values differ between two JSON texts, or returns null, standing
 * for every key, where what changed cannot be told: the earlier text is absent, or either text does
 * not parse to an object.
 *
 * A caller that holds a write on a changed key then holds a write it cannot judge, rather than
 * skipping one whose change its key governs.
 *
 * @param {string | undefined} before The earlier text, or undefined where there is none.
 * @param {string} after The later text.
 *
 * @returns {null | ReadonlySet<string>} The changed keys, or null for every key.
 */
export const changedTopLevelKeys = (
  before: string | undefined,
  after: string,
): null | ReadonlySet<string> => {
  const previous = before === undefined ? null : jsonObjectOf(before);
  const next = jsonObjectOf(after);
  if (previous === null || next === null) {
    return null;
  }
  return new Set(
    [...new Set([...Object.keys(previous), ...Object.keys(next)])].filter(
      key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]),
    ),
  );
};
