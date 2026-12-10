/**
 * Defines the side of its column that a cell sits against.
 */
export const TextAlignment = Object.freeze({
  Left: 'left',
  Right: 'right',
} as const);

/**
 * Defines a side of a column, as one of the {@link TextAlignment} values.
 */
export type TextAlignment = (typeof TextAlignment)[keyof typeof TextAlignment];

const Alignments = {
  left: {
    doesLastCellWiden: false,
    pad: (text: string, width: number) => text.padEnd(width),
  },
  right: {
    doesLastCellWiden: true,
    pad: (text: string, width: number) => text.padStart(width),
  },
} as const satisfies Record<
  TextAlignment,
  {
    readonly doesLastCellWiden: boolean;
    readonly pad: (text: string, width: number) => string;
  }
>;

/**
 * Defines one column of a plain-text table that {@link textTableLinesOf} lays out.
 */
export interface TextColumn<Row> {
  /**
   * The side of the column that its cells sit against.
   *
   * @default TextAlignment.Left
   */
  readonly align?: TextAlignment;
  /**
   * The cell of a row in this column, or `undefined` where the row ends before the column. Every
   * later column then gives `undefined` for the row too.
   */
  readonly cellOf: (row: Row) => string | undefined;
  readonly title: string;
}

/**
 * Builds the lines of a plain-text table over the rows, the heading line first, with each column as
 * wide as its widest heading or cell. A left-aligned cell that ends its line sets no width.
 */
export const textTableLinesOf = <Row,>(
  rows: readonly Row[],
  columns: readonly TextColumn<Row>[],
): string[] => {
  const lines = [
    columns.map(({ title }) => title),
    ...rows.map(row => columns.flatMap(column => column.cellOf(row) ?? [])),
  ];
  const sized = columns.map(({ align = TextAlignment.Left }, index) => ({
    pad: Alignments[align].pad,
    width: Math.max(
      0,
      ...lines.map(cells =>
        index < cells.length - 1 || Alignments[align].doesLastCellWiden
          ? (cells.at(index)?.length ?? 0)
          : 0,
      ),
    ),
  }));
  return lines.map(cells =>
    sized
      .slice(0, cells.length)
      .map(({ pad, width }, index) => pad(cells[index], width))
      .join('  ')
      .trimEnd(),
  );
};
