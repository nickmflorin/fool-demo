/**
 * Defines the pattern matching the marker that closes a file, a module or the start of a region,
 * capturing its reason.
 */
export const OpeningMarker = /^<!--\s*additions:\s*closed\s*(?::|—|--)\s*(?<reason>.+?)\s*-->$/m;

export const HeadingStart = /^#{1,6} /m;
