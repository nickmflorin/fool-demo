/**
 * Reads a capture group that participates in every match of its expression.
 *
 * @throws {TypeError} When the group did not participate, which its expression rules out.
 */
export const captured = (match: RegExpExecArray | RegExpMatchArray, group: number): string => {
  const value = match.at(group);
  /* istanbul ignore if -- every caller names a group its expression makes mandatory, so a match
     without it cannot be produced. */
  if (value === undefined) {
    throw new TypeError(`Capture group ${group} did not participate in the match.`);
  }
  return value;
};
