const Metacharacter = /[.*+?^${}()|[\]\\]/g;

/**
 * Escapes every regular-expression metacharacter in a string, so the string matches itself
 * literally inside a pattern.
 *
 * It stands in for `RegExp.escape`, which the ES2024 `lib` the tooling compiles against does not
 * type.
 *
 * @param {string} text The text to match literally.
 *
 * @returns {string} The text with each metacharacter escaped.
 */
export const escapeRegExp = (text: string): string =>
  text.replaceAll(Metacharacter, String.raw`\$&`);
