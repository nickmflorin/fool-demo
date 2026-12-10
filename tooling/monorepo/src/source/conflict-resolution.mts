import { field, stringField } from '@tooling/lib/claude-hooks';

const MarkerOpening = String.raw`(?:<{7}|\|{7}|={7}|>{7})(?:[ \r]|$)`;

const ConflictMarkerLine = new RegExp(`^${MarkerOpening}`, 'm');

const BlockLines = String.raw`(?:(?!${MarkerOpening})[^\n]*\n)*`;

const ConflictHunk = new RegExp(
  [
    String.raw`^<{7} [^\n]+\n(${BlockLines})`,
    String.raw`(?:\|{7} [^\n]+\n${BlockLines})?`,
    String.raw`={7}\n(${BlockLines})`,
    String.raw`>{7} [^\n]+(?:\n|$)`,
  ].join(''),
  'gm',
);

const PiecesPerHunk = 3;

const RestOfEndedLine = /^(?:[\n\r]|$)/;

const SideLine = /[^\n]*\n|[^\n]+$/g;

const SideLineLimit = 100;

const CommentLine = /^\s*(?:\/\/|\/\*|\*)/;

interface ConflictResolutionOptions {
  readonly fileText: string | undefined;
}

const endsItsLine = (fragment: string, { fileText }: ConflictResolutionOptions): boolean => {
  if (fileText === undefined) {
    return false;
  }
  const start = fileText.indexOf(fragment);
  return (
    start !== -1 &&
    start === fileText.lastIndexOf(fragment) &&
    RestOfEndedLine.test(fileText.slice(start + fragment.length))
  );
};

interface HunkResolution {
  readonly sides: readonly string[];
  readonly trail: string;
}

interface SideCursor {
  readonly position: number;
  readonly units: readonly string[];
}

interface MatchState {
  readonly cursors: readonly SideCursor[];
  readonly isClosed: boolean;
  readonly offset: number;
}

interface UnitMatch {
  readonly index: number;
  readonly unit: string;
}

interface UnitGrouping {
  readonly pending: string;
  readonly units: readonly string[];
}

const unitsOf = (lines: readonly string[]): readonly string[] => {
  const { pending, units } = lines.reduce<UnitGrouping>(
    (grouping, line) =>
      CommentLine.test(line)
        ? { ...grouping, pending: `${grouping.pending}${line}` }
        : { pending: '', units: [...grouping.units, `${grouping.pending}${line}`] },
    { pending: '', units: [] },
  );
  return pending === '' ? units : [...units, pending];
};

const unitMatchesAt = (
  text: string,
  offset: number,
  { position, units }: SideCursor,
): UnitMatch[] =>
  units.flatMap((unit, index) =>
    index >= position && units.indexOf(unit, position) === index && text.startsWith(unit, offset)
      ? [{ index, unit }]
      : [],
  );

const endsOnComment = (unit: string): boolean =>
  CommentLine.test(unit.slice(unit.lastIndexOf('\n', unit.length - 2) + 1));

const statesAfter = (text: string, { cursors, offset }: MatchState): MatchState[] =>
  cursors.flatMap((cursor, side) =>
    unitMatchesAt(text, offset, cursor).map(({ index, unit }) => ({
      cursors: cursors.map((other, otherSide) =>
        otherSide === side ? { ...cursor, position: index + 1 } : other,
      ),
      isClosed: endsOnComment(unit),
      offset: offset + unit.length,
    })),
  );

const frontierOf = (states: readonly MatchState[]): MatchState[] => {
  const distinct = [
    ...new Map(
      states.map(state => [
        [state.offset, ...state.cursors.map(({ position }) => position)].join(','),
        state,
      ]),
    ).values(),
  ];
  return distinct.filter(
    state =>
      !distinct.some(
        other =>
          other !== state &&
          other.offset === state.offset &&
          other.cursors.every(
            /* istanbul ignore next -- every state of one hunk holds one cursor for each side */
            (cursor, side) => cursor.position <= (state.cursors.at(side)?.position ?? -1),
          ),
      ),
  );
};

const exactEndsOf = (text: string, start: number, { sides, trail }: HunkResolution): number[] =>
  sides.flatMap(side => {
    const kept = `${side}${trail}`;
    return text.startsWith(kept, start) ? [start + kept.length] : [];
  });

const endsOf = (text: string, start: number, { sides, trail }: HunkResolution): number[] => {
  const sideLines = sides.map(side => side.match(SideLine) ?? []);
  if (sideLines.some(lines => lines.length > SideLineLimit)) {
    return exactEndsOf(text, start, { sides, trail });
  }

  const trailEndAt = (offset: number): number[] =>
    text.startsWith(trail, offset) ? [offset + trail.length] : [];

  const endsBeyond = (states: readonly MatchState[]): number[] => {
    const reached = states.flatMap(state => statesAfter(text, state));
    return reached.length === 0
      ? []
      : [
          ...reached.flatMap(({ offset }) => trailEndAt(offset)),
          ...endsBeyond(frontierOf(reached.filter(state => !state.isClosed))),
        ];
  };
  return [
    ...(sides.includes('') ? trailEndAt(start) : []),
    ...endsBeyond([
      {
        cursors: sideLines.map(lines => ({ position: 0, units: unitsOf(lines) })),
        isClosed: false,
        offset: start,
      },
    ]),
  ];
};

const resolvesTo = (hunks: readonly HunkResolution[], text: string): boolean =>
  hunks
    .reduce(
      (offsets, hunk) => Array.from(new Set(offsets.flatMap(offset => endsOf(text, offset, hunk)))),
      [0],
    )
    .includes(text.length);

const resolvesEveryHunkFromSides = (edit: unknown, options: ConflictResolutionOptions): boolean => {
  const before = stringField(edit, 'old_string');
  const after = stringField(edit, 'new_string');
  const replaceAll = field(edit, 'replace_all');
  if (
    before === undefined ||
    after === undefined ||
    (replaceAll !== undefined && replaceAll !== false)
  ) {
    return false;
  }
  const pieces = before.split(ConflictHunk);
  const outside = pieces.filter((_piece, index) => index % PiecesPerHunk === 0);
  /* istanbul ignore next -- split returns at least one piece, so outside has a first member */
  const lead = outside.at(0) ?? '';
  const isEndedByMarker = outside.at(-1) === '' && !before.endsWith('\n');
  const resolved = isEndedByMarker ? `${after}\n` : after;
  return (
    outside.length > 1 &&
    (!isEndedByMarker || endsItsLine(before, options)) &&
    !outside.some(text => ConflictMarkerLine.test(text)) &&
    resolved.startsWith(lead) &&
    resolvesTo(
      outside.slice(1).map((trail, index) => ({
        sides: pieces.slice(index * PiecesPerHunk + 1, (index + 1) * PiecesPerHunk),
        trail,
      })),
      resolved.slice(lead.length),
    )
  );
};

/**
 * Reports whether an `Edit` or a `MultiEdit` resolves every merge-conflict hunk its old text holds
 * with lines taken from that hunk's two branch sides and nothing else.
 *
 * A resolution qualifies on these terms:
 *
 * 1. It adds or edits no line and keeps each side's lines in their order, so one side, both, an
 *    interleave of the two or some of their lines qualify.
 * 2. It keeps or drops each line together with the run of comment lines directly above it, as one
 *    piece, and a run that ends a side adds no line below it within the hunk.
 * 3. A diff3 hunk's base section is the text before either branch changed it, so it is not a side.
 * 4. The text outside the hunks stays as it was.
 * 5. A hunk with a side longer than {@link SideLineLimit} lines resolves only by keeping one whole
 *    side.
 *
 * Both sides of a hunk are text git recorded in one of the two commits being combined, so a
 * resolution built from those pieces writes no line those commits did not hold, and sets no
 * comment above a line it did not sit above there: a doc block moved onto the other side's
 * declaration, or kept only in part, describes code it was not written for.
 *
 * Where the closing marker ends `old_string`, the answer depends on the file's text, because the
 * Edit tool leaves whatever follows `old_string` in place: an `old_string` that cut the marker's
 * label short would leave the rest of the label in the file. The Edit tool likewise leaves the
 * newline after the marker, so the resolution there counts as ended by that newline.
 */
export const resolvesConflictsFromSides = (
  input: unknown,
  options: ConflictResolutionOptions,
): boolean => {
  if (field(input, 'content') !== undefined) {
    return false;
  }
  const edits = field(input, 'edits');
  return Array.isArray(edits)
    ? edits.length > 0 && edits.every(edit => resolvesEveryHunkFromSides(edit, options))
    : resolvesEveryHunkFromSides(input, options);
};
