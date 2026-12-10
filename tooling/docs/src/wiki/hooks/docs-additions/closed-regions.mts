import { withoutFencedLines } from '@tooling/lib/markdown';

import { addedHeadings } from './closed-scopes.mts';
import { HeadingStart, OpeningMarker } from './constants.mts';

/**
 * Defines the pattern matching the marker that closes a region opened above it.
 */
const ClosingMarker = /^<!--\s*\/additions\s*-->$/m;

/**
 * Defines a passage a marker pair closes, as one side of a write sees it.
 */
export interface ClosedRegion {
  /**
   * The lines between the opener and its closer, fenced ones included.
   */
  readonly content: string;
  /**
   * The marker line that opens the region, whose text pairs the region across a write.
   */
  readonly opener: string;
}

/**
 * Lists the closed regions in a document, in the order they open.
 *
 * A marker above the first heading closes the file rather than opening a region, so it never pairs
 * with a closer further down.
 *
 * @param {string} text The document.
 */
export const closedRegionsIn = (text: string): ClosedRegion[] => {
  const raw = text.split('\n');
  const live = withoutFencedLines(text, { fill: 'empty' }).split('\n');
  const firstHeading = live.findIndex(line => HeadingStart.test(line));
  if (firstHeading === -1) {
    return [];
  }
  const regions: ClosedRegion[] = [];
  let open: null | number = null;
  for (const [index, line] of live.entries()) {
    if (open === null && index > firstHeading && OpeningMarker.test(line)) {
      open = index;
    } else if (open !== null && ClosingMarker.test(line)) {
      regions.push({ content: raw.slice(open + 1, index).join('\n'), opener: line });
      open = null;
    }
  }
  return regions;
};

/**
 * Defines a write, as the two texts it sits between.
 */
export interface WriteShape {
  readonly after: string;
  readonly before: string;
}

/**
 * Names what a write adds to a document closed to additions, where it adds anything.
 *
 * Both tests are mechanical, which is the point: a heading that was not there before is a section,
 * and a line added inside a closed region is content the region was drawn around. Rewriting a
 * sentence changes neither, so a correction passes.
 *
 * @param {WriteShape} write The document before and after.
 *
 * @returns {string | null} What the write adds, or null where it adds nothing.
 */
export const additionIn = ({ after, before }: WriteShape): null | string => {
  const headings = addedHeadings(before, after);
  return headings.length === 0
    ? null
    : `it adds ${headings.length} heading(s): ${headings.join(', ')}`;
};

const contentLinesOf = (text: string): string[] =>
  text
    .split('\n')
    .filter(line => line.trim() !== '' && !OpeningMarker.test(line) && !ClosingMarker.test(line));

interface UnmatchedLinesOptions {
  readonly against: readonly string[];
}

const unmatchedLines = (lines: readonly string[], { against }: UnmatchedLinesOptions): string[] => {
  const remaining = new Map<string, number>();
  for (const line of against) {
    remaining.set(line, (remaining.get(line) ?? 0) + 1);
  }
  return lines.filter(line => {
    const count = remaining.get(line) ?? 0;
    remaining.set(line, count - 1);
    return count <= 0;
  });
};

const takeRegionOpenedBy = (regions: ClosedRegion[], opener: string): ClosedRegion | null => {
  const region = regions.find(candidate => candidate.opener === opener);
  if (region === undefined) {
    return null;
  }
  regions.splice(regions.indexOf(region), 1);
  return region;
};

/**
 * Names what a write adds inside a closed region, measured per region as the content lines it gains
 * that it did not already carry, less the ones it loses.
 *
 * A region whose opener is new in this write is measured against the whole document instead, so a
 * marker restored around content that was there all along passes. A region closes a passage rather
 * than the document, so the question is asked of every governed document whether or not a
 * file-level or module-level marker also reaches it.
 *
 * @param {WriteShape} write The document before and after.
 *
 * @returns {string | null} What the write adds, or null where no region grows.
 */
export const regionAdditionIn = ({ after, before }: WriteShape): null | string => {
  const unpaired = closedRegionsIn(before);
  let growth = 0;
  for (const region of closedRegionsIn(after)) {
    const prior = takeRegionOpenedBy(unpaired, region.opener);
    const lines = contentLinesOf(region.content);
    const earlier = contentLinesOf(prior?.content ?? before);
    const gained = unmatchedLines(lines, { against: earlier }).length;
    const lost = prior === null ? 0 : unmatchedLines(earlier, { against: lines }).length;
    growth += Math.max(0, gained - lost);
  }
  return growth > 0 ? `it adds ${growth} line(s) inside a closed region` : null;
};

const markerLinesOf = (text: string): string[] =>
  withoutFencedLines(text, { fill: 'empty' })
    .split('\n')
    .filter(line => OpeningMarker.test(line) || ClosingMarker.test(line));

/**
 * Names the marker lines a write lifts or rewrites, where it touches any.
 *
 * A hook sees one write at a time, so a marker lifted in one write, a row added in the next and the
 * marker restored in a third would each pass on its own. The lift is the one step of the three that
 * is visible where it happens, and lifting a marker is the author's call the marker exists to
 * require.
 *
 * @param {WriteShape} write The document before and after.
 *
 * @returns {string | null} What the write does to the markers, or null where it leaves them.
 */
export const markerLiftIn = ({ after, before }: WriteShape): null | string => {
  const lifted = unmatchedLines(markerLinesOf(before), { against: markerLinesOf(after) }).length;
  return lifted > 0 ? `it lifts or rewrites ${lifted} marker line(s)` : null;
};
