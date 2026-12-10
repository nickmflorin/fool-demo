const EngineeringJournalPath = /(?:^|\/)docs\/engineering-journal\//;

const ForwardReferenceMarker = /<!--\s*forward-ref:([^>]*?)-->/g;

const ExampleLabel = /^[ \t/*#<!>-]*(?:Correct|Disallowed|Justified|Preferred|Error):/m;

const FenceLine = /^[ \t]*(`{3,}|~{3,})(.*)$/gm;

const TrackerUrl =
  /(?:https?:\/\/)?github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/\d+[^\s<>()[\]{}'"`]*/;

const GhId = /(?<![\w-])GH-\d+(?![\w-])/;

const IssueNumber = /(?<![\w&/#])#[1-9]\d{0,4}(?![\w-])/;

const Reference = new RegExp(
  [TrackerUrl, GhId, IssueNumber].map(pattern => pattern.source).join('|'),
  'g',
);

const ShortHexColor = /^#\d{3}$/;

const WholeWordColorProperty =
  /(?<![A-Za-z])(?:color|background|border[\w-]*|outline|fill|stroke|shadow)/;

const CamelCaseColorProperty = /(?:Color|Background|Border[\w-]*|Outline|Fill|Stroke|Shadow)/;

const ColorProperty = new RegExp(
  `(?:${WholeWordColorProperty.source}|${CamelCaseColorProperty.source})` +
    /\s*[:=][^;:{}=]*$/.source,
);

const ColorNoun =
  /^\s+(?:background|color|fill|stroke|border|outline|shadow)(?=\s*(?:[.,;)]|$|(?:and|or)\b))/i;

const ColorNounReach = 16;

const Quotes = new Set(['"', "'", '`']);

/**
 * Tests whether a path lies under the engineering journal, where a reference is allowed.
 *
 * ESLint can hand a backslash path on Windows, so both separators are read.
 *
 * @param {string} path The path to test.
 *
 * @returns {boolean} Whether the path is inside the engineering journal.
 */
export const isEngineeringJournalPath = path =>
  EngineeringJournalPath.test(path.replaceAll('\\', '/'));

/**
 * Builds a range from its two offsets, so a range is typed as a pair rather than a list.
 *
 * @param {number} start The offset the range starts at.
 * @param {number} end The offset the range ends at.
 *
 * @returns {[number, number]} The pair, which a caller reads as one range.
 */
const rangeOf = (start, end) => [start, end];

/**
 * Finds the ranges of the forward-reference markers in a text.
 *
 * @param {string} text The text to search.
 *
 * @returns {[number, number][]} The start and end offsets of each marker.
 */
export const markerRangesIn = text =>
  [...text.matchAll(ForwardReferenceMarker)].map(match =>
    rangeOf(match.index, match.index + match[0].length),
  );

/**
 * Finds the part of a range that a labelled example occupies, which runs from the first line
 * opening on an example label to the end of the range.
 *
 * @param {string} text The text the range lies in.
 * @param {[number, number]} range The start and end offsets to search.
 *
 * @returns {[number, number][]} The labelled range, or none where the range carries no label.
 */
export const labelledRangesIn = (text, [start, end]) => {
  const label = ExampleLabel.exec(text.slice(start, end));
  return label === null ? [] : [rangeOf(start + label.index, end)];
};

const isFenceClosing = (opening, { rest, run }) =>
  run[0] === opening[0] && run.length >= opening.length && rest.trim() === '';

/**
 * Finds the ranges of the fenced code blocks in a text.
 *
 * A markdown page nests a three-backtick example inside a four-backtick fence, so the inner fence
 * must not end the outer block.
 *
 * @param {string} text The text to search.
 *
 * @returns {[number, number][]} The start and end offsets of each fenced block.
 */
const fencedRangesIn = text => {
  /** @type {[number, number][]} */
  const ranges = [];
  /** @type {{ run: string, start: number } | null} */
  let opening = null;
  for (const match of text.matchAll(FenceLine)) {
    const run = match[1];
    if (opening === null) {
      opening = { run, start: match.index };
    } else if (isFenceClosing(opening.run, { rest: match[2], run })) {
      ranges.push(rangeOf(opening.start, match.index + match[0].length));
      opening = null;
    }
  }
  return opening === null ? ranges : [...ranges, rangeOf(opening.start, text.length)];
};

const isShortHexColor = (text, index, token) => {
  if (!ShortHexColor.test(token)) {
    return false;
  }
  const before = text[index - 1];
  const end = index + token.length;
  if (Quotes.has(before) && text[end] === before) {
    return true;
  }
  return (
    ColorProperty.test(text.slice(text.lastIndexOf('\n', index - 1) + 1, index)) ||
    ColorNoun.test(text.slice(end, end + ColorNounReach))
  );
};

const isWithin = (ranges, index) => ranges.some(([start, end]) => index >= start && index < end);

/**
 * Finds each external reference inside a range of a text, leaving out the references that lie in an
 * exempt range and the short color codes that only look like one.
 *
 * @param {string} text The text the range lies in.
 * @param {[number, number]} range The start and end offsets to search.
 * @param {[number, number][]} exemptRanges The ranges in which a reference is allowed.
 *
 * @returns {{ index: number, reference: string }[]} Each reference with its offset in the text.
 */
export const externalReferencesWithin = (text, [start, end], exemptRanges) =>
  [...text.slice(start, end).matchAll(Reference)].flatMap(({ 0: reference, index: offset }) => {
    const index = start + offset;
    return isWithin(exemptRanges, index) || isShortHexColor(text, index, reference)
      ? []
      : [{ index, reference }];
  });

/**
 * Finds each external reference in a markdown text, leaving out the forward-reference markers and
 * the labelled examples inside fenced blocks.
 *
 * The text is read whole whatever its path, so a caller leaves out the engineering journal itself.
 *
 * @param {string} text The whole file, front matter included.
 *
 * @returns {{ index: number, reference: string }[]} Each reference with its offset in the text.
 */
export const externalReferencesInMarkdown = text =>
  externalReferencesWithin(
    text,
    [0, text.length],
    [
      ...markerRangesIn(text),
      ...fencedRangesIn(text).flatMap(range => labelledRangesIn(text, range)),
    ],
  );
