const TomlBasicString = /^"((?:[^"\\]|\\.)*)"/;

const TomlLiteralString = /^'([^']*)'/;

/**
 * Defines the escapes a TOML basic string may carry, keyed by the character after the backslash.
 *
 * The unicode pair is deliberately absent: decoding it correctly means assembling surrogate pairs,
 * and no manifest here carries one.
 */
const TomlStringEscapes: Partial<Record<string, string>> = {
  '"': '"',
  '\\': '\\',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};

interface TomlLocation {
  /**
   * The key's description, already phrased as a sentence subject.
   */
  readonly location: string;
}

/**
 * Defines the key a TOML read addresses.
 */
export interface TomlAddress {
  readonly key: string;
  /**
   * The table holding the key, named without its brackets.
   */
  readonly table: string;
}

const unescapeTomlString = (value: string, { location }: TomlLocation): string =>
  value.replace(/\\(.)/g, (sequence, character: string) => {
    const decoded = TomlStringEscapes[character];
    if (decoded === undefined) {
      throw new Error(`${location} carries the unsupported escape '${sequence}'.`);
    }
    return decoded;
  });

const tomlString = (raw: string, options: TomlLocation): string | undefined => {
  const literal = TomlLiteralString.exec(raw)?.at(1);
  if (literal !== undefined) {
    return literal;
  }
  const basic = TomlBasicString.exec(raw)?.at(1);
  return basic === undefined ? undefined : unescapeTomlString(basic, options);
};

/**
 * Reads the value of a top-level TOML key inside the named table.
 *
 * The reader covers the two single-line string forms and nothing else, and a value it cannot
 * represent faithfully throws rather than parsing to something close. The value is rendered
 * verbatim into a generated table, where a truncated or half-decoded description is
 * indistinguishable from one the author wrote.
 *
 * @param {string} text The manifest's contents.
 * @param {TomlAddress} address The table and key to read.
 *
 * @throws {Error} If the value opens a multi-line string, or carries an undecodable escape.
 *
 * @returns {string | undefined}
 *   The value, or undefined when the table, the key or the value itself is absent.
 */
export const tomlValue = (text: string, { key, table }: TomlAddress): string | undefined => {
  const section = text.split(`[${table}]`).at(1)?.split('\n[').at(0);
  if (section === undefined) {
    return undefined;
  }
  const raw = new RegExp(`^${key}[ \\t]*=[ \\t]*(.*)$`, 'm').exec(section)?.at(1)?.trim();
  if (raw === undefined) {
    return undefined;
  }
  const location = `The '${key}' key in [${table}]`;
  if (raw.startsWith('"""') || raw.startsWith("'''")) {
    throw new Error(`${location} opens a multi-line string, which this reader does not decode.`);
  }
  const value = tomlString(raw, { location });
  return value === '' ? undefined : value;
};
