const ColumnGap = '  ';

export const formatTable = (rows: readonly (readonly string[])[]): string => {
  const columnCount = Math.max(0, ...rows.map(row => row.length));
  const widths = Array.from({ length: columnCount }, (_, column) =>
    Math.max(...rows.map(row => (row[column] ?? '').length)),
  );
  return rows
    .map(row =>
      widths
        .map((width, column) => (row[column] ?? '').padEnd(width))
        .join(ColumnGap)
        .trimEnd(),
    )
    .join('\n');
};
