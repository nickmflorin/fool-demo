import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';

/**
 * Defines one field of a request body, a string or number leaf or an empty array or object, as its
 * dot path and its value as text, which is empty for an empty array or object.
 */
export type FieldEntry = readonly [string, string];

/**
 * Defines a JSON value together with the dot path it sits at in a request body.
 */
export interface JsonAtPath {
  readonly path: string;
  readonly value: unknown;
}

/**
 * Defines a value an httpie `:=` item gives as raw JSON text, under the key it sets.
 */
export interface JsonItem {
  readonly key: string;
  readonly text: string;
}

const JsonDocumentStart = /^\s*[[{]/;

const JsonReadFailure = 'A GitHub API request body could not be read as JSON';

export const FieldPathSeparator = '.';

const EmptyBracketKey = /\[\]/g;

const BracketKey = /\[([^\]]*)\]/g;

const JsonObjectSchema = z.record(z.string(), z.unknown());

const JsonArraySchema = z.array(z.unknown());

const parsedJsonOf = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch (error) {
    stdout.warn(`${JsonReadFailure}: ${String(error)}`);
    return undefined;
  }
};

const childEntriesOf = (value: unknown): (readonly [string, unknown])[] | null => {
  const object = JsonObjectSchema.safeParse(value);
  if (object.success) {
    return Object.entries(object.data);
  }
  const array = JsonArraySchema.safeParse(value);
  return array.success ? array.data.map((item, index) => [String(index), item] as const) : null;
};

/**
 * Flattens a JSON value into the fields it sets at every depth, each keyed by its dot path, with an
 * array item keyed by its index: a string or number leaf, or an empty array or object below the
 * root, which gives empty text.
 *
 * GitHub reads a key set to an empty array or object as set, as `labels: []` clears every label.
 *
 * A number is kept as its decimal text, the form in which `gh api -F` sends a number field.
 */
export const flattenedFieldEntriesOf = ({ path, value }: JsonAtPath): FieldEntry[] => {
  if (typeof value === 'string' || typeof value === 'number') {
    return [[path, String(value)]];
  }
  const children = childEntriesOf(value);
  if (children === null) {
    return [];
  }
  if (children.length === 0) {
    return path === '' ? [] : [[path, '']];
  }
  return children.flatMap(([key, child]) =>
    flattenedFieldEntriesOf({
      path: path === '' ? key : `${path}${FieldPathSeparator}${key}`,
      value: child,
    }),
  );
};

/**
 * Reads the fields of a JSON request body, as {@link flattenedFieldEntriesOf} gives them, parsing
 * only text that opens on `{` or `[`, so a form-encoded body yields none and reports no parse
 * failure.
 */
export const jsonBodyFieldEntriesOf = (text: string): FieldEntry[] =>
  JsonDocumentStart.test(text)
    ? flattenedFieldEntriesOf({ path: '', value: parsedJsonOf(text) })
    : [];

/**
 * Reads the fields an httpie `:=` item sets, as {@link flattenedFieldEntriesOf} gives them, keeping
 * its value as raw text where that value is not valid JSON.
 */
export const jsonItemFieldEntriesOf = ({ key, text }: JsonItem): FieldEntry[] => {
  const parsed = parsedJsonOf(text);
  return parsed === undefined
    ? [[key, text]]
    : flattenedFieldEntriesOf({ path: key, value: parsed });
};

/**
 * Converts gh's `a[b]` field nesting into the dot path a JSON body produces for the same field.
 */
export const fieldPathOf = (bracketedKey: string): string =>
  bracketedKey.replace(EmptyBracketKey, '').replace(BracketKey, `${FieldPathSeparator}$1`);

/**
 * Finds the value of the field whose path is the given name or ends in it, so that `branchName`
 * answers for `variables.input.branch.branchName`.
 */
export const fieldNamed = (fields: ReadonlyMap<string, string>, name: string): string | undefined =>
  [...fields].find(([path]) => path === name || path.endsWith(`${FieldPathSeparator}${name}`))?.[1];
