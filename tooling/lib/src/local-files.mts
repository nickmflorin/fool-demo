import { sep } from 'node:path';

/**
 * Defines the heading a command checking every file prints the local files' findings under, apart
 * from the findings that decide its exit status.
 */
export const LocalFindingsHeading = 'Local files, which git ignores (reported, never failing):';

const isMarkedSegment = (segment: string): boolean =>
  segment === 'local' || segment.includes('.local.') || segment.endsWith('.local');

/**
 * Reports whether a checkout-relative path carries the local marker: its own name, or the name of a
 * directory above it, holds `.local.`, ends in `.local` or is `local`.
 *
 * @param {string} checkoutPath The path, relative to its checkout's root.
 *
 * @returns {boolean} Whether the path carries the marker.
 */
export const hasLocalMarker = (checkoutPath: string): boolean =>
  checkoutPath.split(sep).some(isMarkedSegment);

/**
 * Reports whether a checkout-relative path is a local file: one carrying the local marker that git
 * also ignores and does not track.
 *
 * The marker alone would pass a tracked file that happens to carry it, and git's answer alone would
 * pass every ignored path, dependency trees and environment files included.
 *
 * @param {string} checkoutPath The path, relative to its checkout's root.
 * @param {(checkoutPath: string) => boolean} isIgnored
 *   Answers whether git ignores the path and does not track it, asked only of a marked path.
 *
 * @returns {boolean} Whether the path is a local file.
 */
export const isLocalFile = (
  checkoutPath: string,
  isIgnored: (checkoutPath: string) => boolean,
): boolean => hasLocalMarker(checkoutPath) && isIgnored(checkoutPath);
