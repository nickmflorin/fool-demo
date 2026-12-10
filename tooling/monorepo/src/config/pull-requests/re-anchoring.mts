/**
 * Defines the fewest letters or digits a removed line holds for a match against it to count as the
 * line having moved.
 *
 * A line with fewer, such as a lone `}`, recurs throughout a diff, so a match on it lands an anchor
 * on an unrelated line.
 */
export const ReAnchorMinMovedLineCharacters = 3;
