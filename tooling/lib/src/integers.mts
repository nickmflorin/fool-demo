const PositiveIntegerPattern = /^[1-9]\d*$/u;
const NonNegativeIntegerPattern = /^(?:0|[1-9]\d*)$/u;

const safeIntegerOf = (raw: string | undefined, pattern: RegExp): null | number => {
  if (raw === undefined || !pattern.test(raw)) {
    return null;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
};

/**
 * Reads a string of decimal digits, with no leading zero, as the positive integer it spells.
 *
 * `Number` also accepts `1.0`, ` 5 `, `0x10` and `1e3`, and reads an empty string as zero, so a
 * value typed on a command line or set in the environment is checked against its digits first.
 *
 * @param {string | undefined} raw The text as it was read, untrimmed.
 *
 * @returns {null | number}
 *   The integer, or null where the text is not one or is past the safe range.
 */
export const positiveIntegerOf = (raw: string | undefined): null | number =>
  safeIntegerOf(raw, PositiveIntegerPattern);

/**
 * Reads `0`, or a string of decimal digits with no leading zero, as the integer it spells.
 *
 * @see {@link positiveIntegerOf} for why the digits are checked before `Number` reads them.
 *
 * @param {string | undefined} raw The text as it was read, untrimmed.
 *
 * @returns {null | number}
 *   The integer, or null where the text is not one or is past the safe range.
 */
export const nonNegativeIntegerOf = (raw: string | undefined): null | number =>
  safeIntegerOf(raw, NonNegativeIntegerPattern);
