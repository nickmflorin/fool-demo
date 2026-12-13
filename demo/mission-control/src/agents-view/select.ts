import type { PlacedBox } from './layout.ts';

export type Direction = 'down' | 'left' | 'right' | 'up';

/**
 * Defines how much further a box off to the side counts than one straight ahead.
 */
const AsideWeight = 2;

const centerOf = ({ h, w, x, y }: PlacedBox): { x: number; y: number } => ({
  // A cell is twice as tall as it is wide.
  x: (x + w / 2) / 2,
  y: y + h / 2,
});

/**
 * Finds the box an arrow key moves to: the nearest one in that direction, one straight ahead before
 * one off to the side. Returns null where there is none.
 */
export const boxToward = (
  boxes: readonly PlacedBox[],
  from: PlacedBox,
  direction: Direction,
): null | PlacedBox => {
  const start = centerOf(from);

  const distanceTo = (box: PlacedBox): null | number => {
    const center = centerOf(box);
    const dx = center.x - start.x;
    const dy = center.y - start.y;
    switch (direction) {
      case 'down':
        return box.y >= from.y + from.h ? dy + Math.abs(dx) * AsideWeight : null;
      case 'left':
        return box.x + box.w <= from.x ? -dx + Math.abs(dy) * AsideWeight : null;
      case 'right':
        return box.x >= from.x + from.w ? dx + Math.abs(dy) * AsideWeight : null;
      case 'up':
        return box.y + box.h <= from.y ? -dy + Math.abs(dx) * AsideWeight : null;
    }
  };
  return boxes.reduce<{ box: null | PlacedBox; distance: number }>(
    (best, box) => {
      const distance = distanceTo(box);
      return distance !== null && distance < best.distance ? { box, distance } : best;
    },
    { box: null, distance: Number.POSITIVE_INFINITY },
  ).box;
};
