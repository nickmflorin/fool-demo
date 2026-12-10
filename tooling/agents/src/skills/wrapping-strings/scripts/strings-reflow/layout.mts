import type { Atom } from './atoms.mts';

import { encodePiece, isBreakAfter } from './atoms.mts';

/**
 * Defines where a chain's pieces start and how much room each line leaves them.
 */
export interface ChainLayout {
  /**
   * The column every piece after the first starts at.
   */
  readonly continuationColumn: number;
  /**
   * The column the first piece starts at.
   */
  readonly firstColumn: number;
  /**
   * The width of the text that follows the run on its last line, which the last piece shares.
   */
  readonly lastTrailing: number;
  /**
   * The fewest pieces the chain may be cut into.
   */
  readonly minimumPieces: number;
  /**
   * The column no line may end past.
   */
  readonly width: number;
}

/**
 * Defines the pieces a run is cut into, or the reason it cannot be cut to fit.
 */
export type PiecesResult =
  | { readonly kind: 'pieces'; readonly pieces: readonly string[] }
  | { readonly kind: 'skip'; readonly reason: string };

const JoinerWidth = ' +'.length;

const widthOf = (text: string): number => Array.from(text).length;

const firstSegmentEnd = (atoms: readonly Atom[], start: number): number => {
  for (let index = start; index < atoms.length - 1; index++) {
    if (isBreakAfter(atoms, index)) {
      return index + 1;
    }
  }
  return atoms.length;
};

const overflowReasonOf = (atoms: readonly Atom[], start: number): string =>
  atoms.slice(start, firstSegmentEnd(atoms, start)).some(atom => atom.kind === 'substitution')
    ? 'substitution-too-long'
    : 'no-space';

/**
 * Cuts atoms into encoded pieces that each fit the layout, filling each piece as far as it fits, or
 * skips where a stretch between two break points cannot fit on one line.
 */
export const piecesOf = (atoms: readonly Atom[], layout: ChainLayout): PiecesResult => {
  const pieces: string[] = [];
  let start = 0;
  while (start < atoms.length) {
    const column = pieces.length === 0 ? layout.firstColumn : layout.continuationColumn;
    const rest = encodePiece(atoms.slice(start));
    const mayEnd = pieces.length + 1 >= layout.minimumPieces;
    if (mayEnd && column + widthOf(rest) + layout.lastTrailing <= layout.width) {
      pieces.push(rest);
      return { kind: 'pieces', pieces };
    }
    let best = -1;
    for (let index = start; index < atoms.length - 1; index++) {
      if (
        isBreakAfter(atoms, index) &&
        column + widthOf(encodePiece(atoms.slice(start, index + 1))) + JoinerWidth <= layout.width
      ) {
        best = index + 1;
      }
    }
    if (best === -1) {
      return { kind: 'skip', reason: overflowReasonOf(atoms, start) };
    }
    pieces.push(encodePiece(atoms.slice(start, best)));
    start = best;
  }
  return { kind: 'pieces', pieces: [encodePiece(atoms)] };
};

/**
 * Joins pieces into the source of a `+` chain, one piece per line, with each later piece indented
 * to `continuationColumn`.
 */
export const chainTextOf = (pieces: readonly string[], continuationColumn: number): string =>
  pieces.join(` +\n${' '.repeat(continuationColumn)}`);
