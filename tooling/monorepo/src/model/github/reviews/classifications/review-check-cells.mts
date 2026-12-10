import type { CheckGrid, ReviewCheckCell } from './types.mts';

import { ReviewCheckCellKind } from './constants.mts';

/**
 * Builds the label a message names a check setting by.
 */
export const checkCellLabelOf = (cell: ReviewCheckCell): string => {
  switch (cell.cell) {
    case ReviewCheckCellKind.Mode:
      return 'lenses mode';
    case ReviewCheckCellKind.Run:
      return `${cell.check} run`;
    case ReviewCheckCellKind.Tests:
      return `${cell.check} tests`;
    case ReviewCheckCellKind.Value:
      return 'refutation';
  }
};

/**
 * Reads the value one check setting holds in a {@link CheckGrid}.
 */
export const checkCellValueIn = <Run, Tests, Mode, Refutation>(
  grid: CheckGrid<Run, Tests, Mode, Refutation>,
  cell: ReviewCheckCell,
): Mode | Refutation | Run | Tests => {
  switch (cell.cell) {
    case ReviewCheckCellKind.Mode:
      return grid.lenses.mode;
    case ReviewCheckCellKind.Run:
      return grid[cell.check].run;
    case ReviewCheckCellKind.Tests:
      return grid[cell.check].tests;
    case ReviewCheckCellKind.Value:
      return grid.refutation;
  }
};
