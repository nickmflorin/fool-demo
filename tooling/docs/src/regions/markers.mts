/**
 * Defines a generated region's name and the page that holds it.
 */
export interface RegionQuery {
  /**
   * The name the region's opening marker carries.
   */
  readonly name: string;
  /**
   * The page text the region sits in.
   */
  readonly page: string;
}

/**
 * Defines the three parts of a page a generated region splits it into.
 */
export interface RegionParts {
  /**
   * The page text after the closing marker, from the line break that follows it.
   */
  readonly after: string;
  /**
   * The page text before the opening marker, through the line break that ends it.
   */
  readonly before: string;
  /**
   * The text between the markers, trimmed of the blank lines that surround it.
   */
  readonly body: string;
}

/**
 * Defines the rows a region's table holds against the rows its source declares.
 */
export interface RowComparison {
  /**
   * The keys the table holds and the source does not declare.
   */
  readonly extra: readonly string[];
  /**
   * The keys the source declares and the table lacks.
   */
  readonly missing: readonly string[];
}

/**
 * Defines the marker that closes every generated region.
 */
export const RegionClosingMarker = '<!-- /generated -->';

/**
 * Returns the marker that opens the generated region of the given name.
 *
 * @param {string} name The name the marker carries, unique within the page.
 *
 * @returns {string} The HTML comment that opens the region, naming it.
 */
export const regionOpeningMarker = (name: string): string => `<!-- generated: ${name} -->`;

const OpeningMarkerLine = new RegExp(`^${regionOpeningMarker('.+')}$`, 'm');

interface LineIndexOfOptions {
  readonly from: number;
  readonly marker: string;
  readonly page: string;
}

const lineIndexOf = ({ from, marker, page }: LineIndexOfOptions): number => {
  const at = page.indexOf(marker, from);
  if (at === -1) {
    return -1;
  }
  if (
    (at === 0 || page[at - 1] === '\n') &&
    (at + marker.length === page.length || page[at + marker.length] === '\n')
  ) {
    return at;
  }
  return lineIndexOf({ from: at + marker.length, marker, page });
};

/**
 * Splits a page around the generated region of the given name.
 *
 * @param {RegionQuery} query The region and the page.
 *
 * @returns {RegionParts | null}
 *   The parts, or null where either marker is missing or does not stand on a line of its own, the
 *   two are out of order, or a second opening marker stands between them.
 */
export const findRegion = ({ name, page }: RegionQuery): null | RegionParts => {
  const opening = regionOpeningMarker(name);
  const openingAt = lineIndexOf({ from: 0, marker: opening, page });
  if (openingAt === -1) {
    return null;
  }
  const closingAt = lineIndexOf({
    from: openingAt + opening.length,
    marker: RegionClosingMarker,
    page,
  });
  if (closingAt === -1) {
    return null;
  }
  const enclosed = page.slice(openingAt + opening.length, closingAt);
  if (OpeningMarkerLine.test(enclosed)) {
    return null;
  }
  return {
    after: page.slice(closingAt + RegionClosingMarker.length),
    before: page.slice(0, openingAt),
    body: enclosed.trim(),
  };
};

/**
 * Returns a page with the body of a generated region replaced.
 *
 * @param {RegionQuery & { readonly body: string }} replacement
 *   The region, the page and the new body.
 *
 * @returns {string | null}
 *   The page with the new body between the markers, or null where {@link findRegion} finds no
 *   such region.
 */
export const replaceRegionBody = ({
  body,
  name,
  page,
}: RegionQuery & { readonly body: string }): null | string => {
  const parts = findRegion({ name, page });
  return parts === null ? null : pageWithBody({ body, name, parts });
};

/**
 * Joins the parts of a page around a generated region's new body.
 *
 * @param {{ readonly body: string; readonly name: string; readonly parts: RegionParts }} rebuild
 *   The new body, the region's name and the parts {@link findRegion} split the page into.
 *
 * @returns {string} The page with the new body between the region's markers.
 */
export const pageWithBody = ({
  body,
  name,
  parts,
}: {
  readonly body: string;
  readonly name: string;
  readonly parts: RegionParts;
}): string =>
  [
    parts.before,
    regionOpeningMarker(name),
    '\n\n',
    body.trim(),
    '\n\n',
    RegionClosingMarker,
    parts.after,
  ].join('');

const UnescapedPipe = /(?<!\\)\|/;

const unquoted = (cell: string): string => cell.trim().replace(/^`(.*)`$/, '$1');

const tableRowsOf = (body: string): { first: string; last: string }[] =>
  body
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('|') && !/^\|[\s:|-]+\|$/.test(line))
    .slice(1)
    .map(line => {
      const cells = line.slice(1, -1).split(UnescapedPipe);
      return { first: cells.slice(0, 1).join(''), last: cells.slice(-1).join('') };
    });

/**
 * Reads the keys of a region's table, which are the unquoted text of each row's first cell.
 *
 * @param {string} body The region's body.
 *
 * @returns {string[]} The keys in row order.
 */
export const tableKeysOf = (body: string): string[] =>
  tableRowsOf(body).map(({ first }) => unquoted(first));

/**
 * Reads the last cell of each row of a region's table, keyed by the row's first cell.
 *
 * @param {string | null} body The region's current body, or null where it has none.
 *
 * @returns {Map<string, string>} The last cell of each row by key.
 */
export const tableLastCellsOf = (body: null | string): Map<string, string> =>
  new Map(tableRowsOf(body ?? '').map(({ first, last }) => [unquoted(first), last.trim()]));

/**
 * Compares the keys a region's table holds with the keys its source declares.
 *
 * @param {{ readonly body: string; readonly expected: readonly string[] }} comparison
 *   The region's current body and the keys the source declares.
 *
 * @returns {RowComparison} The keys missing from the table and the keys it holds in excess.
 */
export const compareRows = ({
  body,
  expected,
}: {
  readonly body: string;
  readonly expected: readonly string[];
}): RowComparison => {
  const held = new Set(tableKeysOf(body));
  const declared = new Set(expected);
  return {
    extra: [...held].filter(key => !declared.has(key)),
    missing: [...declared].filter(key => !held.has(key)),
  };
};
