/**
 * Defines the zones the zone check sorts each file it reads into.
 */
export const DocumentZone = Object.freeze({
  Elsewhere: 'elsewhere',
  Wiki: 'wiki',
} as const);

export type DocumentZone = (typeof DocumentZone)[keyof typeof DocumentZone];

/**
 * Defines the matcher that captures the target an `href` attribute names.
 */
export const HrefTarget = /href\s*=\s*["']([^"']+)["']/g;

/**
 * Defines the matcher that captures a value written after a key in a JSON or YAML line.
 */
export const StructuredValueTarget = /:\s*["']?([^\s"'#,{}[\]]+)/g;

/**
 * Defines the file extensions whose values are read as link targets.
 */
export const StructuredExtensions: ReadonlySet<string> = new Set(['.json', '.yaml', '.yml']);

/**
 * Defines the matcher that captures what a line writes after `engineering-journal/`.
 */
export const JournalPathTail = /engineering-journal\/([^\s)`"'\]]*)/g;

/**
 * Defines the matcher for the fragment or query that ends a link target.
 */
export const TargetSuffix = /[#?].*$/;

/**
 * Defines the matcher for a target that opens with a URL scheme.
 */
export const UrlScheme = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Defines the matcher for the punctuation a sentence leaves after a path it names.
 */
export const TrailingProse = /[.,;:]+$/;
