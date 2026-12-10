const UnsafePathCharacters = /[^A-Za-z0-9._-]/g;

const ReservedSegments: ReadonlySet<string> = new Set(['', '.', '..']);

const SafeReplacement = '_';

/**
 * Converts a name into one safe path segment, replacing every unsafe character and every reserved
 * segment.
 *
 * Session and agent ids arrive in Claude Code's hook payloads, so a raw id of `.`, `..` or one
 * holding a path separator could otherwise escape the state directory.
 */
export const pathSegmentOf = (name: string): string => {
  const segment = name.replaceAll(UnsafePathCharacters, SafeReplacement);
  return ReservedSegments.has(segment) ? SafeReplacement : segment;
};
