import { ShortShaLength } from './constants.mts';

/**
 * Shortens a commit's id to the characters a line naming the commit shows.
 */
export const shortShaOf = (sha: string): string => sha.slice(0, ShortShaLength);
