/**
 * Defines the levels the Checks API renders an annotation at.
 *
 * The three are GitHub's own vocabulary and the API rejects anything else, so the array is the
 * source of truth for the finding schema and for every mapping onto it.
 */
export const AnnotationLevels = ['notice', 'warning', 'failure'] as const;

export type AnnotationLevel = (typeof AnnotationLevels)[number];
